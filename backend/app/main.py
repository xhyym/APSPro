from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text

from app.config import get_settings
from app.database import AsyncSessionLocal, init_db, redis_client
from app.routers import admin, auth, billing, community, memes, studio
from app.seed import seed_initial_data

settings = get_settings()


@asynccontextmanager
async def lifespan(_: FastAPI):
    await init_db()
    async with AsyncSessionLocal() as db:
        await seed_initial_data(db)
    yield
    await redis_client.aclose()


app = FastAPI(
    title=f"{settings.app_name} API",
    version="0.1.0",
    lifespan=lifespan,
)

_cors_origins = settings.cors_origin_list
_allow_all_cors = "*" in _cors_origins

app.add_middleware(
    CORSMiddleware,
    allow_origins=[] if _allow_all_cors else _cors_origins,
    allow_origin_regex=r"https?://.*" if _allow_all_cors else None,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/media", StaticFiles(directory=str(settings.storage_dir)), name="media")

app.include_router(auth.router)
app.include_router(memes.router)
app.include_router(studio.router)
app.include_router(billing.router)
app.include_router(community.router)
app.include_router(admin.router)


@app.get("/api/health")
async def health():
    db_ok = False
    redis_ok = False
    try:
        async with AsyncSessionLocal() as db:
            await db.execute(text("SELECT 1"))
            db_ok = True
    except Exception:
        db_ok = False

    try:
        redis_ok = bool(await redis_client.ping())
    except Exception:
        redis_ok = False

    return {
        "status": "ok" if (db_ok and redis_ok) else "degraded",
        "postgres": db_ok,
        "redis": redis_ok,
        "image_provider": settings.image_provider,
        "storage_provider": settings.storage_provider,
        "sms_provider": settings.sms_provider,
    }
