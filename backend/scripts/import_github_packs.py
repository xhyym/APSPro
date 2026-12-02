"""
MemePop 高并发 GitHub 表情包仓库批量导入器
支持断点续传（基于 SHA-256 内容哈希自动跳过已入库图片）、24 线程并发上传 Cloudflare R2、
智能中文分类映射（work / pet / crazy / reply / ai-original）以及批量写入 PostgreSQL。

用法：
  .venv/bin/python scripts/import_github_packs.py --sources-dir /tmp/memepop_sources --workers 24
  # 可选 --limit-per-repo 500 限制单仓库最大导入数量；不传则全量导入
"""

import argparse
import asyncio
import hashlib
import io
import json
import re
import sys
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

from PIL import Image
from sqlalchemy import func, select

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.database import AsyncSessionLocal, init_db, redis_client  # noqa: E402
from app.models import Meme  # noqa: E402
from app.services.storage import storage_service  # noqa: E402

IMAGE_EXTS = {".png", ".gif", ".webp", ".jpg", ".jpeg"}

# Keyword rules for mapping ChineseBQB / folder names into MemePop's 5 core categories
WORK_KEYWORDS = ("programmer", "程序员", "打工", "加班", "摸鱼", "上班", "工作", "鲁迅", "xunlu", "罗永浩", "职场")
PET_KEYWORDS = (
    "cat", "猫", "喵", "dog", "狗", "修勾", "hamster", "仓鼠", "duck", "鸭", "bear", "熊",
    "pig", "猪", "parrot", "鹦鹉", "chicken", "鸡", "turtle", "乌龟", "pigeon", "鸽子",
    "penguin", "企鹅", "tiger", "虎", "rabbit", "兔", "fox", "狐狸", "frog", "蛙", "动物", "萌宠",
)
CRAZY_KEYWORDS = (
    "funny", "滑稽", "panda", "金馆长", "熊猫", "whitevillain", "白色小人", "smirk", "假笑",
    "spray", "喷雾", "green_hat", "绿帽", "沙雕", "发疯", "搞笑", "yaoming", "姚明", "jacky",
    "张学友", "sudaqiang", "苏大强", "showerhead", "莲蓬头",
)


def _clean_chinese_label(folder_name: str) -> str:
    # Strip leading digits like "010Cat_是喵星人啦🐱BQB" -> "是喵星人啦"
    s = re.sub(r"^\d+", "", folder_name)
    s = s.replace("BQB", "").strip(" _-")
    # Prefer Chinese part if underscore-separated
    if "_" in s:
        parts = [p.strip() for p in s.split("_") if p.strip()]
        zh_parts = [p for p in parts if re.search(r"[\u4e00-\u9fff]", p)]
        if zh_parts:
            s = zh_parts[-1]
        else:
            s = parts[-1]
    # Remove emoji / control chars for cleaner tags
    s = re.sub(r"[^\w\u4e00-\u9fff\-\s]", "", s).strip()
    return s[:28] or folder_name[:28]


def _classify_folder(folder_name: str, default_cat: str) -> str:
    low = folder_name.lower()
    if any(k in low for k in WORK_KEYWORDS):
        return "work"
    if any(k in low for k in PET_KEYWORDS):
        return "pet"
    if any(k in low for k in CRAZY_KEYWORDS):
        return "crazy"
    return default_cat


def _inspect_image(raw: bytes, ext: str) -> tuple[int, int, str]:
    fmt = ext.lstrip(".").lower()
    if fmt == "jpeg":
        fmt = "jpg"
    try:
        with Image.open(io.BytesIO(raw)) as img:
            return img.width, img.height, fmt
    except Exception:
        return 512, 512, fmt


def _collect_repo_items(sources_dir: Path, limit_per_repo: int | None) -> list[dict]:
    items: list[dict] = []

    # 1. dsh-meme-packs (previews/ contains organized pack folders + catalog.json)
    dsh_dir = sources_dir / "dsh-meme-packs"
    if dsh_dir.exists():
        pack_names: dict[str, str] = {}
        cat_file = dsh_dir / "catalog.json"
        if cat_file.exists():
            try:
                catalog = json.loads(cat_file.read_text(encoding="utf-8"))
                for p in catalog.get("packs", []):
                    pack_names[p.get("id", "")] = p.get("name", p.get("id", ""))
            except Exception:
                pass

        previews = dsh_dir / "previews"
        files = [
            p
            for p in sorted(previews.rglob("*"))
            if p.is_file() and p.suffix.lower() in IMAGE_EXTS and p.parent != previews
        ] if previews.exists() else []
        if limit_per_repo:
            files = files[:limit_per_repo]

        for fp in files:
            pack_id = fp.parent.name
            pack_label = pack_names.get(pack_id) or _clean_chinese_label(pack_id)
            stem = fp.stem.replace("_", " ").replace("-", " ").strip()
            title = f"{pack_label} · {stem}" if len(stem) <= 18 else stem[:30]
            items.append(
                {
                    "path": fp,
                    "title": title[:80],
                    "caption": stem[:80] if re.search(r"[\u4e00-\u9fff]", stem) else pack_label[:40],
                    "category": _classify_folder(f"{pack_id}_{pack_label}", "ai-original"),
                    "collection": pack_id[:60],
                    "style": "sticker",
                    "tags": list(dict.fromkeys([pack_label[:20], "二次元", "萌系"])),
                    "prefix": f"packs/dsh/{pack_id}",
                }
            )

    # 2. suzume-stickers (stickers/ subdirs)
    suzume_dir = sources_dir / "suzume-stickers" / "stickers"
    if suzume_dir.exists():
        files = [p for p in sorted(suzume_dir.rglob("*")) if p.is_file() and p.suffix.lower() in IMAGE_EXTS]
        if limit_per_repo:
            files = files[:limit_per_repo]
        for idx, fp in enumerate(files, start=1):
            sub = fp.parent.name
            stem = fp.stem.replace("_", " ").replace("-", " ").strip()
            has_zh = bool(re.search(r"[\u4e00-\u9fff]", stem))
            title = stem[:40] if has_zh else f"Suzume 萌系贴纸 #{idx:03d}"
            items.append(
                {
                    "path": fp,
                    "title": title,
                    "caption": stem[:40] if has_zh else "Suzume 贴纸",
                    "category": "ai-original" if idx % 2 == 0 else "reply",
                    "collection": f"suzume-{sub}",
                    "style": "sticker",
                    "tags": list(dict.fromkeys(["Suzume", "二次元", "可爱", f"合集{sub}"])),
                    "prefix": "packs/suzume",
                }
            )

    # 3. ChineseBQB (top-level categorized Chinese meme directories)
    bqb_dir = sources_dir / "ChineseBQB"
    if bqb_dir.exists():
        bqb_files: list[tuple[Path, str]] = []
        for sub in sorted(bqb_dir.iterdir()):
            if not sub.is_dir() or sub.name.startswith("."):
                continue
            for fp in sorted(sub.rglob("*")):
                if fp.is_file() and fp.suffix.lower() in IMAGE_EXTS:
                    bqb_files.append((fp, sub.name))
        if limit_per_repo:
            bqb_files = bqb_files[:limit_per_repo]

        for fp, folder_name in bqb_files:
            label = _clean_chinese_label(folder_name)
            stem = fp.stem.replace("_", " ").replace("-", " ").strip()
            # Clean noisy prefixes like "00001-"
            stem_clean = re.sub(r"^\d+[\s_-]*", "", stem).strip()
            has_zh = bool(re.search(r"[\u4e00-\u9fff]", stem_clean))
            title = stem_clean[:48] if (has_zh and len(stem_clean) >= 2) else f"{label} · {stem[:16]}"
            cat = _classify_folder(f"{folder_name}_{stem_clean}", "reply")
            items.append(
                {
                    "path": fp,
                    "title": title[:80],
                    "caption": stem_clean[:60] if has_zh else label[:40],
                    "category": cat,
                    "collection": label[:60],
                    "style": "doodle" if cat == "crazy" else "sticker",
                    "tags": list(dict.fromkeys([label[:20], "斗图", "中文热梗"])),
                    "prefix": "packs/chinesebqb",
                }
            )

    return items


def _upload_one(item: dict, existing_hashes: set[str]) -> dict | None:
    fp: Path = item["path"]
    try:
        raw = fp.read_bytes()
        if len(raw) < 256 or len(raw) > 12 * 1024 * 1024:
            return None
        digest = hashlib.sha256(raw).hexdigest()[:16]
        if digest in existing_hashes:
            return None

        ext = fp.suffix.lower()
        width, height, fmt = _inspect_image(raw, ext)
        rel_path = f"{item['prefix']}/{digest}{ext}"

        # Fast path: GIF, WebP, or small (<120KB) images upload once without extra thumbnail
        if fmt in ("gif", "webp") or len(raw) <= 120 * 1024:
            ctype = {
                "gif": "image/gif",
                "webp": "image/webp",
                "png": "image/png",
                "jpg": "image/jpeg",
            }.get(fmt, "application/octet-stream")
            orig_url = storage_service.save_bytes(rel_path, raw, content_type=ctype)
            thumb_url = orig_url
        else:
            orig_url, thumb_url = storage_service.save_image_with_thumb(rel_path, raw)

        return {
            "digest": digest,
            "title": item["title"],
            "caption": item["caption"],
            "category": item["category"],
            "collection": item["collection"],
            "style": item["style"],
            "tags": item["tags"],
            "image_url": orig_url,
            "thumb_url": thumb_url,
            "format": fmt,
            "width": width,
            "height": height,
        }
    except Exception:
        return None


async def run_import(sources_dir: Path, workers: int, limit_per_repo: int | None) -> None:
    await init_db()

    # Load existing content hashes from DB for instant deduplication / resume
    existing_hashes: set[str] = set()
    async with AsyncSessionLocal() as db:
        urls = (await db.execute(select(Meme.image_url))).scalars().all()
        for u in urls:
            m = re.search(r"/([0-9a-f]{16})\.[a-z]+$", u)
            if m:
                existing_hashes.add(m.group(1))

    items = _collect_repo_items(sources_dir, limit_per_repo=limit_per_repo)
    print(f"Collected {len(items)} candidate images (existing in DB: {len(existing_hashes)})", flush=True)

    # Deduplicate candidate list by file path / hash upfront in worker pool
    uploaded_batch: list[dict] = []
    seen_in_run: set[str] = set(existing_hashes)
    total_added = 0
    total_done = 0

    async def flush_batch(batch: list[dict]) -> int:
        if not batch:
            return 0
        async with AsyncSessionLocal() as db:
            objs = [
                Meme(
                    title=r["title"],
                    caption=r["caption"],
                    category=r["category"],
                    collection=r["collection"],
                    style=r["style"],
                    tags=r["tags"],
                    image_url=r["image_url"],
                    thumb_url=r["thumb_url"],
                    format=r["format"],
                    width=r["width"],
                    height=r["height"],
                    is_ai=False,
                    is_public=True,
                    downloads=10,
                    likes=5,
                )
                for r in batch
            ]
            db.add_all(objs)
            await db.commit()
        return len(batch)

    with ThreadPoolExecutor(max_workers=workers) as pool:
        futures = [pool.submit(_upload_one, item, existing_hashes) for item in items]
        for fut in as_completed(futures):
            total_done += 1
            res = fut.result()
            if res and res["digest"] not in seen_in_run:
                seen_in_run.add(res["digest"])
                uploaded_batch.append(res)
                if len(uploaded_batch) >= 50:
                    total_added += await flush_batch(uploaded_batch)
                    uploaded_batch.clear()
                    print(f"[Progress] processed={total_done}/{len(items)}, inserted={total_added}", flush=True)

    if uploaded_batch:
        total_added += await flush_batch(uploaded_batch)
        uploaded_batch.clear()

    # Clear Redis cache
    try:
        keys = await redis_client.keys("memepop:memes:*")
        if keys:
            await redis_client.delete(*keys)
    finally:
        await redis_client.aclose()

    # Print final DB stats
    async with AsyncSessionLocal() as db:
        total = (await db.execute(select(func.count(Meme.id)))).scalar_one()
        cats = (await db.execute(select(Meme.category, func.count(Meme.id)).group_by(Meme.category))).all()
        fmts = (await db.execute(select(Meme.format, func.count(Meme.id)).group_by(Meme.format))).all()
        print(f"\n=== IMPORT COMPLETE: added={total_added}, total_in_db={total} ===", flush=True)
        print("By category:", dict(cats), flush=True)
        print("By format:", dict(fmts), flush=True)


def main() -> None:
    parser = argparse.ArgumentParser(description="High-concurrency GitHub meme pack importer")
    parser.add_argument("--sources-dir", type=Path, default=Path("/tmp/memepop_sources"))
    parser.add_argument("--workers", type=int, default=24)
    parser.add_argument("--limit-per-repo", type=int, default=None)
    args = parser.parse_args()
    asyncio.run(run_import(args.sources_dir, workers=args.workers, limit_per_repo=args.limit_per_repo))


if __name__ == "__main__":
    main()
