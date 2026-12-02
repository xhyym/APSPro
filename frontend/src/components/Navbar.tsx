import { Coins, LogOut, Search, ShieldCheck, Sparkles, X } from "lucide-react";
import { useState } from "react";
import type { User } from "../types";

export type ActiveTab = "gallery" | "maker" | "studio" | "banwei" | "admin";

interface NavbarProps {
  activeTab: ActiveTab;
  onChangeTab: (tab: ActiveTab) => void;
  onJumpSection: (sectionId: string) => void;
  onOpenCommandSearch: () => void;
  user: User | null;
  onOpenAuth: () => void;
  onOpenPricing: () => void;
  onLogout: () => void;
}

export function Navbar({
  activeTab,
  onChangeTab,
  onJumpSection,
  onOpenCommandSearch,
  user,
  onOpenAuth,
  onOpenPricing,
  onLogout,
}: NavbarProps) {
  const [bannerVisible, setBannerVisible] = useState(true);

  return (
    <>
      {bannerVisible && (
        <div className="relative bg-ink px-4 py-2 text-center text-xs text-white/90">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-2 pr-6">
            <span className="rounded-full bg-brand px-2 py-0.5 text-[11px] font-black text-ink">
              开站福利
            </span>
            <span>手机短信一键登录即送 10 体验积分 · 测班味再领 3 积分 · 兑换码 WELCOME20 领 20 积分</span>
            <button
              type="button"
              onClick={user ? onOpenPricing : onOpenAuth}
              className="font-bold text-brand hover:underline"
            >
              立即领取 →
            </button>
          </div>
          <button
            type="button"
            onClick={() => setBannerVisible(false)}
            className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-white/60 hover:text-white"
            aria-label="关闭公告"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <header className="sticky top-0 z-30 h-16 border-b border-ink/10 bg-paper/85 backdrop-blur-md">
        <div className="mx-auto flex h-full max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => {
                onChangeTab("gallery");
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              className="flex items-center gap-2.5 text-left"
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-xl border-[1.5px] border-ink bg-brand text-base font-black text-ink shadow-neo-sm">
                M
              </div>
              <span className="text-lg font-black tracking-tight text-ink">MemePop</span>
            </button>

            <nav className="hidden items-center gap-5 text-sm font-semibold text-ink/80 md:flex">
              <button
                type="button"
                onClick={() => onJumpSection("all-memes")}
                className={`transition hover:text-ink ${activeTab === "gallery" ? "text-ink font-black" : ""}`}
              >
                图库广场
              </button>
              <button
                type="button"
                onClick={() => onChangeTab("maker")}
                className={`inline-flex items-center gap-1 transition hover:text-ink ${
                  activeTab === "maker" ? "text-pop font-black" : ""
                }`}
              >
                <span>二创改字</span>
                <span className="rounded-full bg-brand px-1.5 py-0.5 text-[10px] font-black leading-none text-ink">
                  包浆
                </span>
              </button>
              <button
                type="button"
                onClick={() => onChangeTab("studio")}
                className={`inline-flex items-center gap-1 transition hover:text-ink ${
                  activeTab === "studio" ? "text-pop font-black" : ""
                }`}
              >
                <span>AI 作图</span>
                <span className="rounded-full bg-pop px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
                  新
                </span>
              </button>
              <button
                type="button"
                onClick={() => onChangeTab("banwei")}
                className={`inline-flex items-center gap-1 transition hover:text-ink ${
                  activeTab === "banwei" ? "text-pop font-black" : ""
                }`}
              >
                <span>班味测试</span>
                <span className="rounded-full bg-pop px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
                  HOT
                </span>
              </button>
              <button
                type="button"
                onClick={onOpenPricing}
                className="transition hover:text-ink"
              >
                积分套餐
              </button>
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onOpenCommandSearch}
              className="inline-flex h-9 items-center gap-2 rounded-full border border-ink/15 bg-white px-3 text-xs font-medium text-ink-muted transition hover:border-ink/40 hover:text-ink"
              title="搜索表情包 (⌘K)"
            >
              <Search className="h-4 w-4 text-ink" />
              <span className="hidden lg:inline">搜索</span>
              <kbd className="hidden rounded border border-ink/15 bg-paper px-1.5 py-0.5 font-mono text-[10px] text-ink-muted lg:inline">
                ⌘K
              </kbd>
            </button>

            <button
              type="button"
              onClick={() => onChangeTab(activeTab === "maker" ? "gallery" : "maker")}
              className="inline-flex items-center gap-1 rounded-full border border-ink/15 bg-white px-3 py-1.5 text-xs font-bold text-ink md:hidden"
            >
              <Sparkles className="h-3.5 w-3.5 text-pop" />
              {activeTab === "maker" ? "广场" : "改字"}
            </button>

            {user ? (
              <div className="flex items-center gap-2">
                {user.is_admin && (
                  <button
                    type="button"
                    onClick={() => onChangeTab(activeTab === "admin" ? "gallery" : "admin")}
                    className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-black transition ${
                      activeTab === "admin"
                        ? "bg-pop text-white"
                        : "bg-ink text-white hover:bg-pop"
                    }`}
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>{activeTab === "admin" ? "返回前台" : "管理后台"}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onOpenPricing}
                  className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-ink bg-brand px-3.5 py-1.5 text-xs font-black text-ink shadow-neo-sm transition hover:-translate-y-0.5"
                >
                  <Coins className="h-3.5 w-3.5" />
                  <span>{user.credits} 积分</span>
                </button>
                <span className="hidden text-xs font-bold text-ink sm:inline">{user.nickname}</span>
                <button
                  type="button"
                  onClick={onLogout}
                  className="rounded-full p-2 text-ink-muted transition hover:bg-ink/5 hover:text-ink"
                  title="退出登录"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="hidden text-sm font-semibold text-ink/80 transition hover:text-ink sm:inline"
                >
                  登录
                </button>
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="rounded-full border-[1.5px] border-ink bg-brand px-4 py-1.5 text-sm font-extrabold text-ink shadow-neo-sm transition hover:-translate-y-0.5 hover:bg-brand-400"
                >
                  免费注册
                </button>
              </div>
            )}
          </div>
        </div>
      </header>
    </>
  );
}
