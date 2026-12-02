from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models import CreditLedger, MemeRequest, User
from app.schemas import MemeRequestCreate, MemeRequestOut
from app.security import get_current_user
from app.services.credits import adjust_credits

router = APIRouter(prefix="/api/community", tags=["community"])

DEFAULT_REQUESTS = [
    ("打工人早八续命系列", "求更多带咖啡、黑眼圈、灵魂出窍的打工人动图", 48, "collecting"),
    ("猫猫阴阳怪气语录", "想要一堆表面笑嘻嘻、配文很损的猫猫头", 36, "collecting"),
    ("群聊冷场急救包", "专治微信群突然冷场、已读不回的搞笑图", 29, "pending"),
    ("周五下班倒计时", "周五下午三点开始倒计时冲刺下班的套图", 21, "collecting"),
]


async def _ensure_default_requests(db: AsyncSession) -> None:
    cnt = (await db.execute(select(func.count(MemeRequest.id)))).scalar_one()
    if cnt == 0:
        for title, desc_text, votes, st in DEFAULT_REQUESTS:
            db.add(MemeRequest(title=title, description=desc_text, votes=votes, status=st))
        await db.commit()


@router.get("/requests", response_model=list[MemeRequestOut])
async def list_requests(db: AsyncSession = Depends(get_db)):
    await _ensure_default_requests(db)
    rows = (
        await db.execute(select(MemeRequest).order_by(desc(MemeRequest.votes), desc(MemeRequest.id)).limit(20))
    ).scalars().all()
    return [MemeRequestOut.model_validate(r) for r in rows]


@router.post("/requests", response_model=MemeRequestOut)
async def create_request(payload: MemeRequestCreate, db: AsyncSession = Depends(get_db)):
    req = MemeRequest(
        title=payload.title.strip(),
        description=payload.description.strip(),
        votes=1,
        status="pending",
    )
    db.add(req)
    await db.commit()
    await db.refresh(req)
    return MemeRequestOut.model_validate(req)


@router.post("/requests/{req_id}/vote", response_model=MemeRequestOut)
async def vote_request(req_id: int, db: AsyncSession = Depends(get_db)):
    req = (await db.execute(select(MemeRequest).where(MemeRequest.id == req_id))).scalar_one_or_none()
    if not req:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="催更词条不存在")
    req.votes += 1
    await db.commit()
    await db.refresh(req)
    return MemeRequestOut.model_validate(req)


@router.post("/banwei-reward")
async def claim_banwei_reward(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Award +3 bonus credits once per user for completing the Banwei Quiz."""
    already = (
        await db.execute(
            select(CreditLedger).where(
                CreditLedger.user_id == current_user.id,
                CreditLedger.reason == "banwei_quiz_reward",
            )
        )
    ).scalar_one_or_none()
    if already:
        return {"claimed": False, "already_claimed": True, "credits_added": 0, "balance": current_user.credits}

    new_balance = await adjust_credits(
        db,
        user_id=current_user.id,
        delta=3,
        reason="banwei_quiz_reward",
        ref_id="banwei_v1",
        note="完成「班味浓度测试」奖励体验积分",
    )
    await db.commit()
    return {"claimed": True, "already_claimed": False, "credits_added": 3, "balance": new_balance}
