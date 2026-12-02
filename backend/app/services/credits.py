from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import CreditLedger, User


async def adjust_credits(
    db: AsyncSession,
    user_id: int,
    delta: int,
    reason: str,
    ref_id: str | None = None,
    note: str = "",
) -> int:
    """Atomically update user's credit balance and append a ledger entry."""
    result = await db.execute(
        select(User).where(User.id == user_id).with_for_update()
    )
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="用户不存在")

    new_balance = user.credits + delta
    if new_balance < 0:
        raise HTTPException(
            status_code=status.HTTP_402_PAYMENT_REQUIRED,
            detail=f"积分不足（当前剩余 {user.credits} 积分，需要 {-delta} 积分）",
        )

    user.credits = new_balance
    entry = CreditLedger(
        user_id=user.id,
        delta=delta,
        balance_after=new_balance,
        reason=reason,
        ref_id=ref_id,
        note=note,
    )
    db.add(entry)
    await db.flush()
    return new_balance
