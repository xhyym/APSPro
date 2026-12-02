"""
MemePop 通用表情包批量导入工具
用法：
1. 微软开源 3D Fluent UI Emoji (MIT):
   .venv/bin/python scripts/import_memes.py --source fluent-emoji
2. Google 官方动态 GIF 表情 (Apache 2.0 / CC BY 4.0):
   .venv/bin/python scripts/import_memes.py --source noto-gif
3. OpenMoji 粗描边手绘风表情 (CC BY-SA 4.0):
   .venv/bin/python scripts/import_memes.py --source openmoji
4. 一次性导入以上全部官方开源图库:
   .venv/bin/python scripts/import_memes.py --source all
5. 从任意本地文件夹（例如 git clone 下来的开源表情包仓库）批量导入 PNG/GIF/WebP/JPG:
   .venv/bin/python scripts/import_memes.py --dir /path/to/memes --category pet --tags 萌宠,开源 --style sticker
"""

import argparse
import asyncio
import hashlib
import io
import sys
from pathlib import Path
from urllib.parse import quote

import httpx
from PIL import Image
from sqlalchemy import func, select

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.database import AsyncSessionLocal, init_db, redis_client  # noqa: E402
from app.models import Meme  # noqa: E402
from app.services.storage import storage_service  # noqa: E402

IMAGE_EXTS = {".png", ".gif", ".webp", ".jpg", ".jpeg"}

# 1. Microsoft Fluent UI Emoji (MIT License)
FLUENT_CURATED: list[tuple[str, str, str, str, list[str]]] = [
    ("Melting face", "melting_face", "热到融化", "work", ["融化", "打工人", "3D表情"]),
    ("Face holding back tears", "face_holding_back_tears", "强忍泪水", "crazy", ["委屈", "感动", "泪目"]),
    ("Exploding head", "exploding_head", "大脑过载", "crazy", ["震惊", "崩溃", "发疯"]),
    ("Rolling on the floor laughing", "rolling_on_the_floor_laughing", "笑到满地打滚", "reply", ["哈哈", "笑死", "开心"]),
    ("Face with tears of joy", "face_with_tears_of_joy", "笑哭了", "reply", ["笑哭", "哈哈", "日常"]),
    ("Partying face", "partying_face", "庆祝下班", "work", ["下班", "庆祝", "开心"]),
    ("Smiling face with sunglasses", "smiling_face_with_sunglasses", "稳如老狗", "reply", ["酷", "淡定", "收到"]),
    ("Nerd face", "nerd_face", "认真搬砖", "work", ["打工人", "学习", "程序员"]),
    ("Pleading face", "pleading_face", "求求你了", "reply", ["拜托", "委屈", "可爱"]),
    ("Saluting face", "saluting_face", "收到！保证完成", "work", ["收到", "敬礼", "职场"]),
    ("Face with peeking eye", "face_with_peeking_eye", "暗中观察", "crazy", ["吃瓜", "偷看", "社恐"]),
    ("Dotted line face", "dotted_line_face", "原地隐身", "work", ["隐身", "社恐", "摸鱼"]),
    ("Zany face", "zany_face", "精神状态良好", "crazy", ["发疯", "搞怪", "离谱"]),
    ("Shushing face", "shushing_face", "嘘！悄悄摸鱼", "work", ["摸鱼", "秘密", "嘘"]),
    ("Thinking face", "thinking_face", "让我思考一下", "reply", ["思考", "疑惑", "职场"]),
    ("Expressionless face", "expressionless_face", "无语凝噎", "crazy", ["无语", "面无表情", "冷漠"]),
    ("Sleeping face", "sleeping_face", "困到灵魂出窍", "work", ["困", "睡觉", "周一"]),
    ("Hot face", "hot_face", "热麻了", "crazy", ["好热", "夏天", "汗"]),
    ("Cold face", "cold_face", "冻成冰雕", "crazy", ["好冷", "心寒", "冬天"]),
    ("Clown face", "clown_face", "小丑竟是我自己", "crazy", ["小丑", "自嘲", "发疯"]),
    ("Ghost", "ghost", "灵魂出窍", "crazy", ["鬼脸", "摸鱼", "搞笑"]),
    ("Alien", "alien", "外星人降临", "crazy", ["抽象", "外星人", "搞怪"]),
    ("Robot", "robot", "AI 替我上班", "ai-original", ["AI", "机器人", "程序员"]),
    ("Cat face", "cat_face", "乖巧猫猫", "pet", ["猫猫", "萌宠", "可爱"]),
    ("Grinning cat", "grinning_cat", "开心橘猫", "pet", ["猫猫", "开心", "萌宠"]),
    ("Crying cat", "crying_cat", "猫猫落泪", "pet", ["猫猫", "哭哭", "委屈"]),
    ("Weary cat", "weary_cat", "猫猫震惊", "pet", ["猫猫", "震惊", "发疯"]),
    ("Dog face", "dog_face", "乖巧修勾", "pet", ["小狗", "萌宠", "可爱"]),
    ("Fox", "fox", "机智小狐狸", "pet", ["狐狸", "机智", "萌宠"]),
    ("Panda", "panda", "国宝摸鱼", "pet", ["熊猫", "国宝", "可爱"]),
    ("Frog", "frog", "呱呱吃瓜", "pet", ["青蛙", "吃瓜", "搞笑"]),
    ("Hatching chick", "hatching_chick", "破壳而出", "pet", ["小鸡", "早安", "萌宠"]),
    ("Folded hands", "folded_hands", "谢谢老板", "reply", ["感谢", "拜托", "日常"]),
    ("Thumbs up", "thumbs_up", "非常认可", "reply", ["点赞", "收到", "夸夸"]),
    ("Clapping hands", "clapping_hands", "大佬牛逼", "reply", ["鼓掌", "夸夸", "牛"]),
    ("Heart hands", "heart_hands", "给你比心", "reply", ["比心", "爱了", "可爱"]),
    ("Flexed biceps", "flexed_biceps", "加油冲冲冲", "work", ["加油", "努力", "打工人"]),
    ("Fire", "fire", "彻底燃起来了", "crazy", ["火", "爆了", "热门"]),
    ("Sparkles", "sparkles", "闪闪发光", "ai-original", ["闪亮", "赞", "贴纸"]),
    ("Hot beverage", "hot_beverage", "早八续命咖啡", "work", ["咖啡", "早八", "打工人"]),
    ("Bubble tea", "bubble_tea", "下午茶续命", "work", ["奶茶", "干饭", "摸鱼"]),
    ("Steaming bowl", "steaming_bowl", "干饭时间到", "reply", ["干饭", "拉面", "美食"]),
    ("Money bag", "money_bag", "恭喜发财", "reply", ["发财", "暴富", "红包"]),
    ("Rocket", "rocket", "需求起飞", "work", ["起飞", "上线", "程序员"]),
    ("Laptop", "laptop", "疯狂敲代码", "work", ["加班", "程序员", "电脑"]),
    ("Red heart", "red_heart", "爱了爱了", "reply", ["爱心", "喜欢", "贴贴"]),
]

# 2. Google Noto Animated Emoji GIFs (Apache 2.0 / CC BY 4.0)
# (Unicode hex codepoint, 中文标题, 分类, 标签)
NOTO_ANIMATED_CURATED: list[tuple[str, str, str, list[str]]] = [
    ("1f602", "笑出眼泪动图", "reply", ["动图", "笑哭", "哈哈"]),
    ("1f923", "笑到打滚动图", "reply", ["动图", "笑死", "打滚"]),
    ("1fae0", "热化了动图", "work", ["动图", "融化", "打工人"]),
    ("1f979", "眼泪汪汪动图", "crazy", ["动图", "委屈", "泪目"]),
    ("1f92f", "脑子炸了动图", "crazy", ["动图", "震惊", "崩溃"]),
    ("1f973", "撒花庆祝动图", "work", ["动图", "下班", "庆祝"]),
    ("1f60e", "墨镜装酷动图", "reply", ["动图", "酷", "淡定"]),
    ("1f97a", "可怜巴巴动图", "reply", ["动图", "拜托", "求求"]),
    ("1fae1", "收到敬礼动图", "work", ["动图", "收到", "职场"]),
    ("1fae3", "捂眼偷看动图", "crazy", ["动图", "吃瓜", "偷看"]),
    ("1f92a", "发疯搞怪动图", "crazy", ["动图", "发疯", "离谱"]),
    ("1f914", "陷入沉思动图", "reply", ["动图", "思考", "疑惑"]),
    ("1f634", "困到睡着动图", "work", ["动图", "睡觉", "摸鱼"]),
    ("1f921", "小丑出场动图", "crazy", ["动图", "小丑", "自嘲"]),
    ("1f47b", "灵魂飘走动图", "crazy", ["动图", "灵魂出窍", "摸鱼"]),
    ("1f62d", "放声大哭动图", "crazy", ["动图", "大哭", "委屈"]),
    ("1f621", "气到冒烟动图", "crazy", ["动图", "生气", "发火"]),
    ("1f631", "吓到尖叫动图", "crazy", ["动图", "震惊", "尖叫"]),
    ("1f644", "疯狂翻白眼动图", "crazy", ["动图", "无语", "翻白眼"]),
    ("1f60d", "两眼冒爱心动图", "reply", ["动图", "爱了", "花痴"]),
    ("1f618", "飞吻贴贴动图", "reply", ["动图", "么么哒", "比心"]),
    ("1f917", "给你抱抱动图", "reply", ["动图", "抱抱", "安慰"]),
    ("1f92d", "捂嘴偷笑动图", "reply", ["动图", "偷笑", "吃瓜"]),
    ("1f928", "地铁老人看手机", "crazy", ["动图", "疑惑", "无语"]),
    ("1f635_200d_1f4ab", "晕头转向动图", "work", ["动图", "晕了", "加班"]),
    ("1f431", "小猫眨眼动图", "pet", ["动图", "猫猫", "萌宠"]),
    ("1f63a", "开心小猫动图", "pet", ["动图", "猫猫", "开心"]),
    ("1f63f", "猫猫流泪动图", "pet", ["动图", "猫猫", "委屈"]),
    ("1f436", "乖巧小狗动图", "pet", ["动图", "小狗", "萌宠"]),
    ("1f43c", "国宝熊猫动图", "pet", ["动图", "熊猫", "可爱"]),
    ("1f438", "青蛙吃瓜动图", "pet", ["动图", "青蛙", "吃瓜"]),
    ("1f423", "小鸡破壳动图", "pet", ["动图", "小鸡", "早安"]),
    ("1f44d", "疯狂点赞动图", "reply", ["动图", "点赞", "收到"]),
    ("1f44f", "热烈鼓掌动图", "reply", ["动图", "鼓掌", "夸夸"]),
    ("1f64f", "拜托感谢动图", "reply", ["动图", "谢谢", "拜托"]),
    ("1faf6", "双手比心动图", "reply", ["动图", "比心", "可爱"]),
    ("1f4aa", "加油打气动图", "work", ["动图", "加油", "打工人"]),
    ("1f525", "火热爆款动图", "crazy", ["动图", "火", "燃"]),
    ("2728", "闪亮登场动图", "ai-original", ["动图", "闪亮", "贴纸"]),
    ("1f680", "火箭起飞动图", "work", ["动图", "起飞", "上线"]),
    ("1f389", "礼花庆祝动图", "reply", ["动图", "庆祝", "开心"]),
    ("1f4af", "满分好评动图", "reply", ["动图", "满分", "夸夸"]),
    ("2764", "跳动红心动图", "reply", ["动图", "爱心", "贴贴"]),
    ("1f4b8", "钱包飞走动图", "work", ["动图", "花钱", "发薪"]),
    ("2615", "热气腾腾咖啡动图", "work", ["动图", "咖啡", "续命"]),
]

# 3. OpenMoji Hand-drawn Bold Outline Stickers (CC BY-SA 4.0)
OPENMOJI_CURATED: list[tuple[str, str, str, list[str]]] = [
    ("1F60E", "手绘墨镜大佬", "reply", ["手绘", "大佬", "酷"]),
    ("1F62D", "手绘爆哭委屈", "crazy", ["手绘", "哭哭", "委屈"]),
    ("1F92F", "手绘脑瓜嗡嗡", "crazy", ["手绘", "震惊", "崩溃"]),
    ("1F634", "手绘摸鱼补觉", "work", ["手绘", "摸鱼", "困"]),
    ("1F914", "手绘灵魂发问", "reply", ["手绘", "思考", "问号"]),
    ("1F644", "手绘无语白眼", "crazy", ["手绘", "无语", "吐槽"]),
    ("1F973", "手绘准点下班", "work", ["手绘", "下班", "开心"]),
    ("1F97A", "手绘可怜求饶", "reply", ["手绘", "委屈", "求求"]),
    ("1F921", "手绘今日小丑", "crazy", ["手绘", "小丑", "自嘲"]),
    ("1F47B", "手绘魂飞魄散", "crazy", ["手绘", "灵魂出窍", "搞笑"]),
    ("1F431", "手绘圆脸橘猫", "pet", ["手绘", "猫猫", "萌宠"]),
    ("1F436", "手绘可爱修勾", "pet", ["手绘", "小狗", "萌宠"]),
    ("1F430", "手绘软萌兔兔", "pet", ["手绘", "兔子", "可爱"]),
    ("1F43B", "手绘呆萌小熊", "pet", ["手绘", "小熊", "可爱"]),
    ("1F43C", "手绘国宝熊猫", "pet", ["手绘", "熊猫", "摸鱼"]),
    ("1F98A", "手绘狡黠狐狸", "pet", ["手绘", "狐狸", "萌宠"]),
    ("1F438", "手绘淡定青蛙", "pet", ["手绘", "青蛙", "吃瓜"]),
    ("1F425", "手绘元气小鸡", "pet", ["手绘", "小鸡", "早安"]),
    ("1F44D", "手绘认可点赞", "reply", ["手绘", "点赞", "收到"]),
    ("1F44C", "手绘OK没问题", "reply", ["手绘", "OK", "收到"]),
    ("1F64F", "手绘抱拳感谢", "reply", ["手绘", "谢谢", "大佬"]),
    ("1F44F", "手绘鼓掌叫好", "reply", ["手绘", "鼓掌", "夸夸"]),
    ("2615", "手绘续命美式", "work", ["手绘", "咖啡", "打工人"]),
    ("1F9CB", "手绘续命奶茶", "work", ["手绘", "奶茶", "摸鱼"]),
    ("1F35C", "手绘干饭拉面", "reply", ["手绘", "干饭", "美食"]),
    ("1F355", "手绘快乐披萨", "reply", ["手绘", "干饭", "周末"]),
    ("1F4BB", "手绘搬砖电脑", "work", ["手绘", "程序员", "加班"]),
    ("1F680", "手绘冲刺上线", "work", ["手绘", "起飞", "打工人"]),
    ("1F4B0", "手绘发财暴富", "reply", ["手绘", "暴富", "发财"]),
    ("1F525", "手绘状态拉满", "crazy", ["手绘", "火", "加油"]),
    ("1F389", "手绘撒花庆祝", "reply", ["手绘", "庆祝", "开心"]),
    ("1F496", "手绘闪亮比心", "reply", ["手绘", "比心", "爱了"]),
]


def _inspect_image(raw: bytes, ext: str) -> tuple[int, int, str]:
    fmt = ext.lstrip(".").lower()
    if fmt == "jpeg":
        fmt = "jpg"
    try:
        with Image.open(io.BytesIO(raw)) as img:
            return img.width, img.height, fmt
    except Exception:
        return 512, 512, fmt


async def _upsert_meme(
    db,
    *,
    title: str,
    category: str,
    style: str,
    tags: list[str],
    raw: bytes,
    ext: str,
    prefix: str,
    is_ai: bool = False,
) -> bool:
    digest = hashlib.sha256(raw).hexdigest()[:16]
    rel_path = f"{prefix}/{digest}{ext}"

    existing = (
        await db.execute(select(Meme).where(Meme.image_url.ilike(f"%/{digest}%")))
    ).scalar_one_or_none()
    if existing:
        return False

    width, height, fmt = _inspect_image(raw, ext)
    if fmt == "gif":
        orig_url = storage_service.save_bytes(rel_path, raw, content_type="image/gif")
        thumb_url = orig_url
    else:
        orig_url, thumb_url = storage_service.save_image_with_thumb(rel_path, raw)

    db.add(
        Meme(
            title=title[:120],
            caption=title[:160],
            category=category,
            style=style,
            tags=tags,
            image_url=orig_url,
            thumb_url=thumb_url,
            format=fmt,
            width=width,
            height=height,
            is_ai=is_ai,
            is_public=True,
            downloads=12,
            likes=6,
        )
    )
    await db.commit()
    return True


async def import_fluent_emoji(limit: int | None = None) -> tuple[int, int, int]:
    items = FLUENT_CURATED[:limit] if limit else FLUENT_CURATED
    base_url = "https://raw.githubusercontent.com/microsoft/fluentui-emoji/main/assets"
    added = skipped = failed = 0

    async with httpx.AsyncClient(timeout=20.0, follow_redirects=True) as client:
        async with AsyncSessionLocal() as db:
            for folder, stem, title, category, tags in items:
                url = f"{base_url}/{quote(folder)}/3D/{stem}_3d.png"
                try:
                    resp = await client.get(url)
                    if resp.status_code != 200:
                        alt_url = f"{base_url}/{quote(folder)}/Default/3D/{stem}_3d_default.png"
                        resp = await client.get(alt_url)
                    if resp.status_code != 200:
                        failed += 1
                        continue
                    ok = await _upsert_meme(
                        db,
                        title=title,
                        category=category,
                        style="clay3d",
                        tags=tags,
                        raw=resp.content,
                        ext=".png",
                        prefix="fluent3d",
                    )
                    if ok:
                        added += 1
                        print(f"[Fluent OK] {title}")
                    else:
                        skipped += 1
                except Exception as exc:
                    print(f"[Fluent ERR] {title}: {exc}")
                    failed += 1
    return added, skipped, failed


async def import_noto_gif(limit: int | None = None) -> tuple[int, int, int]:
    items = NOTO_ANIMATED_CURATED[:limit] if limit else NOTO_ANIMATED_CURATED
    added = skipped = failed = 0

    async with httpx.AsyncClient(timeout=20.0, follow_redirects=True) as client:
        async with AsyncSessionLocal() as db:
            for codepoint, title, category, tags in items:
                url = f"https://fonts.gstatic.com/s/e/notoemoji/latest/{codepoint}/512.gif"
                try:
                    resp = await client.get(url)
                    if resp.status_code != 200 or not resp.content.startswith(b"GIF"):
                        failed += 1
                        continue
                    ok = await _upsert_meme(
                        db,
                        title=title,
                        category=category,
                        style="sticker",
                        tags=tags,
                        raw=resp.content,
                        ext=".gif",
                        prefix="noto-gif",
                    )
                    if ok:
                        added += 1
                        print(f"[GIF OK] {title}")
                    else:
                        skipped += 1
                except Exception as exc:
                    print(f"[GIF ERR] {title}: {exc}")
                    failed += 1
    return added, skipped, failed


async def import_openmoji(limit: int | None = None) -> tuple[int, int, int]:
    items = OPENMOJI_CURATED[:limit] if limit else OPENMOJI_CURATED
    added = skipped = failed = 0

    async with httpx.AsyncClient(timeout=20.0, follow_redirects=True) as client:
        async with AsyncSessionLocal() as db:
            for code_hex, title, category, tags in items:
                url = f"https://raw.githubusercontent.com/hfg-gmuend/openmoji/master/color/618x618/{code_hex}.png"
                try:
                    resp = await client.get(url)
                    if resp.status_code != 200:
                        failed += 1
                        continue
                    ok = await _upsert_meme(
                        db,
                        title=title,
                        category=category,
                        style="doodle",
                        tags=tags,
                        raw=resp.content,
                        ext=".png",
                        prefix="openmoji",
                    )
                    if ok:
                        added += 1
                        print(f"[OpenMoji OK] {title}")
                    else:
                        skipped += 1
                except Exception as exc:
                    print(f"[OpenMoji ERR] {title}: {exc}")
                    failed += 1
    return added, skipped, failed


async def import_local_dir(
    directory: Path,
    category: str,
    style: str,
    tags: list[str],
    prefix: str,
    limit: int | None = None,
) -> tuple[int, int, int]:
    if not directory.exists():
        raise FileNotFoundError(f"目录不存在: {directory}")

    files = [p for p in sorted(directory.rglob("*")) if p.is_file() and p.suffix.lower() in IMAGE_EXTS]
    if limit:
        files = files[:limit]

    added = skipped = failed = 0
    async with AsyncSessionLocal() as db:
        for file_path in files:
            try:
                raw = file_path.read_bytes()
                title = file_path.stem.replace("_", " ").replace("-", " ").strip() or "表情包"
                sub_tag = file_path.parent.name if file_path.parent != directory else ""
                file_tags = list(dict.fromkeys([t for t in [*tags, sub_tag] if t]))[:6]
                ok = await _upsert_meme(
                    db,
                    title=title,
                    category=category,
                    style=style,
                    tags=file_tags or [category],
                    raw=raw,
                    ext=file_path.suffix.lower(),
                    prefix=prefix,
                )
                if ok:
                    added += 1
                    print(f"[Local OK] {file_path.name} -> {title}")
                else:
                    skipped += 1
            except Exception as exc:
                print(f"[Local ERR] {file_path}: {exc}")
                failed += 1
    return added, skipped, failed


async def _finalize() -> None:
    try:
        keys = await redis_client.keys("memepop:memes:*")
        if keys:
            await redis_client.delete(*keys)
    finally:
        await redis_client.aclose()

    async with AsyncSessionLocal() as db:
        total = (await db.execute(select(func.count(Meme.id)))).scalar_one()
        gifs = (await db.execute(select(func.count(Meme.id)).where(Meme.format == "gif"))).scalar_one()
        print(f"=== Gallery Total: {total} memes (including {gifs} animated GIFs) ===")


async def _run(args) -> None:
    await init_db()
    if args.source == "fluent-emoji":
        res = await import_fluent_emoji(limit=args.limit)
        print("Fluent result:", res)
    elif args.source == "noto-gif":
        res = await import_noto_gif(limit=args.limit)
        print("Noto GIF result:", res)
    elif args.source == "openmoji":
        res = await import_openmoji(limit=args.limit)
        print("OpenMoji result:", res)
    elif args.source == "all":
        r1 = await import_fluent_emoji(limit=args.limit)
        r2 = await import_noto_gif(limit=args.limit)
        r3 = await import_openmoji(limit=args.limit)
        print("All sources finished:", {"fluent": r1, "noto_gif": r2, "openmoji": r3})
    elif args.dir:
        tags = [t.strip() for t in args.tags.split(",") if t.strip()]
        res = await import_local_dir(
            directory=args.dir,
            category=args.category,
            style=args.style,
            tags=tags,
            prefix=args.prefix,
            limit=args.limit,
        )
        print("Local result:", res)
    await _finalize()


def main() -> None:
    parser = argparse.ArgumentParser(description="MemePop 表情包批量导入工具")
    parser.add_argument("--source", choices=["fluent-emoji", "noto-gif", "openmoji", "all"], help="内置开源图库来源")
    parser.add_argument("--dir", type=Path, help="本地图片目录路径（支持递归扫描 PNG/GIF/WebP/JPG）")
    parser.add_argument("--category", default="reply", help="导入分类 (work|pet|crazy|reply|ai-original)")
    parser.add_argument("--style", default="sticker", help="画风标签 (sticker|doodle|clay3d|pet|pixel)")
    parser.add_argument("--tags", default="", help="逗号分隔标签，如 萌宠,猫猫")
    parser.add_argument("--prefix", default="imports", help="R2 存储桶目录前缀")
    parser.add_argument("--limit", type=int, default=None, help="最多导入条数（可选）")
    args = parser.parse_args()

    if args.source or args.dir:
        asyncio.run(_run(args))
    else:
        parser.print_help()


if __name__ == "__main__":
    main()
