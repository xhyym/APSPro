import io
import mimetypes
from pathlib import Path

import boto3
from botocore.config import Config
from PIL import Image

from app.config import get_settings


def _guess_content_type(path: str) -> str:
    ctype, _ = mimetypes.guess_type(path)
    return ctype or "application/octet-stream"


def _make_webp_thumb(image_bytes: bytes, max_size: int = 320) -> bytes:
    with Image.open(io.BytesIO(image_bytes)) as img:
        img = img.convert("RGBA")
        img.thumbnail((max_size, max_size), Image.Resampling.LANCZOS)
        buf = io.BytesIO()
        img.save(buf, format="WEBP", quality=82, method=4)
        return buf.getvalue()


class LocalMediaStorage:
    """Local filesystem storage fallback."""

    def __init__(self) -> None:
        self.settings = get_settings()

    def save_bytes(self, relative_path: str, content: bytes, content_type: str | None = None) -> str:
        rel = relative_path.lstrip("/")
        target: Path = self.settings.storage_dir / rel
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(content)
        base = self.settings.public_base_url.rstrip("/")
        return f"{base}/media/{rel}"


class R2MediaStorage:
    """Cloudflare R2 (S3-compatible) storage driver."""

    def __init__(self) -> None:
        self.settings = get_settings()
        self.bucket = self.settings.r2_bucket
        self.public_base = self.settings.r2_public_base_url.rstrip("/")
        self.client = boto3.client(
            "s3",
            endpoint_url=self.settings.r2_endpoint.rstrip("/"),
            aws_access_key_id=self.settings.r2_access_key_id,
            aws_secret_access_key=self.settings.r2_secret_access_key,
            region_name="auto",
            config=Config(signature_version="s3v4"),
        )

    def save_bytes(self, relative_path: str, content: bytes, content_type: str | None = None) -> str:
        key = relative_path.lstrip("/")
        self.client.put_object(
            Bucket=self.bucket,
            Key=key,
            Body=content,
            ContentType=content_type or _guess_content_type(key),
            CacheControl="public, max-age=31536000, immutable",
        )
        return f"{self.public_base}/{key}"


class StorageFacade:
    def __init__(self) -> None:
        self._driver: LocalMediaStorage | R2MediaStorage | None = None

    @property
    def driver(self) -> LocalMediaStorage | R2MediaStorage:
        if self._driver is None:
            s = get_settings()
            if (
                s.storage_provider == "r2"
                and s.r2_endpoint
                and s.r2_bucket
                and s.r2_access_key_id
                and s.r2_secret_access_key
                and s.r2_public_base_url
            ):
                self._driver = R2MediaStorage()
            else:
                self._driver = LocalMediaStorage()
        return self._driver

    def save_bytes(self, relative_path: str, content: bytes, content_type: str | None = None) -> str:
        return self.driver.save_bytes(relative_path, content, content_type=content_type)

    def save_image_with_thumb(self, relative_path: str, image_bytes: bytes) -> tuple[str, str]:
        orig_url = self.save_bytes(relative_path, image_bytes)
        stem = relative_path.rsplit(".", 1)[0]
        thumb_rel = f"thumbs/{stem}.webp"
        try:
            thumb_bytes = _make_webp_thumb(image_bytes)
            thumb_url = self.save_bytes(thumb_rel, thumb_bytes, content_type="image/webp")
        except Exception:
            thumb_url = orig_url
        return orig_url, thumb_url


storage_service = StorageFacade()
