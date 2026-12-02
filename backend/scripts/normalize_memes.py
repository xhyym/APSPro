"""
MemePop 数据清洗与 8 大分类规范化脚本（幂等可重复运行）：
1. 删除误导入的 README 非表情包截图
2. 将全部表情包按 collection / title / tags 精准归类到 8 大核心分类：
   - panda : 熊猫头 / 沙雕搞笑
   - pet   : 萌宠动物
   - anime : 动漫二次元
   - tv    : 影视名场面
   - work  : 打工人职场
   - cute  : 可爱萌系
   - reply : 日常斗图
   - ai    : AI 原创（留给本站 AI 工坊生成）
3. 规范化 collection 中文套图名与干净的单图 title（剥离冗长套图前缀）
"""

import asyncio
import re
import sys
from pathlib import Path

from sqlalchemy import delete, func, select, update

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.database import AsyncSessionLocal, redis_client  # noqa: E402
from app.models import AiTask, Meme  # noqa: E402

COLLECTION_DISPLAY_MAP = {
    "dafeiyu-2-emotes": "大肥鱼2.0",
    "dafeiyu-blue-emotes": "大肥鱼蓝调",
    "dafeiyu-emoji": "大肥鱼经典",
    "dafeiyu-learned": "大肥鱼学霸",
    "deepseek-chan-emotes": "DeepSeek娘",
    "deepseek-maojing": "DeepSeek猫娘",
    "krea2-dafeiyu-chibi": "Q版大肥鱼",
    "whale-girl-chibi": "Q版鲸鱼娘",
    "whale-girl-emoji": "鲸鱼娘表情",
    "paopao-whale-girl": "泡泡鲸鱼娘",
    "paopao-eyi": "泡泡恶意",
    "paopao-short": "泡泡短图",
    "maid-emoji": "女仆萌娘",
    "debilun-001": "德比伦",
    "kupia-001": "库皮亚",
    "wojingjing-001": "我静静",
    "yu-001": "鱼鱼表情",
    "pack-mvc2p5cv": "二次元精选A",
    "pack-mwlrubqa": "二次元精选B",
    "Panda金馆长熊猫": "金馆长熊猫头",
    "是喵星人啦": "喵星人",
    "可爱的女孩纸": "可爱女孩",
    "可爱男孩纸": "可爱男孩",
}

PANDA_KW = (
    "熊猫", "金馆长", "panda", "白色小人", "滑稽", "沙雕", "发疯", "喷雾", "绿帽",
    "假笑", "莲蓬头", "嘲讽", "阴阳", "崩溃", "小丑", "问号",
)
WORK_KW = (
    "程序员", "programmer", "上班", "加班", "摸鱼", "打工", "职场", "工资", "老板",
    "需求", "代码", "bug", "下班", "早八", "周一", "工位", "卷", "绩效", "鲁迅", "罗永浩",
)
ANIME_KW = (
    "大肥鱼", "dafeiyu", "suzume", "deepseek", "北方栖姬", "柯南", "原神", "美少女战士",
    "鲸鱼娘", "whale", "女仆", "maid", "泡泡", "paopao", "二次元", "皮卡丘", "海绵宝宝",
    "天线宝宝", "德比伦", "库皮亚", "我静静", "鱼鱼", "初音", "动漫", "acg", "蜡笔小新",
    "樱桃小丸子", "哆啦a梦", "火影", "海贼王", "宝可梦",
)
TV_KW = (
    "奥特曼", "同福客栈", "武林外传", "罗翔", "苏大强", "张学友", "姚明", "名人", "明星",
    "电影", "剧", "综艺", "影视", "亮剑", "甄嬛", "周星驰", "沈腾", "郭德纲", "尔康",
    "还珠", "杰哥", "葛优", "教父", "钢铁侠", "超级英雄", "漫威",
)
PET_KW = (
    "猫", "喵", "狗", "修勾", "柴犬", "哈士奇", "仓鼠", "胖虎", "开心鸭", "鸭", "熊本熊",
    "熊", "鹦鹉", "猪", "小猪佩奇", "小幺鸡", "鸡", "乌龟", "鸽子", "企鹅", "兔子", "狐狸",
    "青蛙", "动物", "萌宠", "汪蛋", "猫和老鼠", "tom", "jerry",
)
CUTE_KW = (
    "可爱女孩", "可爱男孩", "女孩纸", "男孩纸", "全是心心", "比心", "贴贴", "爱心", "情侣",
    "恋爱", "亲亲", "抱抱", "撒娇", "乖巧", "卖萌", "委屈", "晚安", "早安",
)


def _normalize_collection(raw_col: str | None) -> str:
    if not raw_col:
        return "精选斗图"
    col = raw_col.strip()
    if col in COLLECTION_DISPLAY_MAP:
        return COLLECTION_DISPLAY_MAP[col]
    if col.lower().startswith("suzume"):
        return "Suzume贴纸"
    return col[:24]


def _classify_meme(title: str, collection: str, tags: list[str], is_ai: bool) -> str:
    if is_ai:
        return "ai"
    col_low = collection.lower()
    full_low = f"{collection} {title} {' '.join(tags)}".lower()

    # Check high-precision collection & keyword priority
    if any(k in full_low for k in WORK_KW):
        return "work"
    if any(k in col_low for k in PANDA_KW):
        return "panda"
    if any(k in col_low for k in ANIME_KW):
        return "anime"
    if any(k in col_low for k in TV_KW):
        return "tv"
    if any(k in col_low for k in PET_KW):
        return "pet"
    if any(k in col_low for k in CUTE_KW):
        return "cute"

    # Fallback check across title + tags
    if any(k in full_low for k in PANDA_KW):
        return "panda"
    if any(k in full_low for k in PET_KW):
        return "pet"
    if any(k in full_low for k in ANIME_KW):
        return "anime"
    if any(k in full_low for k in TV_KW):
        return "tv"
    if any(k in full_low for k in CUTE_KW):
        return "cute"
    return "reply"


def _clean_title(raw_title: str, collection: str, meme_id: int) -> str:
    t = raw_title.strip()
    # Split off verbose pack prefix like "大肥鱼2.0 动态表情包 · 上班生气" -> "上班生气"
    if " · " in t:
        left, right = t.split(" · ", 1)
        right = right.strip()
        if right and not re.fullmatch(r"[0-9a-fA-F_-]{6,}", right):
            t = right
        else:
            t = left.strip()

    # Remove noisy numeric/hash filenames like "000123" or "a8f3d21c"
    t = re.sub(r"^\d{3,}[\s._-]*", "", t).strip()
    if not t or re.fullmatch(r"[0-9a-fA-F_-]{5,}", t) or re.fullmatch(r"[\d\s#_-]+", t):
        t = f"{collection} #{meme_id}"
    return t[:48]


async def run_normalize() -> None:
    async with AsyncSessionLocal() as db:
        # 1. Remove non-meme README screenshots imported from ChineseBQB/README
        readme_ids = (
            await db.execute(select(Meme.id).where(Meme.collection == "README"))
        ).scalars().all()
        if readme_ids:
            await db.execute(
                update(AiTask).where(AiTask.published_meme_id.in_(readme_ids)).values(published_meme_id=None)
            )
            await db.execute(delete(Meme).where(Meme.id.in_(readme_ids)))
            await db.commit()
        print(f"Removed {len(readme_ids)} README non-meme images")

        # 2. Re-classify & clean all remaining memes in batches
        rows = (await db.execute(select(Meme).order_by(Meme.id))).scalars().all()
        updated = 0
        for m in rows:
            new_col = _normalize_collection(m.collection)
            new_title = _clean_title(m.title, new_col, m.id)
            old_tags = m.tags if isinstance(m.tags, list) else []
            new_cat = _classify_meme(new_title, new_col, old_tags, m.is_ai)

            # Rebuild clean concise tags
            tag_candidates = [new_col]
            for tg in old_tags:
                if tg and tg not in ("中文热梗", "斗图", "二次元", "萌系") and len(tg) <= 12:
                    tag_candidates.append(tg)
            clean_tags = list(dict.fromkeys(tag_candidates))[:4]

            m.collection = new_col
            m.title = new_title
            m.caption = new_title
            m.category = new_cat
            m.tags = clean_tags
            updated += 1

        await db.commit()
        print(f"Normalized {updated} memes")

        # 3. Print new distribution
        cats = (
            await db.execute(select(Meme.category, func.count(Meme.id)).group_by(Meme.category).order_by(func.count(Meme.id).desc()))
        ).all()
        cols = (
            await db.execute(
                select(Meme.collection, Meme.category, func.count(Meme.id))
                .group_by(Meme.collection, Meme.category)
                .order_by(func.count(Meme.id).desc())
                .limit(15)
            )
        ).all()
        print("New categories:", dict(cats))
        print("Top 15 collections:")
        for c, cat, cnt in cols:
            print(f"  {c:16s} ({cat:6s}): {cnt}")

    # Clear Redis caches
    try:
        keys = await redis_client.keys("memepop:*")
        if keys:
            await redis_client.delete(*keys)
    finally:
        await redis_client.aclose()


if __name__ == "__main__":
    asyncio.run(run_normalize())
