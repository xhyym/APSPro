import type { Meme } from "../types";

interface MemeCardProps {
  meme: Meme;
  onSelect: (meme: Meme) => void;
}

export function MemeCard({ meme, onSelect }: MemeCardProps) {
  const fmtBadge = (meme.format || "png").toUpperCase();

  return (
    <button
      type="button"
      onClick={() => onSelect(meme)}
      className="group block w-full overflow-hidden rounded-2xl border border-ink/10 bg-sheet text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-ink/40 hover:shadow-card-hover"
    >
      <div className="checker-bg relative aspect-square overflow-hidden p-2">
        <img
          src={meme.thumb_url}
          alt={meme.title}
          loading="lazy"
          className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-[1.05]"
        />
        <span
          className={`absolute left-2 top-2 rounded-full px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wide text-white backdrop-blur-sm ${
            fmtBadge === "GIF" ? "bg-pop/90" : "bg-ink/75"
          }`}
        >
          {meme.is_ai ? "AI" : fmtBadge}
        </span>
      </div>
      <div className="px-3 py-2">
        <div className="truncate text-[13px] font-bold text-ink" title={meme.title}>
          {meme.title}
        </div>
        {meme.collection && (
          <div className="mt-0.5 truncate text-[11px] font-medium text-ink-muted">
            {meme.collection}
          </div>
        )}
      </div>
    </button>
  );
}
