import secrets

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.database import get_db
from app.models import User
from app.schemas import (
    AuthResponse,
    LoginRequest,
    RegisterRequest,
    SmsLoginRequest,
    SmsSendRequest,
    UserOut,
)
from app.security import create_access_token, get_current_user, hash_password, verify_password
from app.services.credits import adjust_credits
from app.services.sms import send_login_sms, verify_login_sms

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/sms/send")
async def sms_send(payload: SmsSendRequest):
    return await send_login_sms(payload.phone)


@router.post("/sms/login", response_model=AuthResponse)
async def sms_login(payload: SmsLoginRequest, db: AsyncSession = Depends(get_db)):
    settings = get_settings()
    await verify_login_sms(payload.phone, payload.code)

    result = await db.execute(select(User).where(User.phone == payload.phone))
    user = result.scalar_one_or_none()
    is_new_user = False

    if not user:
        is_new_user = True
        suffix = payload.phone[-4:]
        is_admin = payload.phone in settings.admin_phone_set
        user = User(
            username=f"p_{payload.phone}",
            phone=payload.phone,
            nickname="管理员" if is_admin else f"波普玩家{suffix}",
            password_hash=hash_password(secrets.token_urlsafe(24)),
            credits=0,
            is_admin=is_admin,
        )
        db.add(user)
        await db.flush()

        if settings.signup_bonus_credits > 0:
            await adjust_credits(
                db,
                user_id=user.id,
                delta=settings.signup_bonus_credits,
                reason="signup_bonus",
                note="手机号首次登录赠送体验积分",
            )

        await db.commit()
        await db.refresh(user)
    elif payload.phone in settings.admin_phone_set and not user.is_admin:
        user.is_admin = True
        await db.commit()
        await db.refresh(user)

    token = create_access_token(user.id, user.username)
    return AuthResponse(
        access_token=token,
        is_new_user=is_new_user,
        user=UserOut.model_validate(user),
    )


@router.post("/register", response_model=AuthResponse)
async def register(payload: RegisterRequest, db: AsyncSession = Depends(get_db)):
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="已关闭免手机号注册，请使用手机短信验证码一键登录/注册",
    )


@router.post("/login", response_model=AuthResponse)
async def login(payload: LoginRequest, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(User).where(User.username == payload.username))
    user = result.scalar_one_or_none()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="用户名或密码错误")

    token = create_access_token(user.id, user.username)
    return AuthResponse(access_token=token, is_new_user=False, user=UserOut.model_validate(user))


@router.get("/me", response_model=UserOut)
async def me(current_user: User = Depends(get_current_user)):
    return UserOut.model_validate(current_user)
