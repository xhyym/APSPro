import base64
import hashlib
import io
import uuid
from abc import ABC, abstractmethod
from pathlib import Path

import httpx
from PIL import Image, ImageDraw, ImageFont

from app.config import get_settings
from app.services.storage import storage_service


STYLE_PRESETS = [
    {
        "id": "sticker",
        "name": "萌系贴纸风",
        "description": "粗白边、饱和度明快，微信聊天最百搭的卡通贴纸风格",
        "badge": "热门",
        "accent": "#FF5A36",
        "sample_prompt": "一只戴着耳机喝冰美式、眼神放空的橘猫打工人",
    },
    {
        "id": "doodle",
        "name": "发疯简笔画",
        "description": "魔性线条与夸张表情，适合吐槽、发疯、灵魂出窍",
        "badge": "出圈",
        "accent": "#7C3AED",
        "sample_prompt": "抱着头尖叫的抽象小人，周围冒出闪电和问号",
    },
    {
        "id": "clay3d",
        "name": "3D 软萌黏土",
        "description": "圆润 Q 弹的 3D 盲盒手办质感，治愈又高级",
        "badge": "质感",
        "accent": "#0EA5E9",
        "sample_prompt": "软萌柴犬举着“收到”小牌子，圆滚滚 3D 黏土质感",
    },
    {
        "id": "pet",
        "name": "萌宠拟人",
        "description": "把猫猫狗狗变成情绪大师，日常回复高频必备",
        "badge": "高频",
        "accent": "#F59E0B",
        "sample_prompt": "一脸委屈含着泪水的小白狗，爪子比心",
    },
    {
        "id": "pixel",
        "name": "复古像素风",
        "description": "8-bit 电子游戏感，程序员和二次元最爱",
        "badge": "特色",
        "accent": "#10B981",
        "sample_prompt": "像素小猫敲着冒烟的笔记本电脑，头顶写着 BUG",
    },
]

_STYLE_PALETTES = {
    "sticker": ((255, 241, 232), (255, 90, 54), (45, 36, 36)),
    "doodle": ((243, 238, 255), (124, 58, 237), (35, 30, 50)),
    "clay3d": ((230, 246, 255), (14, 165, 233), (24, 48, 72)),
    "pet": ((255, 248, 225), (245, 158, 11), (58, 42, 18)),
    "pixel": ((230, 252, 242), (16, 185, 129), (20, 54, 42)),
}

_FONT_CANDIDATES = [
    "/System/Library/Fonts/PingFang.ttc",
    "/System/Library/Fonts/STHeiti Medium.ttc",
    "/System/Library/Fonts/Hiragino Sans GB.ttc",
    "/usr/share/fonts/truetype/noto/NotoSansCJK-Bold.ttc",
]


def _load_cjk_font(size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    for candidate in _FONT_CANDIDATES:
        if Path(candidate).exists():
            try:
                return ImageFont.truetype(candidate, size=size)
            except Exception:
                continue
    return ImageFont.load_default()


def render_sticker_png(
    title: str,
    caption: str,
    style: str = "sticker",
    seed_text: str = "",
    transparent_bg: bool = True,
) -> bytes:
    """Render a clean, charming vector-like sticker PNG for seeds & mock AI mode."""
    size = 512
    bg_color, accent, ink = _STYLE_PALETTES.get(style, _STYLE_PALETTES["sticker"])
    digest = hashlib.sha256(f"{title}:{caption}:{style}:{seed_text}".encode("utf-8")).digest()

    img = Image.new("RGBA", (size, size), (0, 0, 0, 0) if transparent_bg else (*bg_color, 255))
    draw = ImageDraw.Draw(img)

    # Outer white sticker border & soft card circle
    draw.rounded_rectangle([28, 28, 484, 484], radius=96, fill=(255, 255, 255, 255), outline=(*accent, 255), width=10)
    draw.rounded_rectangle([46, 46, 466, 466], radius=80, fill=(*bg_color, 255))

    # Decorative sparkles
    for i in range(4):
        sx = 85 + (digest[i] % 340)
        sy = 78 + (digest[i + 4] % 110)
        sr = 6 + (digest[i + 8] % 7)
        draw.ellipse([sx - sr, sy - sr, sx + sr, sy + sr], fill=(*accent, 110))

    # Cute mascot face (ears + head)
    cx, cy = 256, 224
    r = 104
    ear_variant = digest[0] % 3
    if ear_variant == 0:
        # Cat ears
        draw.polygon([(cx - 88, cy - 52), (cx - 102, cy - 132), (cx - 26, cy - 92)], fill=(255, 255, 255, 255), outline=(*ink, 255))
        draw.polygon([(cx + 88, cy - 52), (cx + 102, cy - 132), (cx + 26, cy - 92)], fill=(255, 255, 255, 255), outline=(*ink, 255))
    elif ear_variant == 1:
        # Bear round ears
        draw.ellipse([cx - 108, cy - 118, cx - 44, cy - 54], fill=(255, 255, 255, 255), outline=(*ink, 255), width=7)
        draw.ellipse([cx + 44, cy - 118, cx + 108, cy - 54], fill=(255, 255, 255, 255), outline=(*ink, 255), width=7)
    else:
        # Bunny long ears
        draw.rounded_rectangle([cx - 72, cy - 156, cx - 26, cy - 64], radius=22, fill=(255, 255, 255, 255), outline=(*ink, 255), width=7)
        draw.rounded_rectangle([cx + 26, cy - 156, cx + 72, cy - 64], radius=22, fill=(255, 255, 255, 255), outline=(*ink, 255), width=7)

    # Head circle
    draw.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(255, 255, 255, 255), outline=(*ink, 255), width=8)

    # Rosy cheeks
    draw.ellipse([cx - 74, cy + 4, cx - 42, cy + 28], fill=(*accent, 95))
    draw.ellipse([cx + 42, cy + 4, cx + 74, cy + 28], fill=(*accent, 95))

    # Eyes based on mood hash
    mood = digest[1] % 4
    if mood == 0:
        # Happy eyes
        draw.arc([cx - 56, cy - 30, cx - 22, cy + 4], 180, 360, fill=(*ink, 255), width=7)
        draw.arc([cx + 22, cy - 30, cx + 56, cy + 4], 180, 360, fill=(*ink, 255), width=7)
    elif mood == 1:
        # Sparkle dot eyes
        draw.ellipse([cx - 50, cy - 26, cx - 26, cy - 2], fill=(*ink, 255))
        draw.ellipse([cx + 26, cy - 26, cx + 50, cy - 2], fill=(*ink, 255))
        draw.ellipse([cx - 44, cy - 22, cx - 36, cy - 14], fill=(255, 255, 255, 255))
        draw.ellipse([cx + 32, cy - 22, cx + 40, cy - 14], fill=(255, 255, 255, 255))
    elif mood == 2:
        # Tired / slacking flat eyes
        draw.line([(cx - 56, cy - 12), (cx - 22, cy - 12)], fill=(*ink, 255), width=7)
        draw.line([(cx + 22, cy - 12), (cx + 56, cy - 12)], fill=(*ink, 255), width=7)
    else:
        # Surprised / crazy > < eyes
        draw.line([(cx - 52, cy - 24), (cx - 28, cy - 12), (cx - 52, cy)], fill=(*ink, 255), width=7)
        draw.line([(cx + 52, cy - 24), (cx + 28, cy - 12), (cx + 52, cy)], fill=(*ink, 255), width=7)

    # Mouth
    if mood in (0, 1):
        draw.arc([cx - 20, cy + 2, cx + 20, cy + 34], 0, 180, fill=(*ink, 255), width=6)
    elif mood == 2:
        draw.line([(cx - 16, cy + 22), (cx + 16, cy + 22)], fill=(*ink, 255), width=6)
    else:
        draw.ellipse([cx - 14, cy + 8, cx + 14, cy + 38], fill=(*accent, 230), outline=(*ink, 255), width=5)

    # Bottom caption pill
    display_text = (caption or title or "MemePop").strip()[:12]
    font = _load_cjk_font(42 if len(display_text) <= 6 else 32)
    bbox = draw.textbbox((0, 0), display_text, font=font)
    tw = bbox[2] - bbox[0]
    th = bbox[3] - bbox[1]

    pill_w = min(400, max(180, tw + 56))
    px1 = (size - pill_w) // 2
    py1 = 362
    px2 = px1 + pill_w
    py2 = py1 + 74
    draw.rounded_rectangle([px1, py1, px2, py2], radius=36, fill=(*accent, 255))
    draw.text(((size - tw) // 2, py1 + (74 - th) // 2 - 4), display_text, font=font, fill=(255, 255, 255, 255))

    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


class BaseImageProvider(ABC):
    @abstractmethod
    async def generate(
        self,
        prompt: str,
        style: str,
        caption: str,
        count: int,
        transparent_bg: bool,
    ) -> list[str]:
        raise NotImplementedError


class MockStickerProvider(BaseImageProvider):
    """Zero-cost local sticker generator for development & end-to-end testing."""

    async def generate(
        self,
        prompt: str,
        style: str,
        caption: str,
        count: int,
        transparent_bg: bool,
    ) -> list[str]:
        urls: list[str] = []
        for idx in range(count):
            png_bytes = render_sticker_png(
                title=prompt[:10],
                caption=caption or prompt[:8],
                style=style,
                seed_text=f"{uuid.uuid4().hex}-{idx}",
                transparent_bg=transparent_bg,
            )
            rel_path = f"generated/{uuid.uuid4().hex}.png"
            urls.append(storage_service.save_bytes(rel_path, png_bytes))
        return urls


class OpenAICompatibleImageProvider(BaseImageProvider):
    """Connects to OpenAI-compatible image endpoints (Seedream, Wanx, gateway, etc.)."""

    async def generate(
        self,
        prompt: str,
        style: str,
        caption: str,
        count: int,
        transparent_bg: bool,
    ) -> list[str]:
        settings = get_settings()
        if not settings.image_api_base_url or not settings.image_api_key:
            raise RuntimeError("IMAGE_API_BASE_URL 或 IMAGE_API_KEY 未配置")

        style_hint = next((s["name"] for s in STYLE_PRESETS if s["id"] == style), style)
        full_prompt = (
            f"表情包设计，风格：{style_hint}，主体清晰居中，夸张可爱的表情，"
            f"{'纯白干净背景方便抠图，' if transparent_bg else ''}"
            f"画面内容：{prompt}"
        )
        if caption:
            full_prompt += f"，配文情绪：{caption}"

        endpoint = settings.image_api_base_url.rstrip("/") + "/images/generations"
        headers = {"Authorization": f"Bearer {settings.image_api_key}"}
        payload = {
            "model": settings.image_model,
            "prompt": full_prompt,
            "n": count,
            "size": "1024x1024",
            "response_format": "b64_json",
        }

        async with httpx.AsyncClient(timeout=90.0) as client:
            resp = await client.post(endpoint, json=payload, headers=headers)
            resp.raise_for_status()
            data = resp.json()

        urls: list[str] = []
        for item in data.get("data", []):
            if "b64_json" in item:
                raw = base64.b64decode(item["b64_json"])
                rel_path = f"generated/{uuid.uuid4().hex}.png"
                urls.append(storage_service.save_bytes(rel_path, raw))
            elif "url" in item:
                urls.append(item["url"])

        if not urls:
            raise RuntimeError("生图接口未返回有效图片")
        return urls


def get_image_provider() -> BaseImageProvider:
    settings = get_settings()
    if settings.image_provider == "openai_compatible" and settings.image_api_base_url and settings.image_api_key:
        return OpenAICompatibleImageProvider()
    return MockStickerProvider()
