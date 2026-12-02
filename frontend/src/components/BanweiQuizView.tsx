import { Award, CheckCircle2, Coins, Copy, RotateCcw, Sparkles } from "lucide-react";
import { useState } from "react";
import { api } from "../api/client";
import type { User } from "../types";

interface BanweiQuizViewProps {
  user: User | null;
  onRequireAuth: () => void;
  onRefreshUser: () => Promise<void>;
  onOpenStudio: (preset?: { prompt?: string; style?: string }) => void;
  onToast: (msg: string) => void;
}

interface Question {
  q: string;
  dim: "morning" | "chat" | "coffee" | "weekend" | "mental";
  options: Array<{ label: string; score: number }>;
}

const QUESTIONS: Question[] = [
  {
    q: "1. 周一早上闹钟响的那一秒，你的第一反应是？",
    dim: "morning",
    options: [
      { label: "神清气爽，期待新的一周！", score: 0 },
      { label: "再眯 5 分钟，掐点卡着打卡线", score: 5 },
      { label: "开始计算离周五还有多少小时", score: 8 },
      { label: "灵魂已辞职，肉体在自动穿衣", score: 10 },
    ],
  },
  {
    q: "2. 微信群里收到“在吗？有个小需求”，你的下意识回复是？",
    dim: "chat",
    options: [
      { label: "热情秒回：在的，请说！", score: 2 },
      { label: "先装没看见，过十分钟回“刚看到”", score: 6 },
      { label: "先发一张“收到！马上改”猫猫表情", score: 8 },
      { label: "呼吸骤停，血压拉满，表面回复“好的收到”", score: 10 },
    ],
  },
  {
    q: "3. 你每天对咖啡 / 奶茶的依赖程度？",
    dim: "coffee",
    options: [
      { label: "基本不喝，白开水战神", score: 0 },
      { label: "偶尔下午犯困来一杯", score: 4 },
      { label: "早八冰美式 + 下午奶茶双管齐下", score: 8 },
      { label: "血管里流的已经不是血，是双份浓缩", score: 10 },
    ],
  },
  {
    q: "4. 平时和朋友聊天，最常脱口而出的口头禅是？",
    dim: "chat",
    options: [
      { label: "哈哈哈哈 / 走去玩", score: 0 },
      { label: "好的收到 / 辛苦啦", score: 6 },
      { label: "我们对齐一下颗粒度 / 晚点同步你", score: 9 },
      { label: "连跟家人约饭都在说“拉个会同步一下”", score: 10 },
    ],
  },
  {
    q: "5. 周六下午手机突然震动了一下，你的第一直觉？",
    dim: "weekend",
    options: [
      { label: "肯定是快递到了或者朋友约饭", score: 0 },
      { label: "先瞥一眼锁屏，祈祷不是工作群", score: 6 },
      { label: "心跳漏一拍，以为线上出 Bug 了", score: 9 },
      { label: "已经条件反射摸向旁边的笔记本电脑", score: 10 },
    ],
  },
  {
    q: "6. 你的桌面 / 微信收藏夹里，表情包的主要画风是？",
    dim: "mental",
    options: [
      { label: "可爱萌宠 / 阳光日常", score: 1 },
      { label: "礼貌营业：收到、谢谢老板、比心", score: 6 },
      { label: "阴阳怪气、发疯文学、小丑竟是我自己", score: 9 },
      { label: "已经全套“电子包浆”发绿糊图，越糊越爽", score: 10 },
    ],
  },
  {
    q: "7. 面对“这个方案我们还是用回第一版吧”，你的内心状态？",
    dim: "mental",
    options: [
      { label: "没事，当锻炼手速了", score: 1 },
      { label: "深呼吸三秒，微笑打出“好的没问题”", score: 6 },
      { label: "在工位默默打开招聘软件看两眼", score: 8 },
      { label: "已经波澜不惊，甚至提前把第一版命名为“最终不改版”", score: 10 },
    ],
  },
  {
    q: "8. 下班走出公司大楼那一刻，你通常在干嘛？",
    dim: "morning",
    options: [
      { label: "活力满满去健身 / 聚餐 / 逛街", score: 0 },
      { label: "戴上降噪耳机，拒绝和任何人眼神交流", score: 6 },
      { label: "只想原地躺平刷手机，谁叫我出门跟谁急", score: 8 },
      { label: "大脑强制进入节能模式，连晚饭吃啥都懒得想", score: 10 },
    ],
  },
  {
    q: "9. 看到日历上显示明天是法定节假日，你的心情？",
    dim: "weekend",
    options: [
      { label: "太棒了，早就规划好旅行路线", score: 1 },
      { label: "先检查一下要不要调休补班", score: 7 },
      { label: "疯狂在群里转发“放假啦”动图", score: 8 },
      { label: "放假前一天就开始焦虑假期结束", score: 10 },
    ],
  },
  {
    q: "10. 如果现在给你 10 秒生成一张代表你此刻状态的表情包，你会画什么？",
    dim: "coffee",
    options: [
      { label: "闪闪发光的元气小狗", score: 1 },
      { label: "戴着墨镜淡定喝茶的橘猫", score: 5 },
      { label: "端着超大杯冰美式但眼神放空的熊猫", score: 8 },
      { label: "一边冒烟敲键盘一边喊“我很好”的抽象小人", score: 10 },
    ],
  },
];

const TIERS = [
  { max: 20, title: "0% 纯天然野生人类", badge: "清新无味", color: "#10B97C", prompt: "阳光元气小猫在草地上打滚晒太阳", desc: "你身上几乎没有班味！保持这份松弛感，你是职场里最稀缺的快乐源泉。" },
  { max: 40, title: "微醺实习生", badge: "淡淡茶香", color: "#0EA5E9", prompt: "戴着耳机喝奶茶开心摸鱼的小熊", desc: "偶尔被需求折磨一下，但下班秒切生活模式，班味一吹就散。" },
  { max: 60, title: "标准职场熟练工", badge: "中度班味", color: "#6C5CE7", prompt: "礼貌微笑举着收到牌子的橘猫打工人", desc: "精通“好的收到”“辛苦啦”全套职场黑话，微信表情包一半都是营业用图。" },
  { max: 78, title: "冰美式驱动型牛马", badge: "浓郁班味", color: "#F59E0B", prompt: "端着超大杯冰美式、黑眼圈明显的淡定猫猫", desc: "咖啡续命、摸鱼续魂，发疯文学重度爱好者，但关键时刻交付依然稳得一批。" },
  { max: 92, title: "工位精神体修士", badge: "重度包浆", color: "#EF4444", prompt: "灵魂飞出体外但手还在敲键盘的抽象小人", desc: "肉体已和人体工学椅融为一体，说话自带“对齐颗粒度”，建议立刻来张发疯表情包回血。" },
  { max: 100, title: "赛博工位活化石", badge: "满级核浓度", color: "#131629", prompt: "穿着西装冒着电火花大喊我很好的像素机器猫", desc: "恭喜达成满级班味！连做梦都在改需求，快领 3 积分去 AI 工坊画一张专属发疯表情发群里！" },
];

export function BanweiQuizView({
  user,
  onRequireAuth,
  onRefreshUser,
  onOpenStudio,
  onToast,
}: BanweiQuizViewProps) {
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<number[]>([]);
  const [claiming, setClaiming] = useState(false);
  const [claimed, setClaimed] = useState(false);

  const finished = answers.length === QUESTIONS.length;
  const totalScore = answers.reduce((a, b) => a + b, 0);
  const tier = TIERS.find((t) => totalScore <= t.max) || TIERS[TIERS.length - 1];

  const handleAnswer = (score: number) => {
    const next = [...answers, score];
    setAnswers(next);
    if (step < QUESTIONS.length - 1) setStep(step + 1);
  };

  const handleClaimReward = async () => {
    if (!user) {
      onRequireAuth();
      return;
    }
    setClaiming(true);
    try {
      const res = await api.claimBanweiReward();
      setClaimed(true);
      if (res.already_claimed) {
        onToast("你已经领过班味测试奖励啦，直接去 AI 工坊玩吧！");
      } else {
        onToast(`领取成功！已到账 +${res.credits_added} 体验积分`);
        await onRefreshUser();
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : "领取失败");
    } finally {
      setClaiming(false);
    }
  };

  const dimScore = (dim: Question["dim"]) => {
    let sum = 0;
    let max = 0;
    QUESTIONS.forEach((q, i) => {
      if (q.dim === dim) {
        sum += answers[i] || 0;
        max += 10;
      }
    });
    return max ? Math.round((sum / max) * 100) : 0;
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <div className="rounded-[32px] border-[1.5px] border-ink bg-white p-6 shadow-neo sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-ink bg-brand px-3 py-1 text-xs font-black text-ink">
            <Award className="h-3.5 w-3.5" />
            互动测试 · 测完领 +3 体验积分
          </span>
          {!finished && (
            <span className="font-mono text-xs font-black text-ink-muted">
              进度 {step + 1} / {QUESTIONS.length}
            </span>
          )}
        </div>

        <h1 className="mt-3 text-2xl font-black tracking-tight text-ink sm:text-3xl">
          班味浓度测试 · 10 题测出你的职场含班量
        </h1>

        {!finished ? (
          <div className="mt-6">
            {/* Progress bar */}
            <div className="h-2.5 w-full overflow-hidden rounded-full border border-ink/15 bg-paper">
              <div
                className="h-full bg-gradient-to-r from-brand to-pop transition-all duration-300"
                style={{ width: `${((step + 1) / QUESTIONS.length) * 100}%` }}
              />
            </div>

            <div className="mt-6 text-lg font-extrabold text-ink">{QUESTIONS[step].q}</div>
            <div className="mt-4 space-y-2.5">
              {QUESTIONS[step].options.map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => handleAnswer(opt.score)}
                  className="flex w-full items-center justify-between rounded-2xl border-[1.5px] border-ink/15 bg-paper/50 px-4 py-3.5 text-left text-sm font-bold text-ink transition hover:-translate-y-0.5 hover:border-ink hover:bg-brand-50"
                >
                  <span>{opt.label}</span>
                  <span className="text-xs text-ink-muted">→</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="mt-6 space-y-6">
            {/* Result Card */}
            <div className="dot-pattern rounded-3xl border-[1.5px] border-ink bg-brand-50 p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className="rounded-full px-3 py-1 text-xs font-black text-white"
                  style={{ backgroundColor: tier.color }}
                >
                  {tier.badge}
                </span>
                <span className="font-mono text-3xl font-black text-ink">{totalScore}%</span>
              </div>
              <h2 className="mt-2 text-2xl font-black text-ink">{tier.title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted">{tier.desc}</p>

              {/* 5 Dimensions */}
              <div className="mt-5 grid gap-2.5 sm:grid-cols-2">
                {[
                  { key: "morning" as const, label: "早八怨念" },
                  { key: "chat" as const, label: "职场黑话" },
                  { key: "coffee" as const, label: "咖啡续命" },
                  { key: "weekend" as const, label: "周末应激" },
                  { key: "mental" as const, label: "精神包浆" },
                ].map((d) => {
                  const val = dimScore(d.key);
                  return (
                    <div key={d.key} className="rounded-xl border border-ink/10 bg-white px-3 py-2">
                      <div className="flex justify-between text-xs font-bold text-ink">
                        <span>{d.label}</span>
                        <span className="font-mono text-pop">{val}%</span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-paper">
                        <div className="h-full bg-brand" style={{ width: `${val}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Action buttons */}
            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                disabled={claiming || claimed}
                onClick={handleClaimReward}
                className="inline-flex items-center justify-center gap-2 rounded-2xl border-[1.5px] border-ink bg-brand py-3 text-sm font-black text-ink shadow-neo-sm transition hover:bg-brand-400 disabled:opacity-60"
              >
                {claimed ? <CheckCircle2 className="h-4 w-4" /> : <Coins className="h-4 w-4" />}
                {claimed ? "已领取 +3 积分" : user ? "领取 +3 体验积分" : "登录领取 +3 体验积分"}
              </button>
              <button
                type="button"
                onClick={() => onOpenStudio({ prompt: tier.prompt, style: "sticker" })}
                className="inline-flex items-center justify-center gap-2 rounded-2xl bg-ink py-3 text-sm font-black text-white transition hover:bg-pop"
              >
                <Sparkles className="h-4 w-4 text-brand" />
                AI 画一张我的专属班味表情
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ink/10 pt-4 text-xs">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard
                    .writeText(`我在 MemePop 测出班味浓度 ${totalScore}%【${tier.title}】！${tier.desc}`)
                    .then(() => onToast("已复制测试结果文案，快发群里比比谁班味更重！"));
                }}
                className="inline-flex items-center gap-1 font-bold text-pop hover:underline"
              >
                <Copy className="h-3.5 w-3.5" />
                复制战绩发群里
              </button>
              <button
                type="button"
                onClick={() => {
                  setStep(0);
                  setAnswers([]);
                }}
                className="inline-flex items-center gap-1 font-bold text-ink-muted hover:text-ink"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                重新测试
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
