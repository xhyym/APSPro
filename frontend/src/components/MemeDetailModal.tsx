import { Copy, Download, Heart, Link2, MessageSquareQuote, Sparkles, Wand2, X } from "lucide-react";
import { useState } from "react";
import type { Meme } from "../types";
import { copyImageBlob, downloadBlob } from "../utils/memeCanvas";

interface MemeDetailModalProps {
  meme: Meme | null;
  scenarios?: string[];
  onClose: () => void;
  onLike: (meme: Meme) => void;
  onDownloadTracked: (meme: Meme) => void;
  onOpenMaker: (meme: Meme) => void;
  onRemix: (meme: Meme) => void;
  onToast: (msg: string) => void;
}

export function MemeDetailModal({
  meme,
  scenarios,
  onClose,
  onLike,
  onDownloadTracked,
  onOpenMaker,
  onRemix,
  onToast,
}: MemeDetailModalProps) {
  const [busy, setBusy] = useState(false);

  if (!meme) return null;

  const fetchBlob = async () => {
    const resp = await fetch(meme.image_url);
    return resp.blob();
  };

  const handleCopyImage = async () => {
    setBusy(true);
    try {
      const blob = await fetchBlob();
      await copyImageBlob(blob);
      onDownloadTracked(meme);
      // 剪贴板不支持 GIF 写入，复制的是第一帧；动图要保留动画只能下载
      onToast(blob.type === "image/gif" ? "已复制动图第一帧，需要完整动图请点下载" : "已复制图片，直接 Ctrl+V 粘贴到微信即可！");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "复制失败，请点击下载原图");
    } finally {
      setBusy(false);
    }
  };

  const handleDownload = async () => {
    setBusy(true);
    try {
      const blob = await fetchBlob();
      downloadBlob(blob, `${meme.title || "memepop"}.${meme.format || "png"}`);
      onDownloadTracked(meme);
      onToast("已开始下载无水印原图");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "下载失败");
    } finally {
      setBusy(false);
    }
  };

  const handleCopyLink = () => {
    const shareUrl = `${window.location.origin}/?meme=${meme.id}`;
    navigator.clipboard.writeText(shareUrl).then(() => onToast("已复制表情包分享链接"));
  };

  const handleCopyQuote = () => {
    const quote = meme.caption || meme.title;
    navigator.clipboard.writeText(quote).then(() => onToast(`已复制配文语录：「${quote}」`));
  };

  const displayScenarios =
    scenarios && scenarios.length > 0
      ? scenarios
      : ["微信群聊救场 / 秒回老板", "朋友圈或小红书评论区斗图", "点「在线改字」加上你的专属文案或电子包浆"];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="relative grid w-full max-w-3xl overflow-hidden rounded-3xl border-[1.5px] border-ink bg-white shadow-neo md:grid-cols-2"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 z-10 rounded-full border border-ink/15 bg-white/90 p-2 text-ink-muted hover:text-ink"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Preview */}
        <div className="checker-bg flex min-h-[280px] flex-col items-center justify-center p-6">
          <img src={meme.image_url} alt={meme.title} className="max-h-72 w-auto object-contain" />
          <div className="mt-4 flex items-center gap-2 text-[11px] font-mono font-bold text-ink-muted">
            <span className="rounded-full bg-white/90 px-2.5 py-0.5 border border-ink/10">#{meme.id}</span>
            <span className="rounded-full bg-white/90 px-2.5 py-0.5 border border-ink/10 uppercase">{meme.format}</span>
            <span className="rounded-full bg-white/90 px-2.5 py-0.5 border border-ink/10">{meme.width}×{meme.height}</span>
          </div>
        </div>

        {/* Details & 5-Action Bar */}
        <div className="flex flex-col justify-between p-6">
          <div>
            <div className="flex items-center gap-2 text-xs">
              <span className="rounded-full bg-pop-50 px-2.5 py-0.5 font-bold text-pop">{meme.category}</span>
              <span className="text-ink-muted">下载 {meme.downloads} · 点赞 {meme.likes}</span>
            </div>
            <h3 className="mt-2 text-xl font-black text-ink">{meme.title}</h3>

            <div className="mt-2 flex flex-wrap gap-1.5">
              {meme.tags.map((tag) => (
                <span key={tag} className="rounded-lg bg-paper px-2 py-0.5 text-xs font-semibold text-ink-muted">
                  #{tag}
                </span>
              ))}
            </div>

            {/* Use-case scenarios */}
            <div className="mt-4 rounded-2xl border border-ink/10 bg-paper/70 p-3.5">
              <div className="text-xs font-black text-ink">✨ 适合这些场景</div>
              <ul className="mt-2 space-y-1 text-xs text-ink-muted">
                {displayScenarios.map((s) => (
                  <li key={s}>• {s}</li>
                ))}
              </ul>
            </div>
          </div>

          {/* 5-Action Bar + AI Remix */}
          <div className="mt-5 space-y-2.5">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenMaker(meme);
              }}
              className="flex w-full items-center justify-center gap-2 rounded-2xl border-[1.5px] border-ink bg-brand py-2.5 text-sm font-black text-ink shadow-neo-sm transition hover:bg-brand-400"
            >
              <Wand2 className="h-4 w-4" />
              在线改字 / 加电子包浆
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={handleCopyImage}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-ink py-2 text-xs font-bold text-white hover:bg-pop disabled:opacity-50"
              >
                <Copy className="h-3.5 w-3.5" />
                复制图片
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleDownload}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-ink/15 bg-white py-2 text-xs font-bold text-ink hover:bg-paper disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" />
                下载原图
              </button>
              <button
                type="button"
                onClick={handleCopyLink}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-ink/15 bg-white py-2 text-xs font-bold text-ink hover:bg-paper"
              >
                <Link2 className="h-3.5 w-3.5" />
                复制链接
              </button>
              <button
                type="button"
                onClick={handleCopyQuote}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-ink/15 bg-white py-2 text-xs font-bold text-ink hover:bg-paper"
              >
                <MessageSquareQuote className="h-3.5 w-3.5" />
                复制语录
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => onLike(meme)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-paper py-2 text-xs font-bold text-ink-muted hover:text-rose-500"
              >
                <Heart className="h-3.5 w-3.5" />
                点赞 ({meme.likes})
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onRemix(meme);
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-pop-50 py-2 text-xs font-bold text-pop hover:bg-pop hover:text-white"
              >
                <Sparkles className="h-3.5 w-3.5" />
                AI 做同款
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
