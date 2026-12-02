from datetime import datetime
from pydantic import BaseModel, Field


class RegisterRequest(BaseModel):
    username: str = Field(min_length=3, max_length=32, pattern=r"^[a-zA-Z0-9_.-]+$")
    password: str = Field(min_length=6, max_length=64)
    nickname: str | None = Field(default=None, max_length=32)


class LoginRequest(BaseModel):
    username: str = Field(min_length=3, max_length=32)
    password: str = Field(min_length=6, max_length=64)


class SmsSendRequest(BaseModel):
    phone: str = Field(pattern=r"^1[3-9]\d{9}$")


class SmsLoginRequest(BaseModel):
    phone: str = Field(pattern=r"^1[3-9]\d{9}$")
    code: str = Field(pattern=r"^\d{6}$")


class UserOut(BaseModel):
    id: int
    username: str
    phone: str | None = None
    nickname: str
    credits: int
    is_admin: bool = False
    created_at: datetime

    model_config = {"from_attributes": True}


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    is_new_user: bool = False
    user: UserOut


class MemeOut(BaseModel):
    id: int
    title: str
    caption: str
    category: str
    collection: str | None = None
    style: str
    tags: list[str]
    image_url: str
    thumb_url: str
    format: str
    width: int
    height: int
    is_ai: bool
    prompt: str | None = None
    downloads: int
    likes: int
    created_at: datetime

    model_config = {"from_attributes": True}


class MemeListResponse(BaseModel):
    items: list[MemeOut]
    total: int
    page: int
    page_size: int
    expanded_terms: list[str] = Field(default_factory=list)


class MemeRequestCreate(BaseModel):
    title: str = Field(min_length=1, max_length=60)
    description: str = Field(default="", max_length=200)


class MemeRequestOut(BaseModel):
    id: int
    title: str
    description: str
    votes: int
    status: str
    created_at: datetime

    model_config = {"from_attributes": True}


class StylePresetOut(BaseModel):
    id: str
    name: str
    description: str
    badge: str
    accent: str
    sample_prompt: str


class CreateAiTaskRequest(BaseModel):
    mode: str = Field(default="text2img", pattern=r"^(text2img|img2img)$")
    style: str = Field(default="sticker", max_length=32)
    prompt: str = Field(min_length=2, max_length=300)
    caption: str = Field(default="", max_length=40)
    count: int = Field(default=1, ge=1, le=4)
    transparent_bg: bool = True


class AiTaskOut(BaseModel):
    id: str
    mode: str
    style: str
    prompt: str
    caption: str
    count: int
    transparent_bg: bool
    cost_credits: int
    status: str
    result_urls: list[str]
    error_message: str | None = None
    published_meme_id: int | None = None
    created_at: datetime
    finished_at: datetime | None = None

    model_config = {"from_attributes": True}


class PublishTaskRequest(BaseModel):
    title: str = Field(min_length=1, max_length=80)
    category: str = Field(default="ai", max_length=32)
    caption: str = Field(default="", max_length=80)
    tags: list[str] = Field(default_factory=list)
    image_index: int = Field(default=0, ge=0, le=3)


class CreditPackageOut(BaseModel):
    code: str
    name: str
    credits: int
    price_yuan: float
    amount_fen: int
    tag: str | None = None
    description: str


class CreateOrderRequest(BaseModel):
    package_code: str
    channel: str = Field(default="third_party", max_length=32)


class OrderOut(BaseModel):
    id: str
    package_code: str
    amount_fen: int
    credits: int
    channel: str
    status: str
    pay_hint: str = ""
    created_at: datetime

    model_config = {"from_attributes": True}


class RedeemRequest(BaseModel):
    code: str = Field(min_length=4, max_length=40)


class CreditLedgerOut(BaseModel):
    id: int
    delta: int
    balance_after: int
    reason: str
    ref_id: str | None = None
    note: str
    created_at: datetime

    model_config = {"from_attributes": True}
