import {
  ArrowRight,
  Award,
  Check,
  Copy,
  Flame,
  Plus,
  Search,
  Sparkles,
  ThumbsUp,
  TrendingUp,
  Wand2,
} from "lucide-react";
import { useState } from "react";
import type {
  AlbumInfo,
  Category,
  CollectionInfo,
  HotKeyword,
  Meme,
  MemeRequestItem,
  MemeStats,
  StylePreset,
  User,
} from "../types";
import { MemeCard } from "./MemeCard";

interface HomeViewProps {
  categories: Category[];
  collections: CollectionInfo[];
  albums: AlbumInfo[];
  hotKeywords: HotKeyword[];
  stats: MemeStats | null;
  memes: Meme[];
  allMemes: Meme[];
  expandedTerms: string[];
  requests: MemeRequestItem[];
  styles: StylePreset[];
  selectedCategory: string;
  selectedCollection: string;
  selectedFormat: string;
  searchQuery: string;
  sort: "hot" | "latest";
  loading: boolean;
  loadingMore: boolean;
  totalMemes: number;
  user: User | null;
  onSelectCategory: (cat: string) => void;
  onSelectCollection: (col: string) => void;
  onSelectFormat: (fmt: string) => void;
  onSearchChange: (q: string) => void;
  onSortChange: (sort: "hot" | "latest") => void;
  onLoadMore: () => void;
  onSelectMeme: (meme: Meme) => void;
  onOpenStudio: (preset?: { prompt?: string; style?: string }) => void;
  onOpenMaker: () => void;
  onOpenBanwei: () => void;
  onOpenAuth: () => void;
  onOpenPricing: () => void;
  onVoteRequest: (id: number) => void;
  onCreateRequest: (title: string, description: string) => Promise<void>;
  onToast: (msg: string) => void;
}

export function HomeView({
  categories,
  collections,
  albums,
  hotKeywords,
  stats,
  memes,
  allMemes,
  expandedTerms,
  requests,
  styles,
  selectedCategory,
  selectedCollection,
  selectedFormat,
  searchQuery,
  sort,
  loading,
  loadingMore,
  totalMemes,
  user,
  onSelectCategory,
  onSelectCollection,
  onSelectFormat,
  onSearchChange,
  onSortChange,
  onLoadMore,
  onSelectMeme,
  onOpenStudio,
  onOpenMaker,
  onOpenBanwei,
  onOpenAuth,
  onOpenPricing,
  onVoteRequest,
  onCreateRequest,
  onToast,
}: HomeViewProps) {
  const [heroInput, setHeroInput] = useState(searchQuery);
  const [reqTitle, setReqTitle] = useState("");
  const [reqDesc, setReqDesc] = useState("");
  const [submittingReq, setSubmittingReq] = useState(false);

  const activeCollection =
    collections.find((c) => c.id === selectedCategory) || collections[0] || null;
  const collageMemes = allMemes.slice(0, 6);
  const leaderboard = [...allMemes]
    .sort((a, b) => b.downloads + b.likes * 2 - (a.downloads + a.likes * 2))
    .slice(0, 6);
  const maxScore = Math.max(1, ...leaderboard.map((m) => m.downloads + m.likes * 2));

  const triggerHeroSearch = (q: string) => {
    setHeroInput(q);
    onSelectCollection("");
    onSearchChange(q);
    onSelectCategory("all");
    document.getElementById("all-memes")?.scrollIntoView({ behavior: "smooth" });
  };

  const triggerSelectAlbum = (albumName: string) => {
    setHeroInput("");
    onSearchChange("");
    onSelectCategory("all");
    onSelectCollection(albumName);
    document.getElementById("all-memes")?.scrollIntoView({ behavior: "smooth" });
  };

  const FAQS = [
    {
      q: "MemePop 的在线改字和电子包浆需要登录吗？",
      a: "完全免费且零登录！所有加字、拖拽排版和 0～5 级电子包浆均在你的浏览器本地 Canvas 完成，图片不会上传到服务器。",
    },
    {
      q: "手机端怎么一键保存到微信？",
      a: "点开任意表情包详情页，PC 端可直接点「复制图片」后 Ctrl+V 贴进微信；手机端可直接下载原图或长按保存到相册。",
    },
    {
      q: "AI 做表情包怎么计费？生成失败怎么办？",
      a: "单张 AI 生成仅需 2 积分，4 连套图特惠 6 积分。若遇到网络或模型异常失败，系统会自动将积分全额退回你的账户。",
    },
    {
      q: "新用户如何免费领积分体验？",
      a: "手机短信验证码一键登录即送 10 积分，完成「班味浓度测试」再送 3 积分，输入兑换码 WELCOME20 还可再领 20 积分。",
    },
  ];

  const handleCopyQuote = (quote: string) => {
    navigator.clipboard.writeText(quote).then(() => onToast(`已复制语录：「${quote}」`));
  };

  const handleAddRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reqTitle.trim()) return;
    setSubmittingReq(true);
    try {
      await onCreateRequest(reqTitle.trim(), reqDesc.trim());
      setReqTitle("");
      setReqDesc("");
    } finally {
      setSubmittingReq(false);
    }
  };

  return (
    <div>
      {/* HERO SECTION */}
      <section className="grid-paper relative overflow-hidden border-b border-ink/10 pb-12 pt-8 sm:pb-16 sm:pt-12">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 sm:px-6 md:grid-cols-[1.12fr_0.88fr]">
          <div>
            <h1 className="text-[clamp(2.3rem,5vw,4rem)] font-black leading-[1.08] tracking-[-0.04em] text-ink">
              斗图不撞款，
              <br />
              <span className="hl-mint">找图改字 AI 一站搞定</span>
            </h1>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-ink-muted sm:text-lg">
              同义词秒搜表情包 + 零登录电子包浆改字工坊 + AI 生成专属套图 + 趣味班味浓度测试。
            </p>

            {/* Quick feature micro-links */}
            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-bold text-ink/85">
              <button type="button" onClick={onOpenMaker} className="inline-flex items-center gap-1 hover:text-pop">
                <Wand2 className="h-3.5 w-3.5 text-brand-700" />
                <span>免费在线改字 & 电子包浆 →</span>
              </button>
              <button type="button" onClick={() => onOpenStudio()} className="inline-flex items-center gap-1 hover:text-pop">
                <Sparkles className="h-3.5 w-3.5 text-pop" />
                <span>一句话 AI 做同款表情包 →</span>
              </button>
              <button type="button" onClick={onOpenBanwei} className="inline-flex items-center gap-1 hover:text-pop">
                <Award className="h-3.5 w-3.5 text-pop" />
                <span>测班味浓度领 3 积分 →</span>
              </button>
            </div>

            {/* Oversized pill search form */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                triggerHeroSearch(heroInput);
              }}
              className="mt-6 flex max-w-2xl items-center rounded-full border-[1.5px] border-ink bg-white p-1.5 shadow-neo"
            >
              <Search className="ml-3.5 h-5 w-5 shrink-0 text-ink-muted" />
              <input
                type="search"
                value={heroInput}
                onChange={(e) => setHeroInput(e.target.value)}
                placeholder="搜情绪或同义词：摸鱼、无语、猫猫、收到、发疯..."
                className="w-full bg-transparent px-3 py-2 text-sm font-medium text-ink outline-none sm:text-base"
              />
              <button
                type="submit"
                className="shrink-0 rounded-full border-[1.5px] border-ink bg-brand px-6 py-2.5 text-sm font-black text-ink transition hover:bg-brand-400"
              >
                搜索
              </button>
            </form>

            {/* Dynamic hot search tags from backend */}
            <div className="mt-5 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 text-xs font-bold text-ink-muted">
                <Flame className="h-3.5 w-3.5 text-pop" />
                实时热搜
              </span>
              {hotKeywords.map((item) => (
                <button
                  key={item.keyword}
                  type="button"
                  onClick={() => triggerHeroSearch(item.keyword)}
                  className="inline-flex items-center gap-1 rounded-full border border-ink/12 bg-white px-3 py-1 text-xs font-semibold text-ink/85 transition hover:border-ink hover:bg-brand-50"
                >
                  <span>{item.keyword}</span>
                  <span className="font-mono text-[10px] text-ink-muted">{item.count}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Hero Right: Collage or Feature Cards when gallery empty */}
          <div className="relative">
            <div className="dot-pattern relative rounded-[32px] border-[1.5px] border-ink bg-brand p-5 shadow-neo sm:p-6">
              <div className="absolute -left-3 -top-4 z-10 -rotate-3 rounded-2xl border-[1.5px] border-ink bg-white px-4 py-1.5 text-sm font-black text-ink shadow-neo-sm">
                斗图？来！✨
              </div>

              {collageMemes.length > 0 ? (
                <div className="grid grid-cols-3 gap-3 pt-2">
                  {collageMemes.map((meme, idx) => {
                    const tilts = ["-rotate-2", "rotate-2", "-rotate-1", "rotate-1", "-rotate-2", "rotate-2"];
                    return (
                      <button
                        key={meme.id}
                        type="button"
                        onClick={() => onSelectMeme(meme)}
                        className={`group overflow-hidden rounded-2xl border-[1.5px] border-ink bg-white p-1.5 shadow-neo-sm transition hover:z-10 hover:rotate-0 hover:scale-105 ${tilts[idx % tilts.length]}`}
                      >
                        <div className="checker-bg aspect-square rounded-xl p-1">
                          <img src={meme.thumb_url} alt={meme.title} className="h-full w-full object-contain" />
                        </div>
                        <div className="mt-1 truncate text-center text-[11px] font-bold text-ink">{meme.title}</div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="grid gap-3 pt-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={onOpenMaker}
                    className="rounded-2xl border-[1.5px] border-ink bg-white p-4 text-left shadow-neo-sm transition hover:-translate-y-0.5"
                  >
                    <Wand2 className="h-6 w-6 text-pop" />
                    <div className="mt-2 text-sm font-black text-ink">二创改字 & 电子包浆</div>
                    <div className="mt-1 text-xs text-ink-muted">传图/粘贴直接加字、0-5 级做旧糊图</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenStudio()}
                    className="rounded-2xl border-[1.5px] border-ink bg-white p-4 text-left shadow-neo-sm transition hover:-translate-y-0.5"
                  >
                    <Sparkles className="h-6 w-6 text-brand-600" />
                    <div className="mt-2 text-sm font-black text-ink">AI 表情包工坊</div>
                    <div className="mt-1 text-xs text-ink-muted">输入一句话生成单张或 4 连原创套图</div>
                  </button>
                  <button
                    type="button"
                    onClick={onOpenBanwei}
                    className="rounded-2xl border-[1.5px] border-ink bg-white p-4 text-left shadow-neo-sm transition hover:-translate-y-0.5 sm:col-span-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-black text-ink">🔥 班味浓度测试 · 测完送 3 积分</span>
                      <span className="rounded-full bg-pop px-2 py-0.5 text-[10px] font-bold text-white">HOT</span>
                    </div>
                    <div className="mt-1 text-xs text-ink-muted">10 道灵魂拷问，测出你是哪一档打工人</div>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      <main className="mx-auto max-w-7xl space-y-14 px-4 py-12 sm:px-6">
        {/* SECTION 1: 专题档案室 + 一键复制配套语录 */}
        {collections.length > 0 && (
          <section className="rounded-[28px] border-[1.5px] border-ink bg-white p-5 shadow-neo sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-black text-ink">专题档案室 & 配套发病语录</h2>
                <p className="mt-0.5 text-xs text-ink-muted">切换主题筛选套图，点击下方语录直接复制到剪贴板</p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {collections.map((col) => (
                  <button
                    key={col.id}
                    type="button"
                    onClick={() => {
                      onSelectCategory(col.id);
                      document.getElementById("all-memes")?.scrollIntoView({ behavior: "smooth" });
                    }}
                    className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${
                      selectedCategory === col.id
                        ? "border-[1.5px] border-ink bg-brand text-ink shadow-neo-sm"
                        : "border border-ink/12 bg-paper text-ink-muted hover:border-ink/40 hover:text-ink"
                    }`}
                  >
                    {col.emoji} {col.name} ({col.count})
                  </button>
                ))}
              </div>
            </div>

            {activeCollection && (
              <div className="mt-4 rounded-2xl border border-ink/10 bg-brand-50/70 p-4">
                <div className="text-xs font-bold text-ink">
                  {activeCollection.emoji} {activeCollection.name} — {activeCollection.tagline}
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {activeCollection.quotes.map((quote) => (
                    <button
                      key={quote}
                      type="button"
                      onClick={() => handleCopyQuote(quote)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-ink/15 bg-white px-3 py-1.5 text-xs font-semibold text-ink transition hover:border-ink hover:bg-brand"
                    >
                      <Copy className="h-3 w-3 text-pop" />
                      <span>{quote}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {/* SECTION 1.5: 热门套图专辑 (Real DB Albums) */}
        {albums.length > 0 && (
          <section>
            <div className="flex items-end justify-between">
              <div>
                <h2 className="text-xl font-black tracking-tight text-ink">热门套图专辑</h2>
                <p className="mt-0.5 text-xs text-ink-muted">按真实套图合集逛图，点进去整套打包保存</p>
              </div>
              {selectedCollection && (
                <button
                  type="button"
                  onClick={() => onSelectCollection("")}
                  className="rounded-full border border-ink/15 bg-white px-3 py-1 text-xs font-bold text-pop hover:border-ink"
                >
                  退出专辑「{selectedCollection}」×
                </button>
              )}
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {albums.slice(0, 12).map((alb) => (
                <button
                  key={alb.name}
                  type="button"
                  onClick={() => triggerSelectAlbum(alb.name)}
                  className={`group flex items-center gap-2.5 overflow-hidden rounded-2xl border bg-white p-2 text-left transition hover:-translate-y-0.5 hover:border-ink ${
                    selectedCollection === alb.name
                      ? "border-[1.5px] border-ink bg-brand-50 shadow-neo-sm"
                      : "border-ink/12"
                  }`}
                >
                  <div className="checker-bg h-12 w-12 shrink-0 overflow-hidden rounded-xl p-0.5">
                    <img
                      src={alb.cover_url}
                      alt={alb.name}
                      loading="lazy"
                      className="h-full w-full object-contain transition group-hover:scale-105"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-black text-ink">{alb.name}</div>
                    <div className="mt-0.5 font-mono text-[11px] font-semibold text-ink-muted">
                      {alb.count} 张
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* SECTION 2: 大家都在用 (Multi-Facet Filter + Synonym Notice + Grid) */}
        <section id="all-memes" className="scroll-mt-20">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-2xl font-black tracking-tight text-ink">
                {selectedCollection
                  ? `专辑：${selectedCollection}`
                  : searchQuery
                  ? `“${searchQuery}”的搜索结果`
                  : "图库广场"}
              </h2>
              {expandedTerms.length > 0 ? (
                <p className="mt-1 text-xs font-semibold text-pop">
                  已自动启用同义词扩展匹配：{expandedTerms.join("、")}
                </p>
              ) : (
                <p className="mt-1 text-sm text-ink-muted">
                  共找到 <strong className="text-ink">{totalMemes}</strong> 张表情包 · 点击卡片即可复制发微信或加字包浆
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(searchQuery || selectedCollection) && (
                <button
                  type="button"
                  onClick={() => {
                    setHeroInput("");
                    onSearchChange("");
                    onSelectCollection("");
                  }}
                  className="rounded-full border border-ink/15 bg-white px-3 py-1.5 text-xs font-bold text-ink-muted hover:text-ink"
                >
                  清除筛选
                </button>
              )}

              {/* Format filter */}
              <div className="flex flex-wrap items-center gap-1 rounded-full border border-ink/12 bg-white p-1 text-xs font-bold">
                {[
                  { id: "all", label: `全部 (${stats?.total ?? totalMemes})` },
                  { id: "gif", label: `GIF (${stats?.by_format?.gif ?? 0})` },
                  { id: "jpg", label: `JPG (${stats?.by_format?.jpg ?? 0})` },
                  { id: "png", label: `PNG (${stats?.by_format?.png ?? 0})` },
                  { id: "webp", label: `WebP (${stats?.by_format?.webp ?? 0})` },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => onSelectFormat(f.id)}
                    className={`rounded-full px-2.5 py-1 transition ${
                      selectedFormat === f.id ? "bg-pop text-white" : "text-ink-muted hover:text-ink"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {/* Sort */}
              <div className="flex items-center gap-1 rounded-full border border-ink/12 bg-white p-1 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => onSortChange("hot")}
                  className={`rounded-full px-3 py-1 transition ${
                    sort === "hot" ? "bg-ink text-white" : "text-ink-muted"
                  }`}
                >
                  最热
                </button>
                <button
                  type="button"
                  onClick={() => onSortChange("latest")}
                  className={`rounded-full px-3 py-1 transition ${
                    sort === "latest" ? "bg-ink text-white" : "text-ink-muted"
                  }`}
                >
                  最新
                </button>
              </div>
            </div>
          </div>

          {/* Category filter pills with counts */}
          <div className="mt-4 flex flex-wrap gap-2">
            {categories.map((cat) => {
              const cnt = cat.id === "all" ? stats?.total : stats?.by_category?.[cat.id] ?? 0;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => onSelectCategory(cat.id)}
                  className={`rounded-full px-4 py-1.5 text-xs font-bold transition ${
                    selectedCategory === cat.id
                      ? "border-[1.5px] border-ink bg-brand text-ink shadow-neo-sm"
                      : "border border-ink/12 bg-white text-ink-muted hover:border-ink/40 hover:text-ink"
                  }`}
                >
                  {cat.emoji} {cat.name}
                  {typeof cnt === "number" && <span className="ml-1 opacity-70">({cnt})</span>}
                </button>
              );
            })}
          </div>

          {loading ? (
            <div className="mt-6 grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
              {Array.from({ length: 12 }).map((_, i) => (
                <div key={i} className="aspect-[5/6] animate-pulse rounded-2xl bg-ink/5" />
              ))}
            </div>
          ) : memes.length === 0 ? (
            <div className="mt-8 rounded-3xl border-[1.5px] border-dashed border-ink/20 bg-white py-14 text-center">
              <p className="text-base font-black text-ink">
                {searchQuery ? `暂未搜到“${searchQuery}”相关的表情包` : "当前图库已清空，等待导入你的新素材"}
              </p>
              <p className="mt-1 text-sm text-ink-muted">
                你可以先用「二创改字工坊」上传本地图做包浆，或直接让 AI 现画一张！
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2.5">
                <button
                  type="button"
                  onClick={onOpenMaker}
                  className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-ink bg-brand px-5 py-2 text-sm font-black text-ink shadow-neo-sm"
                >
                  <Wand2 className="h-4 w-4" />
                  打开二创改字工坊
                </button>
                <button
                  type="button"
                  onClick={() => onOpenStudio({ prompt: searchQuery })}
                  className="inline-flex items-center gap-1.5 rounded-full bg-ink px-5 py-2 text-sm font-black text-white"
                >
                  <Sparkles className="h-4 w-4 text-brand" />
                  去 AI 生成一张
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-6 grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
              {memes.map((meme) => (
                <MemeCard key={meme.id} meme={meme} onSelect={onSelectMeme} />
              ))}
            </div>
          )}

          {!loading && memes.length > 0 && memes.length < totalMemes && (
            <div className="mt-8 text-center">
              <button
                type="button"
                disabled={loadingMore}
                onClick={onLoadMore}
                className="inline-flex items-center gap-2 rounded-full border-[1.5px] border-ink bg-white px-7 py-2.5 text-sm font-black text-ink shadow-neo-sm transition hover:-translate-y-0.5 hover:bg-brand disabled:opacity-50"
              >
                {loadingMore
                  ? "加载中..."
                  : `加载更多表情包（已展示 ${memes.length} / 共 ${totalMemes} 张）`}
              </button>
            </div>
          )}
        </section>

        {/* SECTION 3: 3-Pillar Interactive Feature Strip (二创 + AI + 班味测试) */}
        <section className="grid gap-5 lg:grid-cols-3">
          <div className="flex flex-col justify-between rounded-[28px] border-[1.5px] border-ink bg-brand-50 p-6 shadow-neo">
            <div>
              <span className="rounded-full border border-ink bg-brand px-2.5 py-0.5 text-[11px] font-black text-ink">
                零登录 · 纯本地
              </span>
              <h3 className="mt-3 text-xl font-black text-ink">在线改字 & 电子包浆</h3>
              <p className="mt-2 text-xs leading-relaxed text-ink-muted">
                支持拖拽文字、Ctrl+V 粘贴图片、0～5 级电子包浆做旧特效，无水印一键发微信。
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenMaker}
              className="mt-5 inline-flex items-center gap-1.5 text-sm font-black text-ink hover:text-pop"
            >
              立即打开工坊 <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          <div className="flex flex-col justify-between rounded-[28px] border-[1.5px] border-ink bg-pop-50 p-6 shadow-neo">
            <div>
              <span className="rounded-full bg-pop px-2.5 py-0.5 text-[11px] font-black text-white">
                {styles.length || 5} 套原创画风
              </span>
              <h3 className="mt-3 text-xl font-black text-ink">AI 表情包工坊</h3>
              <p className="mt-2 text-xs leading-relaxed text-ink-muted">
                输入一句话生成单张或 4 连套图，生成失败自动退款，公开投稿还返 2 积分。
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenStudio()}
              className="mt-5 inline-flex items-center gap-1.5 text-sm font-black text-pop hover:underline"
            >
              马上画一张 <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          <div className="flex flex-col justify-between rounded-[28px] border-[1.5px] border-ink bg-white p-6 shadow-neo">
            <div>
              <span className="rounded-full bg-ink px-2.5 py-0.5 text-[11px] font-black text-brand">
                测完送 +3 积分
              </span>
              <h3 className="mt-3 text-xl font-black text-ink">班味浓度测试</h3>
              <p className="mt-2 text-xs leading-relaxed text-ink-muted">
                10 道打工人灵魂拷问，5 维度生成你的含班量报告，还能一键生成专属发疯表情。
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenBanwei}
              className="mt-5 inline-flex items-center gap-1.5 text-sm font-black text-ink hover:text-pop"
            >
              开始测试 <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </section>

        {/* SECTION 4: 热梗催更榜 + 本周热梗榜 */}
        <section id="trending" className="grid gap-6 lg:grid-cols-12">
          {/* Request / Wishlist Board */}
          <div className="rounded-[28px] border-[1.5px] border-ink bg-white p-6 shadow-neo lg:col-span-7">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-black text-ink">热梗风向标 · 新梗催更榜</h2>
                <p className="mt-0.5 text-xs text-ink-muted">想看什么套图？投票催更或直接提交，票数高优先上架！</p>
              </div>
              <TrendingUp className="h-5 w-5 text-pop" />
            </div>

            <div className="mt-4 divide-y divide-ink/10">
              {requests.slice(0, 6).map((req) => (
                <div key={req.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-bold text-ink">{req.title}</span>
                      <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[10px] font-bold text-brand-700">
                        {req.status === "collecting" ? "收集中" : "待评估"}
                      </span>
                    </div>
                    {req.description && <p className="mt-0.5 truncate text-xs text-ink-muted">{req.description}</p>}
                  </div>
                  <button
                    type="button"
                    onClick={() => onVoteRequest(req.id)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-full border border-ink/15 bg-paper px-3 py-1.5 text-xs font-black text-ink transition hover:border-ink hover:bg-brand"
                  >
                    <ThumbsUp className="h-3 w-3" />
                    <span>{req.votes}</span>
                  </button>
                </div>
              ))}
            </div>

            <form onSubmit={handleAddRequest} className="mt-4 flex flex-wrap gap-2 border-t border-ink/10 pt-4">
              <input
                type="text"
                value={reqTitle}
                onChange={(e) => setReqTitle(e.target.value)}
                placeholder="输入你想催更的新梗/套图名..."
                className="flex-1 rounded-xl border border-ink/15 bg-paper/60 px-3 py-2 text-xs font-semibold outline-none focus:border-ink focus:bg-white"
              />
              <input
                type="text"
                value={reqDesc}
                onChange={(e) => setReqDesc(e.target.value)}
                placeholder="补充描述（可选）"
                className="w-40 rounded-xl border border-ink/15 bg-paper/60 px-3 py-2 text-xs outline-none focus:border-ink focus:bg-white sm:w-48"
              />
              <button
                type="submit"
                disabled={submittingReq || !reqTitle.trim()}
                className="inline-flex items-center gap-1 rounded-xl bg-ink px-4 py-2 text-xs font-black text-white hover:bg-pop disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" />
                提交催更
              </button>
            </form>
          </div>

          {/* Right: Top Downloaded Leaderboard */}
          <div className="rounded-[28px] border-[1.5px] border-ink bg-white p-6 shadow-neo lg:col-span-5">
            <h2 className="text-xl font-black text-ink">本周热榜 TOP 6</h2>
            <p className="mt-0.5 text-xs text-ink-muted">按全站复制与点赞热度实时排行</p>

            {leaderboard.length === 0 ? (
              <div className="mt-8 rounded-2xl bg-paper py-12 text-center text-xs text-ink-muted">
                导入新素材后将自动生成实时热度榜单
              </div>
            ) : (
              <div className="mt-4 divide-y divide-ink/8">
                {leaderboard.map((meme, idx) => {
                  const score = meme.downloads + meme.likes * 2;
                  const pct = Math.max(20, Math.round((score / maxScore) * 100));
                  return (
                    <button
                      key={meme.id}
                      type="button"
                      onClick={() => onSelectMeme(meme)}
                      className="flex w-full items-center gap-3 py-2.5 text-left hover:bg-paper/60"
                    >
                      <span className={`w-5 text-center font-mono text-sm font-black ${idx < 3 ? "text-pop" : "text-ink-muted"}`}>
                        {idx + 1}
                      </span>
                      <img
                        src={meme.thumb_url}
                        alt={meme.title}
                        className="h-9 w-9 shrink-0 rounded-lg border border-ink/10 bg-paper object-contain p-0.5"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-bold text-ink">{meme.title}</div>
                        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-paper">
                          <div className="h-full bg-gradient-to-r from-brand to-pop" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                      <span className="font-mono text-xs font-bold text-brand-700">{meme.downloads}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* SECTION 5: Bottom Conversion Banner */}
        <section className="dot-pattern relative overflow-hidden rounded-[32px] border-[1.5px] border-ink bg-brand p-8 shadow-neo sm:p-12">
          <div className="max-w-xl">
            <h2 className="text-3xl font-black tracking-tight text-ink sm:text-4xl">
              手机验证码一键登录，立领 10 体验积分
            </h2>
            <p className="mt-3 text-sm font-medium text-ink/80 sm:text-base">
              马上体验 AI 做表情包与 4 连套图，完成班味测试再领 3 积分，公开投稿持续赚积分。
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={user ? () => onOpenStudio() : onOpenAuth}
                className="rounded-full bg-ink px-6 py-3 text-sm font-extrabold text-white transition hover:bg-pop"
              >
                {user ? "进入 AI 工坊 →" : "免费注册领积分 →"}
              </button>
              <button
                type="button"
                onClick={onOpenPricing}
                className="rounded-full border-[1.5px] border-ink bg-white px-6 py-3 text-sm font-extrabold text-ink transition hover:bg-paper"
              >
                查看积分套餐
              </button>
            </div>
          </div>
        </section>

        {/* SECTION 6: FAQ */}
        <section className="border-t border-ink/10 pt-10">
          <div className="text-xs font-bold uppercase tracking-widest text-ink-muted">FAQ</div>
          <h2 className="mt-1 text-2xl font-black text-ink">常见问题</h2>
          <div className="mt-5 grid gap-x-10 gap-y-2 md:grid-cols-2">
            {FAQS.map((item) => (
              <details key={item.q} className="group border-b border-ink/10 py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-bold text-ink">
                  <span>{item.q}</span>
                  <span className="font-mono text-lg text-ink-muted transition group-open:rotate-45">+</span>
                </summary>
                <p className="mt-2 text-sm leading-relaxed text-ink-muted">{item.a}</p>
              </details>
            ))}
          </div>
        </section>
      </main>

      {/* FOOTER */}
      <footer className="mt-14 border-t border-ink/10 bg-sheet">
        <div className="mx-auto max-w-7xl px-4 pt-10 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-ink bg-brand text-sm font-black text-ink">
                M
              </div>
              <span className="text-base font-black text-ink">MemePop 波普表情</span>
            </div>
            <div className="flex flex-wrap gap-4 text-xs font-semibold text-ink-muted">
              <button type="button" onClick={onOpenMaker} className="hover:text-ink">二创改字</button>
              <button type="button" onClick={() => onOpenStudio()} className="hover:text-ink">AI 作图</button>
              <button type="button" onClick={onOpenBanwei} className="hover:text-ink">班味测试</button>
              <button type="button" onClick={onOpenPricing} className="hover:text-ink">积分套餐</button>
            </div>
          </div>
          <div className="select-none overflow-hidden py-6 text-center text-[clamp(3rem,12vw,8.5rem)] font-black leading-none tracking-[-0.06em] text-ink/[0.04]">
            MEMEPOP
          </div>
          <div className="border-t border-ink/10 py-5 text-center text-xs text-ink-muted sm:flex sm:items-center sm:justify-between">
            <span>© 2026 MemePop 波普表情 · All rights reserved.</span>
            <span className="inline-flex items-center gap-1">
              <Check className="h-3.5 w-3.5 text-brand-600" />
              零水印改字 · AI 图像创作算力服务
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
