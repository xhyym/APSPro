import { useCallback, useEffect, useState } from "react";
import { api, getToken, setToken } from "./api/client";
import { AdminView } from "./components/AdminView";
import { AuthModal } from "./components/AuthModal";
import { BanweiQuizView } from "./components/BanweiQuizView";
import { CommandSearchModal } from "./components/CommandSearchModal";
import { HomeView } from "./components/HomeView";
import { MemeDetailModal } from "./components/MemeDetailModal";
import { MemeMakerView } from "./components/MemeMakerView";
import { Navbar, type ActiveTab } from "./components/Navbar";
import { PricingModal } from "./components/PricingModal";
import { StudioView } from "./components/StudioView";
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
} from "./types";

function getInitialTabFromPath(): ActiveTab {
  const p = window.location.pathname.replace(/\/+$/, "");
  if (p === "/admin") return "admin";
  if (p === "/maker") return "maker";
  if (p === "/studio") return "studio";
  if (p === "/banwei") return "banwei";
  return "gallery";
}

function tabToPath(tab: ActiveTab): string {
  if (tab === "gallery") return "/";
  return `/${tab}`;
}

export default function App() {
  const [activeTab, setActiveTabState] = useState<ActiveTab>(getInitialTabFromPath);

  const setActiveTab = useCallback((tab: ActiveTab) => {
    setActiveTabState(tab);
    const nextPath = tabToPath(tab);
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, "", nextPath);
    }
  }, []);

  useEffect(() => {
    const onPopState = () => setActiveTabState(getInitialTabFromPath());
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);
  const [categories, setCategories] = useState<Category[]>([]);
  const [collections, setCollections] = useState<CollectionInfo[]>([]);
  const [albums, setAlbums] = useState<AlbumInfo[]>([]);
  const [hotKeywords, setHotKeywords] = useState<HotKeyword[]>([]);
  const [stats, setStats] = useState<MemeStats | null>(null);
  const [requests, setRequests] = useState<MemeRequestItem[]>([]);

  const [selectedCategory, setSelectedCategory] = useState("all");
  const [selectedCollection, setSelectedCollection] = useState("");
  const [selectedFormat, setSelectedFormat] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [sort, setSort] = useState<"hot" | "latest">("hot");
  const [memes, setMemes] = useState<Meme[]>([]);
  const [totalMemes, setTotalMemes] = useState(0);
  const [page, setPage] = useState(1);
  const [loadingMore, setLoadingMore] = useState(false);
  const [allMemes, setAllMemes] = useState<Meme[]>([]);
  const [expandedTerms, setExpandedTerms] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  const [styles, setStyles] = useState<StylePreset[]>([]);
  const [studioPreset, setStudioPreset] = useState<{ prompt?: string; style?: string }>({});
  const [makerPreset, setMakerPreset] = useState<{ imageUrl?: string; caption?: string }>({});

  const [user, setUser] = useState<User | null>(null);
  const [selectedMeme, setSelectedMeme] = useState<Meme | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [pricingOpen, setPricingOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2800);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen((o) => !o);
      } else if (
        e.key === "/" &&
        document.activeElement?.tagName !== "INPUT" &&
        document.activeElement?.tagName !== "TEXTAREA"
      ) {
        e.preventDefault();
        setCommandOpen(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const refreshUser = useCallback(async () => {
    if (!getToken()) {
      setUser(null);
      return;
    }
    try {
      const me = await api.me();
      setUser(me);
    } catch {
      setToken(null);
      setUser(null);
    }
  }, []);

  const loadMeta = useCallback(async () => {
    try {
      const [cats, cols, albs, hots, st, reqs, allRes] = await Promise.all([
        api.getCategories(),
        api.getCollections(),
        api.getAlbums(18),
        api.getHotKeywords(12),
        api.getMemeStats(),
        api.getRequests(),
        api.getMemes({ category: "all", sort: "hot", page: 1, page_size: 40 }),
      ]);
      setCategories(cats.items);
      setCollections(cols.items);
      setAlbums(albs.items);
      setHotKeywords(hots.items);
      setStats(st);
      setRequests(reqs);
      setAllMemes(allRes.items);
    } catch {
      // ignore
    }
  }, []);

  const loadMemes = useCallback(async () => {
    setLoading(true);
    setPage(1);
    try {
      const res = await api.getMemes({
        category: selectedCategory,
        collection: selectedCollection,
        format: selectedFormat,
        q: searchQuery,
        sort,
        page: 1,
        page_size: 36,
      });
      setMemes(res.items);
      setTotalMemes(res.total);
      setExpandedTerms(res.expanded_terms || []);
      if (searchQuery.trim()) {
        api.getHotKeywords(12).then((h) => setHotKeywords(h.items)).catch(() => {});
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : "加载图库失败");
    } finally {
      setLoading(false);
    }
  }, [selectedCategory, selectedCollection, selectedFormat, searchQuery, sort, showToast]);

  const handleLoadMore = async () => {
    if (loadingMore || memes.length >= totalMemes) return;
    const nextPage = page + 1;
    setLoadingMore(true);
    try {
      const res = await api.getMemes({
        category: selectedCategory,
        collection: selectedCollection,
        format: selectedFormat,
        q: searchQuery,
        sort,
        page: nextPage,
        page_size: 36,
      });
      setMemes((prev) => [...prev, ...res.items]);
      setPage(nextPage);
      setTotalMemes(res.total);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "加载更多失败");
    } finally {
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    refreshUser();
    loadMeta();
    api.getStyles().then(setStyles).catch(() => {});
  }, [refreshUser, loadMeta]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadMemes();
    }, 140);
    return () => clearTimeout(t);
  }, [loadMemes]);

  const handleLike = async (meme: Meme) => {
    try {
      const res = await api.trackLike(meme.id);
      const patch = (list: Meme[]) => list.map((m) => (m.id === meme.id ? { ...m, likes: res.likes } : m));
      setMemes(patch);
      setAllMemes(patch);
      setSelectedMeme((cur) => (cur && cur.id === meme.id ? { ...cur, likes: res.likes } : cur));
    } catch {
      // ignore
    }
  };

  const handleDownloadTracked = (meme: Meme) => {
    api
      .trackDownload(meme.id)
      .then((res) => {
        const patch = (list: Meme[]) =>
          list.map((m) => (m.id === meme.id ? { ...m, downloads: res.downloads } : m));
        setMemes(patch);
        setAllMemes(patch);
      })
      .catch(() => {});
  };

  const handleOpenStudio = (preset?: { prompt?: string; style?: string }) => {
    if (preset) setStudioPreset(preset);
    setActiveTab("studio");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleOpenMaker = (meme?: Meme) => {
    if (meme) {
      setMakerPreset({ imageUrl: meme.image_url, caption: meme.caption || meme.title });
    }
    setActiveTab("maker");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleJumpSection = (sectionId: string) => {
    if (activeTab !== "gallery") {
      setActiveTab("gallery");
      setTimeout(() => document.getElementById(sectionId)?.scrollIntoView({ behavior: "smooth" }), 80);
    } else {
      document.getElementById(sectionId)?.scrollIntoView({ behavior: "smooth" });
    }
  };

  const handleVoteRequest = async (id: number) => {
    try {
      const updated = await api.voteRequest(id);
      setRequests((prev) => prev.map((r) => (r.id === id ? updated : r)));
      showToast("催更 +1！票数越高的套图越优先上架");
    } catch {
      // ignore
    }
  };

  const handleCreateRequest = async (title: string, description: string) => {
    const created = await api.createRequest({ title, description });
    setRequests((prev) => [created, ...prev]);
    showToast("已提交新梗催更，快叫朋友来点赞冲榜！");
  };

  const selectedCollectionScenarios = selectedMeme
    ? collections.find((c) => c.id === selectedMeme.category)?.scenarios
    : undefined;

  return (
    <div className="min-h-screen bg-paper text-ink">
      <Navbar
        activeTab={activeTab}
        onChangeTab={(tab) => {
          setActiveTab(tab);
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
        onJumpSection={handleJumpSection}
        onOpenCommandSearch={() => setCommandOpen(true)}
        user={user}
        onOpenAuth={() => setAuthOpen(true)}
        onOpenPricing={() => setPricingOpen(true)}
        onLogout={() => {
          setToken(null);
          setUser(null);
          showToast("已退出登录");
        }}
      />

      {activeTab === "gallery" && (
        <HomeView
          categories={categories}
          collections={collections}
          albums={albums}
          hotKeywords={hotKeywords}
          stats={stats}
          memes={memes}
          allMemes={allMemes}
          expandedTerms={expandedTerms}
          requests={requests}
          styles={styles}
          selectedCategory={selectedCategory}
          selectedCollection={selectedCollection}
          selectedFormat={selectedFormat}
          searchQuery={searchQuery}
          sort={sort}
          loading={loading}
          loadingMore={loadingMore}
          totalMemes={totalMemes}
          user={user}
          onSelectCategory={(cat) => {
            setSelectedCollection("");
            setSelectedCategory(cat);
          }}
          onSelectCollection={setSelectedCollection}
          onSelectFormat={setSelectedFormat}
          onSearchChange={setSearchQuery}
          onSortChange={setSort}
          onLoadMore={handleLoadMore}
          onSelectMeme={setSelectedMeme}
          onOpenStudio={handleOpenStudio}
          onOpenMaker={() => handleOpenMaker()}
          onOpenBanwei={() => {
            setActiveTab("banwei");
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
          onOpenAuth={() => setAuthOpen(true)}
          onOpenPricing={() => setPricingOpen(true)}
          onVoteRequest={handleVoteRequest}
          onCreateRequest={handleCreateRequest}
          onToast={showToast}
        />
      )}

      {activeTab === "maker" && (
        <MemeMakerView
          initialImageUrl={makerPreset.imageUrl}
          initialCaption={makerPreset.caption}
          onToast={showToast}
        />
      )}

      {activeTab === "studio" && (
        <StudioView
          styles={styles}
          user={user}
          initialPrompt={studioPreset.prompt}
          initialStyle={studioPreset.style}
          onRequireAuth={() => setAuthOpen(true)}
          onOpenPricing={() => setPricingOpen(true)}
          onRefreshUser={refreshUser}
          onPublished={() => {
            loadMemes();
            loadMeta();
          }}
          onToast={showToast}
        />
      )}

      {activeTab === "banwei" && (
        <BanweiQuizView
          user={user}
          onRequireAuth={() => setAuthOpen(true)}
          onRefreshUser={refreshUser}
          onOpenStudio={handleOpenStudio}
          onToast={showToast}
        />
      )}

      {activeTab === "admin" && (
        <AdminView
          user={user}
          onLoginSuccess={(u) => setUser(u)}
          onDataChanged={() => {
            loadMemes();
            loadMeta();
          }}
          onToast={showToast}
        />
      )}

      <CommandSearchModal
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        categories={categories}
        hotKeywords={hotKeywords}
        memes={allMemes}
        onSubmitSearch={(q, cat) => {
          setSelectedCollection("");
          setSearchQuery(q);
          if (cat) setSelectedCategory(cat);
          setActiveTab("gallery");
          setTimeout(() => document.getElementById("all-memes")?.scrollIntoView({ behavior: "smooth" }), 80);
        }}
        onSelectMeme={setSelectedMeme}
      />

      <MemeDetailModal
        meme={selectedMeme}
        scenarios={selectedCollectionScenarios}
        onClose={() => setSelectedMeme(null)}
        onLike={handleLike}
        onDownloadTracked={handleDownloadTracked}
        onOpenMaker={(m) => handleOpenMaker(m)}
        onRemix={(m) => handleOpenStudio({ prompt: m.prompt || m.title, style: m.style })}
        onToast={showToast}
      />

      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        onSuccess={(u) => setUser(u)}
        onToast={showToast}
      />

      <PricingModal
        open={pricingOpen}
        user={user}
        onClose={() => setPricingOpen(false)}
        onRefreshUser={refreshUser}
        onToast={showToast}
      />

      {toast && (
        <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full border-[1.5px] border-ink bg-brand px-5 py-2.5 text-sm font-black text-ink shadow-neo">
          {toast}
        </div>
      )}
    </div>
  );
}
