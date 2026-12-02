import { Flame, Search, Sparkles, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Category, HotKeyword, Meme } from "../types";

interface CommandSearchModalProps {
  open: boolean;
  onClose: () => void;
  categories: Category[];
  hotKeywords: HotKeyword[];
  memes: Meme[];
  onSubmitSearch: (q: string, category?: string) => void;
  onSelectMeme: (meme: Meme) => void;
}

export function CommandSearchModal({
  open,
  onClose,
  categories,
  hotKeywords,
  memes,
  onSubmitSearch,
  onSelectMeme,
}: CommandSearchModalProps) {
  const [query, setQuery] = useState("");
  const [selectedCat, setSelectedCat] = useState("all");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [open]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && open) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const filtered = memes
    .filter((m) => (selectedCat === "all" ? true : m.category === selectedCat))
    .filter((m) =>
      query.trim()
        ? m.title.includes(query.trim()) ||
          m.caption.includes(query.trim()) ||
          m.tags.some((t) => t.includes(query.trim()))
        : true
    )
    .slice(0, 8);

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-ink/45 px-4 pt-[10vh] backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl overflow-hidden rounded-3xl border-[1.5px] border-ink bg-white shadow-neo"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top search input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSubmitSearch(query, selectedCat);
            onClose();
          }}
          className="flex items-center gap-3 border-b border-ink/10 px-5 py-4"
        >
          <Search className="h-5 w-5 text-ink" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜表情包、情绪、配文，如 收到、摸鱼、猫猫..."
            className="flex-1 bg-transparent text-base font-medium text-ink outline-none placeholder:text-ink-muted/70"
          />
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-ink/15 px-2 py-1 font-mono text-[11px] text-ink-muted hover:bg-paper"
          >
            Esc
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1 text-ink-muted hover:bg-paper hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </form>

        {/* Category pills */}
        <div className="flex flex-wrap items-center gap-1.5 border-b border-ink/10 bg-paper/60 px-5 py-3">
          {categories.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setSelectedCat(c.id)}
              className={`rounded-full px-3 py-1 text-xs font-bold transition ${
                selectedCat === c.id
                  ? "border border-ink bg-brand text-ink"
                  : "border border-ink/10 bg-white text-ink-muted hover:border-ink/30"
              }`}
            >
              {c.emoji} {c.name}
            </button>
          ))}
        </div>

        {/* Live preview row */}
        <div className="max-h-[55vh] overflow-y-auto p-5">
          <div className="flex items-center justify-between text-xs font-bold text-ink-muted">
            <span className="inline-flex items-center gap-1">
              <Sparkles className="h-3.5 w-3.5 text-pop" />
              {query.trim() ? "即时匹配结果" : "热门推荐预览"}
            </span>
            <button
              type="button"
              onClick={() => {
                onSubmitSearch(query, selectedCat);
                onClose();
              }}
              className="text-pop hover:underline"
            >
              在广场查看全部 →
            </button>
          </div>

          <div className="mt-3 grid grid-cols-4 gap-2.5 sm:grid-cols-4">
            {filtered.map((meme) => (
              <button
                key={meme.id}
                type="button"
                onClick={() => {
                  onClose();
                  onSelectMeme(meme);
                }}
                className="group overflow-hidden rounded-xl border border-ink/10 bg-white text-left transition hover:-translate-y-0.5 hover:border-ink"
              >
                <div className="checker-bg aspect-square p-1.5">
                  <img
                    src={meme.thumb_url}
                    alt={meme.title}
                    className="h-full w-full object-contain transition group-hover:scale-105"
                  />
                </div>
                <div className="truncate px-2 py-1.5 text-[11px] font-semibold text-ink">{meme.title}</div>
              </button>
            ))}
          </div>

          {/* Hot search chips (dynamic from backend) */}
          <div className="mt-5">
            <div className="inline-flex items-center gap-1 text-xs font-bold text-ink-muted">
              <Flame className="h-3.5 w-3.5 text-pop" />
              实时热搜与热门套图
            </div>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {hotKeywords.map((item) => (
                <button
                  key={item.keyword}
                  type="button"
                  onClick={() => {
                    onSubmitSearch(item.keyword, "all");
                    onClose();
                  }}
                  className="inline-flex items-center gap-1 rounded-full border border-ink/15 bg-white px-3 py-1 text-xs font-semibold text-ink transition hover:border-ink hover:bg-brand-50"
                >
                  <span>{item.keyword}</span>
                  <span className="font-mono text-[10px] text-ink-muted">{item.count}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Shortcut footer */}
        <div className="flex items-center justify-between border-t border-ink/10 bg-paper px-5 py-2.5 text-[11px] text-ink-muted">
          <span>Enter 搜索 · Esc 关闭 · ⌘K 或 / 随时呼出</span>
          <span className="font-mono font-semibold text-ink">MemePop Search</span>
        </div>
      </div>
    </div>
  );
}
