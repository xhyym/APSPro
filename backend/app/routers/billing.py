import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models import CreditLedger, Order, RedeemCode, User
from app.schemas import (
    CreateOrderRequest,
    CreditLedgerOut,
    CreditPackageOut,
    OrderOut,
    RedeemRequest,
)
from app.security import get_current_user
from app.services.credits import adjust_credits

router = APIRouter(prefix="/api/billing", tags=["billing"])

PACKAGES = [
    {
        "code": "starter_50",
        "name": "体验积分包",
        "credits": 50,
        "price_yuan": 9.9,
        "amount_fen": 990,
        "tag": None,
        "description": "可生成 25 张单图或 8 套四连表情包，轻度尝鲜首选",
    },
    {
        "code": "pro_200",
        "name": "创作超值包",
        "credits": 200,
        "price_yuan": 29.9,
        "amount_fen": 2990,
        "tag": "最受欢迎",
        "description": "约 ¥0.15/积分，适合高频斗图与制作宠物/自拍系列套图",
    },
    {
        "code": "studio_600",
        "name": "大厂摸鱼包",
        "credits": 600,
        "price_yuan": 69.9,
        "amount_fen": 6990,
        "tag": "最划算",
        "description": "折合低至 ¥0.11/积分，支持批量生产全套原创 IP 表情",
    },
]

_PACKAGE_MAP = {p["code"]: p for p in PACKAGES}


@router.get("/packages", response_model=list[CreditPackageOut])
async def list_packages():
    return [CreditPackageOut(**p) for p in PACKAGES]


@router.post("/orders", response_model=OrderOut)
async def create_order(
    payload: CreateOrderRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    pkg = _PACKAGE_MAP.get(payload.package_code)
    if not pkg:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="无效的积分套餐")

    order = Order(
        id=str(uuid.uuid4()),
        user_id=current_user.id,
        package_code=pkg["code"],
        amount_fen=pkg["amount_fen"],
        credits=pkg["credits"],
        channel=payload.channel,
        status="pending",
    )
    db.add(order)
    await db.commit()
    await db.refresh(order)

    out = OrderOut.model_validate(order)
    out.pay_hint = "第三方支付通道接入预留：对接聚合支付后在此返回收银台链接或二维码；开发阶段可使用兑换码 WELCOME20 体验充值"
    return out


@router.post("/webhook/third-party")
async def third_party_payment_webhook(
    order_id: str,
    external_trade_no: str,
    db: AsyncSession = Depends(get_db),
):
    """Idempotent callback placeholder for third-party payment gateways.
    TODO: Verify gateway signature before enabling in production.
    """
    order = (
        await db.execute(select(Order).where(Order.id == order_id).with_for_update())
    ).scalar_one_or_none()
    if not order:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="订单不存在")
    if order.status == "paid":
        return {"status": "already_paid", "order_id": order.id}

    order.status = "paid"
    order.external_trade_no = external_trade_no
    order.paid_at = datetime.now(timezone.utc)
    await adjust_credits(
        db,
        user_id=order.user_id,
        delta=order.credits,
        reason="order_paid",
        ref_id=order.id,
        note=f"充值套餐 {order.package_code} 到账",
    )
    await db.commit()
    return {"status": "ok", "order_id": order.id}


@router.post("/redeem")
async def redeem_code(
    payload: RedeemRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    code_str = payload.code.strip().upper()
    rc = (
        await db.execute(select(RedeemCode).where(RedeemCode.code == code_str).with_for_update())
    ).scalar_one_or_none()
    if not rc or not rc.is_active:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="兑换码无效或已失效")
    if rc.used_count >= rc.max_uses:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="该兑换码已被领完")

    already = (
        await db.execute(
            select(CreditLedger).where(
                CreditLedger.user_id == current_user.id,
                CreditLedger.reason == "redeem_code",
                CreditLedger.ref_id == code_str,
            )
        )
    ).scalar_one_or_none()
    if already:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="您已使用过该兑换码")

    rc.used_count += 1
    new_balance = await adjust_credits(
        db,
        user_id=current_user.id,
        delta=rc.credits,
        reason="redeem_code",
        ref_id=code_str,
        note=f"使用兑换码 {code_str}（{rc.note or '积分兑换'}）",
    )
    await db.commit()
    return {"credits_added": rc.credits, "balance": new_balance}


@router.get("/ledger", response_model=list[CreditLedgerOut])
async def list_ledger(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    rows = (
        await db.execute(
            select(CreditLedger)
            .where(CreditLedger.user_id == current_user.id)
            .order_by(desc(CreditLedger.id))
            .limit(50)
        )
    ).scalars().all()
    return [CreditLedgerOut.model_validate(r) for r in rows]
