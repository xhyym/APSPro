from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Meme, RedeemCode
from app.services.image_provider import render_sticker_png
from app.services.storage import storage_service


SEED_MEMES = [
    ("收到！马上改", "收到马上改", "work", "sticker", ["打工人", "收到", "职场"], "一只戴耳机的小猫举手敬礼"),
    ("周一灵魂出窍", "不想上班", "work", "doodle", ["打工人", "周一", "摸鱼"], "灵魂飞出体外的疲惫小人"),
    ("准点下班冲刺", "下班啦！", "work", "clay3d", ["打工人", "下班", "开心"], "3D软萌小熊背着包飞奔"),
    ("带薪喝冰美式", "续命中", "work", "sticker", ["打工人", "咖啡", "摸鱼"], "举着超大杯冰美式的橘猫"),
    ("猫猫比心", "贴贴", "pet", "pet", ["萌宠", "比心", "可爱"], "脸红比心的圆脸小奶猫"),
    ("小狗委屈", "原谅我嘛", "pet", "pet", ["萌宠", "道歉", "委屈"], "眼泪汪汪的小白狗"),
    ("震惊到模糊", "啊？真的吗", "crazy", "doodle", ["发疯", "震惊", "吃瓜"], "瞳孔地震的抽象简笔画小人"),
    ("精神状态良好", "我很好！", "crazy", "doodle", ["发疯", "精神状态", "吐槽"], "眼神放空但强颜欢笑的小猫"),
    ("已读乱回", "你说得对", "reply", "sticker", ["日常回复", "敷衍", "聊天"], "竖起大拇指的淡定小熊"),
    ("谢谢老板", "感谢大佬", "reply", "clay3d", ["日常回复", "感谢", "红包"], "双手抱拳鞠躬的3D兔兔"),
    ("代码全绿没BUG", "一次通过", "ai-original", "pixel", ["程序员", "像素", "AI原创"], "复古像素风开心小猫敲代码"),
    ("今晚吃顿好的", "干饭人", "ai-original", "sticker", ["干饭", "开心", "AI原创"], "举着筷子和碗的圆滚滚小猫"),
]


async def seed_initial_data(db: AsyncSession) -> None:
    # Seed a demo redeem code so user can test credit top-up flow immediately
    welcome = (await db.execute(select(RedeemCode).where(RedeemCode.code == "WELCOME20"))).scalar_one_or_none()
    if not welcome:
        db.add(
            RedeemCode(
                code="WELCOME20",
                credits=20,
                max_uses=1000,
                used_count=0,
                is_active=True,
                note="开站体验兑换码",
            )
        )

    await db.commit()
