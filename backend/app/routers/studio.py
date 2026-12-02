import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.database import AsyncSessionLocal, get_db, redis_client
from app.models import AiTask, Meme, User
from app.schemas import AiTaskOut, CreateAiTaskRequest, MemeOut, PublishTaskRequest, StylePresetOut
from app.security import get_current_user
from app.services.credits import adjust_credits
from app.services.image_provider import STYLE_PRESETS, get_image_provider

router = APIRouter(prefix="/api/studio", tags=["studio"])


def _calc_cost(count: int) -> int:
    # Single sticker = 2 credits; 4-pack bundle = 6 credits (discounted!)
    if count >= 4:
        return 6
    return count * 2


async def _run_generation_job(task_id: str) -> None:
    async with AsyncSessionLocal() as db:
        result = await db.execute(select(AiTask).where(AiTask.id == task_id))
        task = result.scalar_one_or_none()
        if not task:
            return

        task.status = "running"
        await db.commit()

        try:
            provider = get_image_provider()
            urls = await provider.generate(
                prompt=task.prompt,
                style=task.style,
                caption=task.caption,
                count=task.count,
                transparent_bg=task.transparent_bg,
            )
            task.status = "succeeded"
            task.result_urls = urls
            task.finished_at = datetime.now(timezone.utc)
            await db.commit()
        except Exception as exc:
            task.status = "failed"
            task.error_message = str(exc)
            task.finished_at = datetime.now(timezone.utc)
            await adjust_credits(
                db,
                user_id=task.user_id,
                delta=task.cost_credits,
                reason="ai_refund",
                ref_id=task.id,
                note="AI 生成失败自动退还积分",
            )
            await db.commit()


@router.get("/styles", response_model=list[StylePresetOut])
async def list_styles():
    return [StylePresetOut(**s) for s in STYLE_PRESETS]


@router.post("/tasks", response_model=AiTaskOut)
async def create_task(
    payload: CreateAiTaskRequest,
    background_tasks: BackgroundTasks,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    cost = _calc_cost(payload.count)
    task_id = str(uuid.uuid4())

    await adjust_credits(
        db,
        user_id=current_user.id,
        delta=-cost,
        reason="ai_generate",
        ref_id=task_id,
        note=f"AI 生成表情包（{payload.count} 张，风格：{payload.style}）",
    )

    task = AiTask(
        id=task_id,
        user_id=current_user.id,
        mode=payload.mode,
        style=payload.style,
        prompt=payload.prompt.strip(),
        caption=payload.caption.strip(),
        count=payload.count,
        transparent_bg=payload.transparent_bg,
        cost_credits=cost,
        status="pending",
        result_urls=[],
    )
    db.add(task)
    await db.commit()
    await db.refresh(task)

    background_tasks.add_task(_run_generation_job, task.id)
    return AiTaskOut.model_validate(task)


@router.get("/tasks", response_model=list[AiTaskOut])
async def list_my_tasks(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    rows = (
        await db.execute(
            select(AiTask)
            .where(AiTask.user_id == current_user.id)
            .order_by(desc(AiTask.created_at))
            .limit(30)
        )
    ).scalars().all()
    return [AiTaskOut.model_validate(r) for r in rows]


@router.get("/tasks/{task_id}", response_model=AiTaskOut)
async def get_task(
    task_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    row = (
        await db.execute(
            select(AiTask).where(AiTask.id == task_id, AiTask.user_id == current_user.id)
        )
    ).scalar_one_or_none()
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="任务不存在")
    return AiTaskOut.model_validate(row)


@router.post("/tasks/{task_id}/publish", response_model=MemeOut)
async def publish_task_to_gallery(
    task_id: str,
    payload: PublishTaskRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    settings = get_settings()
    task = (
        await db.execute(
            select(AiTask).where(AiTask.id == task_id, AiTask.user_id == current_user.id).with_for_update()
        )
    ).scalar_one_or_none()
    if not task or task.status != "succeeded" or not task.result_urls:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="该任务尚未成功生成图片")
    if task.published_meme_id:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="该作品已投稿至公共广场")

    idx = min(payload.image_index, len(task.result_urls) - 1)
    url = task.result_urls[idx]
    meme = Meme(
        title=payload.title.strip(),
        caption=(payload.caption or task.caption).strip(),
        category=payload.category,
        collection="AI原创工坊",
        style=task.style,
        tags=payload.tags or [task.style, "AI原创"],
        image_url=url,
        thumb_url=url,
        format="png",
        width=512,
        height=512,
        is_ai=True,
        is_public=True,
        prompt=task.prompt,
        author_id=current_user.id,
    )
    db.add(meme)
    await db.flush()

    task.published_meme_id = meme.id
    if settings.publish_reward_credits > 0:
        await adjust_credits(
            db,
            user_id=current_user.id,
            delta=settings.publish_reward_credits,
            reason="publish_reward",
            ref_id=str(meme.id),
            note=f"公开投稿表情包《{meme.title}》奖励积分",
        )

    await db.commit()
    await db.refresh(meme)

    # Clear cached meme list pages
    try:
        keys = await redis_client.keys("memepop:memes:*")
        if keys:
            await redis_client.delete(*keys)
    except Exception:
        pass

    return MemeOut.model_validate(meme)
