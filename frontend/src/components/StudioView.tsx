import {
  CheckCircle2,
  Coins,
  Copy,
  Download,
  Loader2,
  Share2,
  Sparkles,
  Type,
  Wand2,
} from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "../api/client";
import type { AiTask, StylePreset, User } from "../types";
import { copyImageBlob, downloadBlob, renderMemeWithCaption } from "../utils/memeCanvas";

interface StudioViewProps {
  styles: StylePreset[];
  user: User | null;
  initialPrompt?: string;
  initialStyle?: string;
  onRequireAuth: () => void;
  onOpenPricing: () => void;
  onRefreshUser: () => Promise<void>;
  onPublished: () => void;
  onToast: (msg: string) => void;
}

export function StudioView({
  styles,
  user,
  initialPrompt,
  initialStyle,
  onRequireAuth,
  onOpenPricing,
  onRefreshUser,
  onPublished,
  onToast,
}: StudioViewProps) {
  const [selectedStyle, setSelectedStyle] = useState(initialStyle || "sticker");
  const [prompt, setPrompt] = useState(initialPrompt || "");
  const [caption, setCaption] = useState("");
  const [count, setCount] = useState<1 | 4>(1);
  const [transparentBg, setTransparentBg] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [tasks, setTasks] = useState<AiTask[]>([]);
  const [activeTask, setActiveTask] = useState<AiTask | null>(null);
  const [selectedImgIdx, setSelectedImgIdx] = useState(0);
  const [overlayText, setOverlayText] = useState("");
  const [publishing, setPublishing] = useState(false);

  useEffect(() => {
    if (initialStyle) setSelectedStyle(initialStyle);
    if (initialPrompt) setPrompt(initialPrompt);
  }, [initialPrompt, initialStyle]);

  useEffect(() => {
    if (!user) {
      setTasks([]);
      return;
    }
    api.getTasks().then((list) => {
      setTasks(list);
      if (list.length > 0 && !activeTask) setActiveTask(list[0]);
    }).catch(() => {});
  }, [user]);

  // Poll pending/running task
  useEffect(() => {
    if (!activeTask || (activeTask.status !== "pending" && activeTask.status !== "running")) return;
    const timer = setInterval(async () => {
      try {
        const latest = await api.getTask(activeTask.id);
        setActiveTask(latest);
        setTasks((prev) => prev.map((t) => (t.id === latest.id ? latest : t)));
        if (latest.status === "succeeded") {
          onToast("AI 表情包生成完成！");
          await onRefreshUser();
        } else if (latest.status === "failed") {
          onToast(`生成失败已自动退还积分：${latest.error_message || ""}`);
          await onRefreshUser();
        }
      } catch {
        // ignore transient poll error
      }
    }, 1200);
    return () => clearInterval(timer);
  }, [activeTask, onRefreshUser, onToast]);

  const cost = count === 4 ? 6 : 2;

  const handleGenerate = async () => {
    if (!user) {
      onRequireAuth();
      return;
    }
    if (!prompt.trim()) {
      onToast("请先输入你想画的表情包画面描述");
      return;
    }
    if (user.credits < cost) {
      onToast(`积分不足（需要 ${cost} 积分，当前剩余 ${user.credits} 积分）`);
      onOpenPricing();
      return;
    }

    setSubmitting(true);
    try {
      const task = await api.createTask({
        mode: "text2img",
        style: selectedStyle,
        prompt: prompt.trim(),
        caption: caption.trim(),
        count,
        transparent_bg: transparentBg,
      });
      setActiveTask(task);
      setSelectedImgIdx(0);
      setOverlayText("");
      setTasks((prev) => [task, ...prev]);
      await onRefreshUser();
    } catch (err) {
      onToast(err instanceof Error ? err.message : "提交失败");
    } finally {
      setSubmitting(false);
    }
  };

  const activeImageUrl = activeTask?.result_urls?.[selectedImgIdx] || "";

  const handleExport = async (mode: "copy" | "download") => {
    if (!activeImageUrl) return;
    try {
      const blob = overlayText.trim()
        ? await renderMemeWithCaption(activeImageUrl, {
            text: overlayText,
            position: "bottom",
            color: "#FFFFFF",
            strokeColor: "#1E293B",
            fontSize: 44,
          })
        : await (await fetch(activeImageUrl)).blob();

      if (mode === "copy") {
        await copyImageBlob(blob);
        onToast("已复制图片，直接粘贴到微信！");
      } else {
        downloadBlob(blob, `memepop-ai-${Date.now()}.png`);
        onToast("已下载 PNG 表情包");
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : "导出失败");
    }
  };

  const handlePublish = async () => {
    if (!activeTask || activeTask.published_meme_id) return;
    setPublishing(true);
    try {
      await api.publishTask(activeTask.id, {
        title: (caption || prompt).slice(0, 20),
        category: "ai",
        caption: overlayText || caption,
        tags: [selectedStyle, "AI原创"],
        image_index: selectedImgIdx,
      });
      onToast("投稿成功！已公开到图库广场并奖励 +2 积分");
      const refreshed = await api.getTask(activeTask.id);
      setActiveTask(refreshed);
      setTasks((prev) => prev.map((t) => (t.id === refreshed.id ? refreshed : t)));
      await onRefreshUser();
      onPublished();
    } catch (err) {
      onToast(err instanceof Error ? err.message : "投稿失败");
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Controls */}
        <div className="space-y-5 rounded-3xl border border-slate-200/80 bg-white p-6 shadow-card lg:col-span-5">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 text-xs font-bold text-brand-600">
              <Sparkles className="h-3.5 w-3.5" />
              AI 表情包工坊
            </div>
            <h2 className="mt-2 text-2xl font-extrabold text-slate-900">一句话生成专属表情包</h2>
            <p className="mt-1 text-sm text-slate-500">
              选择喜欢的画风，输入情绪或角色，生成后可在线加字并投稿赚积分。
            </p>
          </div>

          {/* Style presets */}
          <div>
            <label className="text-xs font-bold uppercase tracking-wide text-slate-500">1. 选择画风模板</label>
            <div className="mt-2 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-2">
              {styles.map((s) => {
                const active = selectedStyle === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      setSelectedStyle(s.id);
                      if (!prompt.trim()) setPrompt(s.sample_prompt);
                    }}
                    className={`rounded-2xl border p-3 text-left transition ${
                      active
                        ? "border-brand-500 bg-brand-50/60 ring-2 ring-brand-100"
                        : "border-slate-200 bg-white hover:border-slate-300"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-sm font-bold text-slate-900">{s.name}</span>
                      <span
                        className="rounded-full px-1.5 py-0.5 text-[10px] font-bold text-white"
                        style={{ backgroundColor: s.accent }}
                      >
                        {s.badge}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-[11px] text-slate-500">{s.description}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Prompt */}
          <div>
            <label className="text-xs font-bold uppercase tracking-wide text-slate-500">2. 描述画面</label>
            <textarea
              rows={3}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="例如：一只戴着墨镜、端着冰美式、眼神淡定的橘猫打工人"
              className="mt-2 w-full rounded-2xl border border-slate-200 bg-slate-50 p-3 text-sm outline-none transition focus:border-brand-500 focus:bg-white"
            />
          </div>

          {/* Caption & options */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="text-xs font-bold text-slate-500">自带配文（可选）</label>
              <input
                type="text"
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                maxLength={16}
                placeholder="如：收到马上改"
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-brand-500 focus:bg-white"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-500">生成规格</label>
              <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setCount(1)}
                  className={`rounded-xl border py-2 text-xs font-bold transition ${
                    count === 1 ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 text-slate-600"
                  }`}
                >
                  单张 · 2 积分
                </button>
                <button
                  type="button"
                  onClick={() => setCount(4)}
                  className={`rounded-xl border py-2 text-xs font-bold transition ${
                    count === 4 ? "border-brand-500 bg-brand-500 text-white" : "border-slate-200 text-slate-600"
                  }`}
                >
                  4 连套图 · 6 积分
                </button>
              </div>
            </div>
          </div>

          <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm">
            <span className="font-medium text-slate-700">自动透明底（适配微信贴纸）</span>
            <input
              type="checkbox"
              checked={transparentBg}
              onChange={(e) => setTransparentBg(e.target.checked)}
              className="h-4 w-4 accent-brand-500"
            />
          </label>

          {/* Submit */}
          <button
            type="button"
            disabled={submitting}
            onClick={handleGenerate}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-brand-500 py-3.5 text-base font-extrabold text-white shadow-md transition hover:bg-brand-600 disabled:opacity-60"
          >
            {submitting ? <Loader2 className="h-5 w-5 animate-spin" /> : <Wand2 className="h-5 w-5" />}
            <span>{user ? `立即生成（消耗 ${cost} 积分）` : "登录后免费体验 AI 生成"}</span>
          </button>

          {user && (
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span className="inline-flex items-center gap-1">
                <Coins className="h-3.5 w-3.5 text-amber-500" />
                当前剩余 <strong className="text-slate-800">{user.credits}</strong> 积分（生成失败自动全额退还）
              </span>
              <button type="button" onClick={onOpenPricing} className="font-bold text-brand-600 hover:underline">
                去充值 →
              </button>
            </div>
          )}
        </div>

        {/* Right: Preview canvas & history */}
        <div className="space-y-5 lg:col-span-7">
          <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-card">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900">创作画布</h3>
              {activeTask && (
                <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
                  状态：{activeTask.status === "succeeded" ? "已完成" : activeTask.status === "failed" ? "失败已退款" : "AI 绘制中..."}
                </span>
              )}
            </div>

            <div className="checker-bg relative mt-4 flex min-h-[340px] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 p-6">
              {!activeTask ? (
                <div className="text-center text-slate-400">
                  <Sparkles className="mx-auto h-10 w-10 text-brand-500/40" />
                  <p className="mt-3 text-sm font-medium text-slate-500">在左侧输入画面描述，点击生成即可出图</p>
                  <p className="mt-1 text-xs">支持生成 4 连套图、在线叠加配文、一键发微信</p>
                </div>
              ) : activeTask.status === "pending" || activeTask.status === "running" ? (
                <div className="text-center">
                  <Loader2 className="mx-auto h-10 w-10 animate-spin text-brand-500" />
                  <p className="mt-3 text-sm font-bold text-slate-700">AI 画师正在疯狂赶稿中...</p>
                </div>
              ) : activeTask.status === "failed" ? (
                <div className="text-center text-rose-500">
                  <p className="font-bold">生成失败，积分已自动原路退还</p>
                  <p className="mt-1 text-xs">{activeTask.error_message}</p>
                </div>
              ) : (
                <>
                  <img
                    src={activeImageUrl}
                    alt="AI 生成结果"
                    className="max-h-72 w-auto object-contain"
                  />
                  {overlayText.trim() && (
                    <div className="pointer-events-none absolute bottom-6 inset-x-4 text-center text-2xl font-black text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]">
                      {overlayText}
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Multi-image selector */}
            {activeTask?.result_urls && activeTask.result_urls.length > 1 && (
              <div className="mt-3 grid grid-cols-4 gap-2">
                {activeTask.result_urls.map((url, idx) => (
                  <button
                    key={url}
                    type="button"
                    onClick={() => setSelectedImgIdx(idx)}
                    className={`checker-bg overflow-hidden rounded-xl border-2 p-1.5 transition ${
                      selectedImgIdx === idx ? "border-brand-500" : "border-transparent"
                    }`}
                  >
                    <img src={url} alt={`变体 ${idx + 1}`} className="aspect-square w-full object-contain" />
                  </button>
                ))}
              </div>
            )}

            {/* Post-edit & export */}
            {activeTask?.status === "succeeded" && activeImageUrl && (
              <div className="mt-5 space-y-3 border-t border-slate-100 pt-4">
                <div className="flex items-center gap-2">
                  <Type className="h-4 w-4 text-brand-500" />
                  <input
                    type="text"
                    value={overlayText}
                    onChange={(e) => setOverlayText(e.target.value)}
                    maxLength={24}
                    placeholder="满意后可在这里叠加额外文字（可选）"
                    className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-brand-500 focus:bg-white"
                  />
                </div>
                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleExport("copy")}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white hover:bg-slate-800"
                  >
                    <Copy className="h-4 w-4" />
                    一键复制发微信
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExport("download")}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50"
                  >
                    <Download className="h-4 w-4" />
                    下载 PNG
                  </button>
                  <button
                    type="button"
                    disabled={publishing || Boolean(activeTask.published_meme_id)}
                    onClick={handlePublish}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-600 disabled:bg-emerald-100 disabled:text-emerald-700"
                  >
                    {activeTask.published_meme_id ? (
                      <>
                        <CheckCircle2 className="h-4 w-4" />
                        已投稿 (+2 积分)
                      </>
                    ) : (
                      <>
                        <Share2 className="h-4 w-4" />
                        公开投稿返 2 积分
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Recent AI tasks */}
          {tasks.length > 0 && (
            <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-card">
              <h4 className="text-sm font-bold text-slate-800">我的近期创作</h4>
              <div className="mt-3 grid grid-cols-3 gap-2.5 sm:grid-cols-6">
                {tasks.slice(0, 6).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setActiveTask(t);
                      setSelectedImgIdx(0);
                    }}
                    className={`checker-bg overflow-hidden rounded-xl border-2 p-1.5 text-left transition ${
                      activeTask?.id === t.id ? "border-brand-500" : "border-slate-100 hover:border-slate-300"
                    }`}
                  >
                    {t.result_urls[0] ? (
                      <img src={t.result_urls[0]} alt={t.prompt} className="aspect-square w-full object-contain" />
                    ) : (
                      <div className="flex aspect-square items-center justify-center text-[11px] text-slate-400">
                        {t.status}
                      </div>
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
