from functools import lru_cache
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict


BASE_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=BASE_DIR / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "MemePop"
    app_env: str = "development"
    secret_key: str = "memepop-dev-secret-change-me"

    database_url: str
    redis_url: str

    cors_origins: str = "http://localhost:5610,http://127.0.0.1:5610"
    public_base_url: str = "http://127.0.0.1:8610"

    image_provider: str = "mock"
    image_api_base_url: str = ""
    image_api_key: str = ""
    image_model: str = "seedream-3.0"

    signup_bonus_credits: int = 10
    publish_reward_credits: int = 2
    admin_phones: str = ""

    # SMS / Aliyun Dysmsapi
    sms_provider: str = "mock"
    aliyun_sms_access_key_id: str = ""
    aliyun_sms_access_key_secret: str = ""
    aliyun_sms_sign_name: str = ""
    aliyun_sms_template_code: str = ""
    sms_daily_limit: int = 10

    # Object Storage: local | r2
    storage_provider: str = "local"
    r2_endpoint: str = ""
    r2_bucket: str = ""
    r2_access_key_id: str = ""
    r2_secret_access_key: str = ""
    r2_public_base_url: str = ""

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def admin_phone_set(self) -> set[str]:
        return {p.strip() for p in self.admin_phones.split(",") if p.strip()}

    @property
    def storage_dir(self) -> Path:
        path = BASE_DIR / "storage"
        path.mkdir(parents=True, exist_ok=True)
        return path


@lru_cache
def get_settings() -> Settings:
    return Settings()
