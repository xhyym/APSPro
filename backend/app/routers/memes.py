import json
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import Text, cast, desc, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db, redis_client
from app.models import Meme
from app.schemas import MemeListResponse, MemeOut

router = APIRouter(prefix="/api/memes", tags=["memes"])

HOT_SEARCH_KEY = "memepop:hot_search"

CATEGORIES = [
    {"id": "all", "name": "全部热门", "emoji": "🔥"},
    {"id": "panda", "name": "熊猫头 / 沙雕", "emoji": "🐼"},
    {"id": "pet", "name": "萌宠动物", "emoji": "🐱"},
    {"id": "anime", "name": "动漫二次元", "emoji": "🎀"},
    {"id": "tv", "name": "影视名场面", "emoji": "🎬"},
    {"id": "work", "name": "打工人职场", "emoji": "💼"},
    {"id": "cute", "name": "可爱萌系", "emoji": "💕"},
    {"id": "reply", "name": "日常斗图", "emoji": "💬"},
    {"id": "ai", "name": "AI 原创", "emoji": "✨"},
]

COLLECTION_META = [
    {
        "id": "panda",
        "name": "熊猫头 / 沙雕社",
        "emoji": "🐼",
        "tagline": "金馆长熊猫头、白色小人、滑稽大佬、发疯吐槽全套斗图王牌",
        "quotes": [
            "我精神状态挺好的呀，真的挺好的（嘶吼）",
            "沉默是今晚的康桥，无语是此刻的我",
            "这合理吗？这河里吗？这亚马逊河里吗？",
            "cpu 烧干了，先原地重启五分钟",
        ],
        "scenarios": ["微信群激情斗图对线时", "看到离谱热搜/奇葩甲方时", "和朋友互相阴阳吐槽时"],
    },
    {
        "id": "pet",
        "name": "萌宠动物馆",
        "emoji": "🐱",
        "tagline": "喵星人、修勾、猫和老鼠、小幺鸡、开心鸭，男女通杀高情商回复",
        "quotes": [
            "猫猫这么可爱，你忍心拒绝吗？",
            "修勾已经准备好了，快夸我！",
            "暗中观察，等待投喂小鱼干",
            "对不起嘛，下次还敢（才怪）",
        ],
        "scenarios": ["撒娇道歉求原谅时", "朋友分享喜讯送上夸夸时", "群里冷场萌混过关时"],
    },
    {
        "id": "anime",
        "name": "动漫二次元区",
        "emoji": "🎀",
        "tagline": "大肥鱼、Suzume、DeepSeek娘、北方栖姬、柯南、原神高颜值贴纸",
        "quotes": [
            "二次元的事你少管（举起拖鞋）",
            "好耶！今天也是元气满满的一天",
            "前方高能，非战斗人员请迅速撤离",
            "真相只有一个，那就是我想下班",
        ],
        "scenarios": ["二次元同好群日常水群时", "表达可爱、害羞、震惊情绪时", "需要精致高清透明贴纸时"],
    },
    {
        "id": "tv",
        "name": "影视名场面馆",
        "emoji": "🎬",
        "tagline": "奥特曼、同福客栈、罗翔、苏大强等全网经典名场面截图梗",
        "quotes": [
            "你相信光吗？反正我相信发工资",
            "张三表示这个锅我不背",
            "排山倒海！专治各种不服",
            "我想喝手磨咖啡（无理取闹中）",
        ],
        "scenarios": ["借经典台词神回复时", "调侃朋友或玩影视老梗时", "群聊玩梗接龙时"],
    },
    {
        "id": "work",
        "name": "打工人档案室",
        "emoji": "💼",
        "tagline": "程序员、上班生气、带薪摸鱼、早八续命、准点下班全套防身图",
        "quotes": [
            "收到！正在用光速假装干活",
            "今天的班就上到这里，明天再继续当牛马",
            "我不是在摸鱼，我是在做大脑碎片整理",
            "代码跑起来之前不要问我进度",
        ],
        "scenarios": ["老板半夜突然发消息时", "周五下午倒计时下班时", "需求又改回第一版时"],
    },
    {
        "id": "cute",
        "name": "可爱萌系屋",
        "emoji": "💕",
        "tagline": "可爱女孩、软萌男孩、全是心心、比心贴贴，聊天氛围瞬间变甜",
        "quotes": [
            "贴贴！今日份好心情已送达",
            "给你比个超级大的心",
            "早安呀，记得按时干饭",
            "委屈巴巴，需要抱抱安慰",
        ],
        "scenarios": ["情侣/闺蜜日常甜蜜互动时", "温柔表达感谢和关心时", "道晚安早安时"],
    },
    {
        "id": "reply",
        "name": "高情商日常斗图",
        "emoji": "💬",
        "tagline": "干饭、打电话、穿什么、点赞谢谢，聊天框常驻高频回复",
        "quotes": [
            "谢谢老板，祝老板发大财！",
            "你说得对，但先让我干完这顿饭",
            "已读，正在组织人类语言回复你",
            "好耶！这就安排上",
        ],
        "scenarios": ["抢完红包表达感谢时", "不想打字快速结束对话时", "约饭局一秒响应时"],
    },
    {
        "id": "ai",
        "name": "AI 原创实验场",
        "emoji": "✨",
        "tagline": "社区玩家用 MemePop AI 工坊现画投稿的 100% 独一份表情",
        "quotes": [
            "这张图全网只有我有，不服你也去画一张",
            "AI 替我上班，我替 AI 发疯",
            "科技改变斗图，脑洞决定胜负",
        ],
        "scenarios": ["斗图不想和别人撞图时", "需要定制专属角色套图时"],
    },
]

SYNONYM_GROUPS: list[set[str]] = [
    {"摸鱼", "躺平", "摆烂", "下班", "打工人", "划水", "上班", "加班", "程序员"},
    {"无语", "翻白眼", "冷漠", "沉默", "白色小人", "滑稽"},
    {"发疯", "崩溃", "尖叫", "精神状态", "小丑", "震惊", "熊猫", "金馆长"},
    {"猫", "猫猫", "喵星人", "小猫", "猫和老鼠", "萌宠"},
    {"狗", "小狗", "修勾", "柴犬", "汪汪"},
    {"收到", "好的", "OK", "没问题", "马上改", "点赞"},
    {"谢谢", "感谢", "大佬", "老板", "牛逼", "鼓掌"},
    {"开心", "哈哈", "笑死", "笑哭", "开心鸭"},
    {"干饭", "吃", "奶茶", "咖啡", "美食"},
    {"可爱", "比心", "贴贴", "女孩", "心心", "萌"},
]


def _expand_synonyms(keyword: str) -> list[str]:
    kw = keyword.strip()
    if not kw:
        return []
    expanded: list[str] = [kw]
    for group in SYNONYM_GROUPS:
        if any(kw in term or term in kw for term in group):
            for term in group:
                if term not in expanded:
                    expanded.append(term)
    return expanded[:8]


@router.get("/categories")
async def list_categories():
    return {"items": CATEGORIES}


@router.get("/collections")
async def list_collections(db: AsyncSession = Depends(get_db)):
    rows = (
        await db.execute(
            select(Meme.category, func.count(Meme.id))
            .where(Meme.is_public.is_(True))
            .group_by(Meme.category)
        )
    ).all()
    counts = {cat: cnt for cat, cnt in rows}
    items = [{**meta, "count": counts.get(meta["id"], 0)} for meta in COLLECTION_META]
    return {"items": items}


@router.get("/albums")
async def list_albums(
    limit: int = Query(default=18, ge=1, le=60),
    db: AsyncSession = Depends(get_db),
):
    """Return real top meme packs/albums grouped by Meme.collection with a live cover image."""
    cache_key = f"memepop:albums:{limit}"
    try:
        cached = await redis_client.get(cache_key)
        if cached:
            return json.loads(cached)
    except Exception:
        pass

    rows = (
        await db.execute(
            select(
                Meme.collection,
                func.min(Meme.category).label("category"),
                func.count(Meme.id).label("cnt"),
                func.min(Meme.thumb_url).label("cover_url"),
            )
            .where(Meme.is_public.is_(True), Meme.collection.is_not(None), Meme.collection != "")
            .group_by(Meme.collection)
            .order_by(desc(func.count(Meme.id)))
            .limit(limit)
        )
    ).all()

    data = {
        "items": [
            {
                "name": r.collection,
                "category": r.category,
                "count": r.cnt,
                "cover_url": r.cover_url,
            }
            for r in rows
        ]
    }
    try:
        await redis_client.set(cache_key, json.dumps(data, ensure_ascii=False), ex=60)
    except Exception:
        pass
    return data


@router.get("/hot-keywords")
async def hot_keywords(
    limit: int = Query(default=12, ge=4, le=30),
    db: AsyncSession = Depends(get_db),
):
    """Dynamic hot search keywords: Redis real search ZSET + top DB collections fallback."""
    keywords: list[dict] = []
    seen: set[str] = set()

    # 1. Real user search counts from Redis ZSET
    try:
        top_searched = await redis_client.zrevrange(HOT_SEARCH_KEY, 0, limit - 1, withscores=True)
        for term, score in top_searched:
            clean = term.strip()
            if clean and clean not in seen:
                seen.add(clean)
                keywords.append({"keyword": clean, "count": int(score), "source": "search"})
    except Exception:
        pass

    # 2. Fill remaining slots with real top collections in PostgreSQL so every pill returns rich results
    if len(keywords) < limit:
        rows = (
            await db.execute(
                select(Meme.collection, func.count(Meme.id).label("cnt"))
                .where(Meme.is_public.is_(True), Meme.collection.is_not(None), Meme.collection != "")
                .group_by(Meme.collection)
                .order_by(desc(func.count(Meme.id)))
                .limit(limit * 2)
            )
        ).all()
        for col_name, cnt in rows:
            if col_name and col_name not in seen:
                seen.add(col_name)
                keywords.append({"keyword": col_name, "count": cnt, "source": "album"})
                if len(keywords) >= limit:
                    break

    return {"items": keywords[:limit]}


@router.get("/stats")
async def meme_stats(db: AsyncSession = Depends(get_db)):
    total = (await db.execute(select(func.count(Meme.id)).where(Meme.is_public.is_(True)))).scalar_one()
    cat_rows = (
        await db.execute(
            select(Meme.category, func.count(Meme.id))
            .where(Meme.is_public.is_(True))
            .group_by(Meme.category)
        )
    ).all()
    fmt_rows = (
        await db.execute(
            select(Meme.format, func.count(Meme.id))
            .where(Meme.is_public.is_(True))
            .group_by(Meme.format)
        )
    ).all()
    return {
        "total": total,
        "by_category": {k: v for k, v in cat_rows},
        "by_format": {k: v for k, v in fmt_rows},
    }


@router.get("", response_model=MemeListResponse)
async def list_memes(
    category: str = Query(default="all"),
    collection: str = Query(default=""),
    fmt: str = Query(default="all", alias="format"),
    q: str = Query(default="", max_length=60),
    sort: str = Query(default="hot", pattern=r"^(hot|latest)$"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=36, ge=1, le=60),
    db: AsyncSession = Depends(get_db),
):
    keyword = q.strip()
    # Record real search heat in Redis (only on page 1 for clean short queries)
    if keyword and page == 1 and 1 <= len(keyword) <= 16:
        try:
            await redis_client.zincrby(HOT_SEARCH_KEY, 1, keyword)
        except Exception:
            pass

    cache_key = f"memepop:memes:{category}:{collection}:{fmt}:{keyword}:{sort}:{page}:{page_size}"
    try:
        cached = await redis_client.get(cache_key)
        if cached:
            return MemeListResponse.model_validate(json.loads(cached))
    except Exception:
        pass

    stmt = select(Meme).where(Meme.is_public.is_(True))
    count_stmt = select(func.count(Meme.id)).where(Meme.is_public.is_(True))

    if category and category != "all":
        stmt = stmt.where(Meme.category == category)
        count_stmt = count_stmt.where(Meme.category == category)

    if collection.strip():
        stmt = stmt.where(Meme.collection == collection.strip())
        count_stmt = count_stmt.where(Meme.collection == collection.strip())

    if fmt and fmt != "all":
        stmt = stmt.where(Meme.format == fmt.lower())
        count_stmt = count_stmt.where(Meme.format == fmt.lower())

    expanded_terms: list[str] = []
    if keyword:
        terms = _expand_synonyms(keyword)
        expanded_terms = [t for t in terms if t != keyword]
        term_conds = []
        for term in terms:
            pattern = f"%{term}%"
            term_conds.append(
                or_(
                    Meme.title.ilike(pattern),
                    Meme.caption.ilike(pattern),
                    Meme.collection.ilike(pattern),
                    cast(Meme.tags, Text).ilike(pattern),
                )
            )
        combined = or_(*term_conds)
        stmt = stmt.where(combined)
        count_stmt = count_stmt.where(combined)

    if sort == "hot":
        stmt = stmt.order_by(desc(Meme.downloads + Meme.likes * 2), desc(Meme.id))
    else:
        stmt = stmt.order_by(desc(Meme.created_at), desc(Meme.id))

    total = (await db.execute(count_stmt)).scalar_one()
    rows = (await db.execute(stmt.offset((page - 1) * page_size).limit(page_size))).scalars().all()

    resp = MemeListResponse(
        items=[MemeOut.model_validate(r) for r in rows],
        total=total,
        page=page,
        page_size=page_size,
        expanded_terms=expanded_terms,
    )
    try:
        await redis_client.set(cache_key, resp.model_dump_json(), ex=20)
    except Exception:
        pass
    return resp


@router.get("/{meme_id}", response_model=MemeOut)
async def get_meme(meme_id: int, db: AsyncSession = Depends(get_db)):
    row = (await db.execute(select(Meme).where(Meme.id == meme_id, Meme.is_public.is_(True)))).scalar_one_or_none()
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="表情包不存在")
    return MemeOut.model_validate(row)


@router.post("/{meme_id}/download")
async def track_download(meme_id: int, db: AsyncSession = Depends(get_db)):
    row = (await db.execute(select(Meme).where(Meme.id == meme_id))).scalar_one_or_none()
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="表情包不存在")
    row.downloads += 1
    await db.commit()
    return {"id": row.id, "downloads": row.downloads}


@router.post("/{meme_id}/like")
async def track_like(meme_id: int, db: AsyncSession = Depends(get_db)):
    row = (await db.execute(select(Meme).where(Meme.id == meme_id))).scalar_one_or_none()
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="表情包不存在")
    row.likes += 1
    await db.commit()
    return {"id": row.id, "likes": row.likes}
