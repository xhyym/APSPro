import base64
import hashlib
import hmac
import json
import secrets
import uuid
from datetime import datetime, timezone
from urllib.parse import quote

import httpx
from fastapi import HTTPException, status

from app.config import get_settings
from app.database import redis_client

SMS_CODE_TTL_SECONDS = 300
SMS_COOLDOWN_SECONDS = 60
SMS_MAX_VERIFY_ERRORS = 5


def _percent_encode(value: str) -> str:
    return quote(str(value), safe="~")


def _sign_aliyun_rpc(params: dict[str, str], access_key_secret: str) -> str:
    sorted_items = sorted(params.items(), key=lambda kv: kv[0])
    canonicalized = "&".join(f"{_percent_encode(k)}={_percent_encode(v)}" for k, v in sorted_items)
    string_to_sign = f"POST&%2F&{_percent_encode(canonicalized)}"
    digest = hmac.new(
        f"{access_key_secret}&".encode("utf-8"),
        string_to_sign.encode("utf-8"),
        hashlib.sha1,
    ).digest()
    return base64.b64encode(digest).decode("utf-8")


async def _send_via_aliyun(phone: str, code: str) -> None:
    settings = get_settings()
    if not all(
        [
            settings.aliyun_sms_access_key_id,
            settings.aliyun_sms_access_key_secret,
            settings.aliyun_sms_sign_name,
            settings.aliyun_sms_template_code,
        ]
    ):
        raise RuntimeError("阿里云短信配置不完整，请检查 AccessKey、签名和模板 Code")

    params = {
        "AccessKeyId": settings.aliyun_sms_access_key_id,
        "Action": "SendSms",
        "Format": "JSON",
        "PhoneNumbers": phone,
        "RegionId": "cn-hangzhou",
        "SignName": settings.aliyun_sms_sign_name,
        "SignatureMethod": "HMAC-SHA1",
        "SignatureNonce": str(uuid.uuid4()),
        "SignatureVersion": "1.0",
        "TemplateCode": settings.aliyun_sms_template_code,
        "TemplateParam": json.dumps({"code": code}, ensure_ascii=False),
        "Timestamp": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "Version": "2017-05-25",
    }
    params["Signature"] = _sign_aliyun_rpc(params, settings.aliyun_sms_access_key_secret)

    async with httpx.AsyncClient(timeout=10.0) as client:
        resp = await client.post("https://dysmsapi.aliyuncs.com/", data=params)
        resp.raise_for_status()
        data = resp.json()

    if data.get("Code") != "OK":
        raise RuntimeError(f"阿里云短信发送失败: {data.get('Code')} - {data.get('Message')}")


async def send_login_sms(phone: str) -> dict:
    settings = get_settings()
    cool_key = f"memepop:sms:cool:{phone}"
    code_key = f"memepop:sms:code:{phone}"
    err_key = f"memepop:sms:err:{phone}"
    day_str = datetime.now(timezone.utc).strftime("%Y%m%d")
    daily_key = f"memepop:sms:daily:{phone}:{day_str}"

    # 1. Cooldown check (60s)
    ttl = await redis_client.ttl(cool_key)
    if ttl and ttl > 0:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"发送太频繁，请 {ttl} 秒后再试",
        )

    # 2. Daily limit check
    daily_count = int(await redis_client.get(daily_key) or 0)
    if daily_count >= settings.sms_daily_limit:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="今日该手机号获取验证码次数已达上限，请明天再试",
        )

    code = f"{secrets.randbelow(1_000_000):06d}"

    # 3. Send via Aliyun or Mock
    if settings.sms_provider == "aliyun":
        try:
            await _send_via_aliyun(phone, code)
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=str(exc),
            ) from exc
    else:
        print(f"[MemePop SMS Mock] phone={phone} code={code} (valid 5m)")

    # 4. Persist code & rate limits in Redis
    pipe = redis_client.pipeline()
    pipe.set(code_key, code, ex=SMS_CODE_TTL_SECONDS)
    pipe.set(cool_key, "1", ex=SMS_COOLDOWN_SECONDS)
    pipe.delete(err_key)
    pipe.incr(daily_key)
    pipe.expire(daily_key, 86400)
    await pipe.execute()

    result: dict = {
        "sent": True,
        "cooldown_seconds": SMS_COOLDOWN_SECONDS,
        "expires_in": SMS_CODE_TTL_SECONDS,
        "provider": settings.sms_provider,
    }
    if settings.sms_provider != "aliyun" and settings.app_env == "development":
        result["dev_code"] = code
    return result


async def verify_login_sms(phone: str, code: str) -> None:
    code_key = f"memepop:sms:code:{phone}"
    err_key = f"memepop:sms:err:{phone}"

    stored = await redis_client.get(code_key)
    if not stored:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="验证码已过期或未发送，请重新获取")

    if not hmac.compare_digest(stored, code.strip()):
        errors = await redis_client.incr(err_key)
        await redis_client.expire(err_key, SMS_CODE_TTL_SECONDS)
        if errors >= SMS_MAX_VERIFY_ERRORS:
            await redis_client.delete(code_key, err_key)
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="验证码连续输错次数过多，已失效，请重新获取",
            )
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="验证码错误，请重试")

    # One-time use: consume immediately
    await redis_client.delete(code_key, err_key)
