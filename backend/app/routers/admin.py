import hashlib
import io
import secrets
import string
from datetime import datetime

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from PIL import Image
from pydantic import BaseModel, Field
from sqlalchemy import Text, cast, delete, desc, func, or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db, redis_client
from app.models import AiTask, Meme, MemeRequest, Order, RedeemCode, User
from app.schemas import MemeOut, MemeRequestOut, UserOut
from app.security import require_admin
from app.services.credits import adjust_credits
from app.services.storage import storage_service

router = APIRouter(prefix="/api/admin", tags=["admin"], dependencies=[Depends(require_admin)])


class AdminMemeUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=120)
    caption: str | None = Field(default=None, max_length=160)
    category: str | None = Field(default=None, max_length=32)
    tags: list[str] | None = None
    is_public: bool | None = None


class AdminMemeBatchAction(BaseModel):
    ids: list[int] = Field(min_length=1, max_length=200)
    action: str = Field(pattern=r"^(hide|publish|delete|set_category)$")
    category: str | None = Field(default=None, max_length=32)


class AdminMemeOut(MemeOut):
    is_public: bool


class AdminMemeListOut(BaseModel):
    items: list[AdminMemeOut]
    total: int
    page: int
    page_size: int


class BatchRedeemCreate(BaseModel):
    prefix: str = Field(default="MP", min_length=1, max_length=10, pattern=r"^[A-Za-z0-9]+$")
    count: int = Field(default=10, ge=1, le=200)
    credits: int = Field(default=50, ge=1, le=100000)
    max_uses: int = Field(default=1, ge=1, le=10000)
    note: str = Field(default="卡密积分包", max_length=120)


class RedeemCodeOut(BaseModel):
    code: str
    credits: int
    max_uses: int
    used_count: int
    is_active: bool
    note: str
    created_at: datetime

    model_config = {"from_attributes": True}


class RedeemCodeToggle(BaseModel):
    is_active: bool


class AdminCreditAdjust(BaseModel):
    delta: int = Field(ge=-100000, le=100000)
    note: str = Field(default="管理员手动调整积分", min_length=1, max_length=200)


class AdminRequestUpdate(BaseModel):
    status: str = Field(pattern=r"^(pending|collecting|published)$")


async def _clear_meme_cache() -> None:
    try:
        keys = await redis_client.keys("memepop:memes:*")
        if keys:
            await redis_client.delete(*keys)
    except Exception:
        pass


@router.get("/overview")
async def overview(db: AsyncSession = Depends(get_db)):
    total_memes = (await db.execute(select(func.count(Meme.id)))).scalar_one()
    public_memes = (await db.execute(select(func.count(Meme.id)).where(Meme.is_public.is_(True)))).scalar_one()
    total_users = (await db.execute(select(func.count(User.id)))).scalar_one()
    total_tasks = (await db.execute(select(func.count(AiTask.id)))).scalar_one()
    total_orders = (await db.execute(select(func.count(Order.id)))).scalar_one()
    pending_reqs = (
        await db.execute(select(func.count(MemeRequest.id)).where(MemeRequest.status != "published"))
    ).scalar_one()
    active_codes = (
        await db.execute(select(func.count(RedeemCode.code)).where(RedeemCode.is_active.is_(True)))
    ).scalar_one()

    cat_rows = (
        await db.execute(select(Meme.category, func.count(Meme.id)).group_by(Meme.category))
    ).all()
    fmt_rows = (
        await db.execute(select(Meme.format, func.count(Meme.id)).group_by(Meme.format))
    ).all()

    return {
        "total_memes": total_memes,
        "public_memes": public_memes,
        "hidden_memes": total_memes - public_memes,
        "total_users": total_users,
        "total_tasks": total_tasks,
        "total_orders": total_orders,
        "pending_requests": pending_reqs,
        "active_redeem_codes": active_codes,
        "by_category": {k: v for k, v in cat_rows},
        "by_format": {k: v for k, v in fmt_rows},
    }


@router.get("/memes", response_model=AdminMemeListOut)
async def admin_list_memes(
    q: str = Query(default="", max_length=60),
    category: str = Query(default="all"),
    fmt: str = Query(default="all", alias="format"),
    visibility: str = Query(default="all", pattern=r"^(all|public|hidden)$"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=24, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(Meme)
    count_stmt = select(func.count(Meme.id))

    if category and category != "all":
        stmt = stmt.where(Meme.category == category)
        count_stmt = count_stmt.where(Meme.category == category)
    if fmt and fmt != "all":
        stmt = stmt.where(Meme.format == fmt.lower())
        count_stmt = count_stmt.where(Meme.format == fmt.lower())
    if visibility == "public":
        stmt = stmt.where(Meme.is_public.is_(True))
        count_stmt = count_stmt.where(Meme.is_public.is_(True))
    elif visibility == "hidden":
        stmt = stmt.where(Meme.is_public.is_(False))
        count_stmt = count_stmt.where(Meme.is_public.is_(False))

    kw = q.strip()
    if kw:
        pattern = f"%{kw}%"
        cond = or_(
            Meme.title.ilike(pattern),
            Meme.caption.ilike(pattern),
            cast(Meme.tags, Text).ilike(pattern),
        )
        stmt = stmt.where(cond)
        count_stmt = count_stmt.where(cond)

    total = (await db.execute(count_stmt)).scalar_one()
    rows = (
        await db.execute(stmt.order_by(desc(Meme.id)).offset((page - 1) * page_size).limit(page_size))
    ).scalars().all()

    return AdminMemeListOut(
        items=[AdminMemeOut.model_validate(r) for r in rows],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.patch("/memes/{meme_id}", response_model=AdminMemeOut)
async def admin_update_meme(
    meme_id: int,
    payload: AdminMemeUpdate,
    db: AsyncSession = Depends(get_db),
):
    meme = (await db.execute(select(Meme).where(Meme.id == meme_id))).scalar_one_or_none()
    if not meme:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="表情包不存在")

    if payload.title is not None:
        meme.title = payload.title.strip()
    if payload.caption is not None:
        meme.caption = payload.caption.strip()
    if payload.category is not None:
        meme.category = payload.category.strip()
    if payload.tags is not None:
        meme.tags = [t.strip() for t in payload.tags if t.strip()]
    if payload.is_public is not None:
        meme.is_public = payload.is_public

    await db.commit()
    await db.refresh(meme)
    await _clear_meme_cache()
    return AdminMemeOut.model_validate(meme)


@router.delete("/memes/{meme_id}")
async def admin_delete_meme(meme_id: int, db: AsyncSession = Depends(get_db)):
    await db.execute(update(AiTask).where(AiTask.published_meme_id == meme_id).values(published_meme_id=None))
    res = await db.execute(delete(Meme).where(Meme.id == meme_id))
    if res.rowcount == 0:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="表情包不存在")
    await db.commit()
    await _clear_meme_cache()
    return {"deleted": meme_id}


@router.post("/memes/batch-action")
async def admin_batch_memes(payload: AdminMemeBatchAction, db: AsyncSession = Depends(get_db)):
    if payload.action == "hide":
        res = await db.execute(update(Meme).where(Meme.id.in_(payload.ids)).values(is_public=False))
    elif payload.action == "publish":
        res = await db.execute(update(Meme).where(Meme.id.in_(payload.ids)).values(is_public=True))
    elif payload.action == "set_category":
        if not payload.category:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="请指定目标分类")
        res = await db.execute(
            update(Meme).where(Meme.id.in_(payload.ids)).values(category=payload.category.strip())
        )
    else:
        await db.execute(
            update(AiTask).where(AiTask.published_meme_id.in_(payload.ids)).values(published_meme_id=None)
        )
        res = await db.execute(delete(Meme).where(Meme.id.in_(payload.ids)))

    await db.commit()
    await _clear_meme_cache()
    return {"affected": res.rowcount}


@router.post("/memes/upload", response_model=list[AdminMemeOut])
async def admin_upload_memes(
    files: list[UploadFile] = File(...),
    category: str = Form(default="reply"),
    style: str = Form(default="sticker"),
    tags: str = Form(default=""),
    collection: str = Form(default=""),
    db: AsyncSession = Depends(get_db),
):
    tag_list = [t.strip() for t in tags.replace("，", ",").split(",") if t.strip()]
    created: list[Meme] = []

    for f in files[:30]:
        raw = await f.read()
        if not raw or len(raw) > 12 * 1024 * 1024:
            continue

        filename = f.filename or "meme.png"
        ext = "." + filename.rsplit(".", 1)[-1].lower() if "." in filename else ".png"
        if ext not in {".png", ".gif", ".webp", ".jpg", ".jpeg"}:
            ext = ".png"
        fmt = "jpg" if ext == ".jpeg" else ext.lstrip(".")

        width, height = 512, 512
        try:
            with Image.open(io.BytesIO(raw)) as img:
                width, height = img.width, img.height
        except Exception:
            pass

        digest = hashlib.sha256(raw).hexdigest()[:16]
        rel_path = f"admin/{digest}{ext}"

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

        stem = filename.rsplit(".", 1)[0].replace("_", " ").replace("-", " ").strip() or "精选表情"
        meme = Meme(
            title=stem[:80],
            caption=stem[:80],
            category=category,
            collection=collection.strip() or None,
            style=style,
            tags=tag_list or [category],
            image_url=orig_url,
            thumb_url=thumb_url,
            format=fmt,
            width=width,
            height=height,
            is_ai=False,
            is_public=True,
            downloads=0,
            likes=0,
        )
        db.add(meme)
        created.append(meme)

    await db.commit()
    for m in created:
        await db.refresh(m)
    await _clear_meme_cache()
    return [AdminMemeOut.model_validate(m) for m in created]


@router.get("/redeem-codes", response_model=list[RedeemCodeOut])
async def admin_list_redeem_codes(db: AsyncSession = Depends(get_db)):
    rows = (
        await db.execute(select(RedeemCode).order_by(desc(RedeemCode.created_at)).limit(200))
    ).scalars().all()
    return [RedeemCodeOut.model_validate(r) for r in rows]


@router.post("/redeem-codes/batch", response_model=list[RedeemCodeOut])
async def admin_create_redeem_codes(payload: BatchRedeemCreate, db: AsyncSession = Depends(get_db)):
    alphabet = string.ascii_uppercase + string.digits
    prefix = payload.prefix.upper()
    created: list[RedeemCode] = []

    for _ in range(payload.count):
        rand_part = "".join(secrets.choice(alphabet) for _ in range(8))
        code_str = f"{prefix}-{rand_part}"
        rc = RedeemCode(
            code=code_str,
            credits=payload.credits,
            max_uses=payload.max_uses,
            used_count=0,
            is_active=True,
            note=payload.note.strip(),
        )
        db.add(rc)
        created.append(rc)

    await db.commit()
    for rc in created:
        await db.refresh(rc)
    return [RedeemCodeOut.model_validate(r) for r in created]


@router.patch("/redeem-codes/{code}", response_model=RedeemCodeOut)
async def admin_toggle_redeem_code(
    code: str,
    payload: RedeemCodeToggle,
    db: AsyncSession = Depends(get_db),
):
    rc = (await db.execute(select(RedeemCode).where(RedeemCode.code == code.upper()))).scalar_one_or_none()
    if not rc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="兑换码不存在")
    rc.is_active = payload.is_active
    await db.commit()
    await db.refresh(rc)
    return RedeemCodeOut.model_validate(rc)


@router.get("/users", response_model=list[UserOut])
async def admin_list_users(
    q: str = Query(default="", max_length=60),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(User)
    kw = q.strip()
    if kw:
        pattern = f"%{kw}%"
        stmt = stmt.where(
            or_(
                User.phone.ilike(pattern),
                User.username.ilike(pattern),
                User.nickname.ilike(pattern),
            )
        )
    rows = (await db.execute(stmt.order_by(desc(User.id)).limit(100))).scalars().all()
    return [UserOut.model_validate(r) for r in rows]


@router.post("/users/{user_id}/credits")
async def admin_adjust_user_credits(
    user_id: int,
    payload: AdminCreditAdjust,
    db: AsyncSession = Depends(get_db),
):
    if payload.delta == 0:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="积分变动不能为 0")
    new_balance = await adjust_credits(
        db,
        user_id=user_id,
        delta=payload.delta,
        reason="admin_adjust",
        note=payload.note.strip(),
    )
    await db.commit()
    return {"user_id": user_id, "delta": payload.delta, "balance": new_balance}


@router.patch("/requests/{req_id}", response_model=MemeRequestOut)
async def admin_update_request(
    req_id: int,
    payload: AdminRequestUpdate,
    db: AsyncSession = Depends(get_db),
):
    req = (await db.execute(select(MemeRequest).where(MemeRequest.id == req_id))).scalar_one_or_none()
    if not req:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="催更词条不存在")
    req.status = payload.status
    await db.commit()
    await db.refresh(req)
    return MemeRequestOut.model_validate(req)


@router.delete("/requests/{req_id}")
async def admin_delete_request(req_id: int, db: AsyncSession = Depends(get_db)):
    res = await db.execute(delete(MemeRequest).where(MemeRequest.id == req_id))
    if res.rowcount == 0:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="催更词条不存在")
    await db.commit()
    return {"deleted": req_id}
