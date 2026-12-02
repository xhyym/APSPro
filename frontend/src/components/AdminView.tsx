import {
  BarChart3,
  CheckSquare,
  Coins,
  Copy,
  Download,
  Eye,
  EyeOff,
  Gift,
  Images,
  KeyRound,
  MessageSquarePlus,
  Search,
  ShieldCheck,
  Smartphone,
  Square,
  Trash2,
  Upload,
  Users,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, setToken } from "../api/client";
import type { AdminMeme, AdminOverview, MemeRequestItem, RedeemCodeItem, User } from "../types";

interface AdminViewProps {
  user: User | null;
  onLoginSuccess: (user: User) => void;
  onDataChanged: () => void;
  onToast: (msg: string) => void;
}

type AdminTab = "overview" | "memes" | "codes" | "users" | "requests";

const CATEGORY_OPTIONS = [
  { id: "panda", name: "🐼 熊猫头 / 沙雕" },
  { id: "pet", name: "🐱 萌宠动物" },
  { id: "anime", name: "🎀 动漫二次元" },
  { id: "tv", name: "🎬 影视名场面" },
  { id: "work", name: "💼 打工人职场" },
  { id: "cute", name: "💕 可爱萌系" },
  { id: "reply", name: "💬 日常斗图" },
  { id: "ai", name: "✨ AI 原创" },
];

export function AdminView({ user, onLoginSuccess, onDataChanged, onToast }: AdminViewProps) {
  const [tab, setTab] = useState<AdminTab>("overview");
  const [overview, setOverview] = useState<AdminOverview | null>(null);

  // Admin route login gate state
  const [loginMode, setLoginMode] = useState<"sms" | "password">("sms");
  const [phone, setPhone] = useState("");
  const [smsCode, setSmsCode] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [sendingSms, setSendingSms] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loggingIn, setLoggingIn] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setInterval(() => setCooldown((c) => (c <= 1 ? 0 : c - 1)), 1000);
    return () => clearInterval(t);
  }, [cooldown]);

  // Memes management state
  const [memes, setMemes] = useState<AdminMeme[]>([]);
  const [memeTotal, setMemeTotal] = useState(0);
  const [memePage, setMemePage] = useState(1);
  const [memeQuery, setMemeQuery] = useState("");
  const [memeCat, setMemeCat] = useState("all");
  const [memeVis, setMemeVis] = useState("all");
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [batchCategory, setBatchCategory] = useState("work");
  const [uploading, setUploading] = useState(false);
  const [uploadCat, setUploadCat] = useState("reply");
  const [uploadTags, setUploadTags] = useState("精选,斗图");
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Redeem codes state
  const [codes, setCodes] = useState<RedeemCodeItem[]>([]);
  const [codePrefix, setCodePrefix] = useState("MP");
  const [codeCount, setCodeCount] = useState(10);
  const [codeCredits, setCodeCredits] = useState(50);
  const [codeMaxUses, setCodeMaxUses] = useState(1);
  const [codeNote, setCodeNote] = useState("微店积分卡密");
  const [freshCodes, setFreshCodes] = useState<RedeemCodeItem[]>([]);

  // Users state
  const [users, setUsers] = useState<User[]>([]);
  const [userQuery, setUserQuery] = useState("");
  const [adjustDelta, setAdjustDelta] = useState<Record<number, string>>({});

  // Requests state
  const [requests, setRequests] = useState<MemeRequestItem[]>([]);

  const loadOverview = useCallback(async () => {
    try {
      const data = await api.adminOverview();
      setOverview(data);
    } catch (err) {
      onToast(err instanceof Error ? err.message : "加载概览失败");
    }
  }, [onToast]);

  const loadMemes = useCallback(async () => {
    try {
      const res = await api.adminListMemes({
        q: memeQuery,
        category: memeCat,
        visibility: memeVis,
        page: memePage,
        page_size: 24,
      });
      setMemes(res.items);
      setMemeTotal(res.total);
      setSelectedIds([]);
    } catch (err) {
      onToast(err instanceof Error ? err.message : "加载素材失败");
    }
  }, [memeQuery, memeCat, memeVis, memePage, onToast]);

  const loadCodes = useCallback(async () => {
    try {
      setCodes(await api.adminListRedeemCodes());
    } catch (err) {
      onToast(err instanceof Error ? err.message : "加载兑换码失败");
    }
  }, [onToast]);

  const loadUsers = useCallback(async () => {
    try {
      setUsers(await api.adminListUsers(userQuery));
    } catch (err) {
      onToast(err instanceof Error ? err.message : "加载用户失败");
    }
  }, [userQuery, onToast]);

  const loadRequests = useCallback(async () => {
    try {
      setRequests(await api.getRequests());
    } catch (err) {
      onToast(err instanceof Error ? err.message : "加载催更榜失败");
    }
  }, [onToast]);

  useEffect(() => {
    if (!user?.is_admin) return;
    if (tab === "overview") loadOverview();
    if (tab === "memes") loadMemes();
    if (tab === "codes") loadCodes();
    if (tab === "users") loadUsers();
    if (tab === "requests") loadRequests();
  }, [tab, user, loadOverview, loadMemes, loadCodes, loadUsers, loadRequests]);

  if (!user?.is_admin) {
    const isPhoneValid = /^1[3-9]\d{9}$/.test(phone.trim());

    const handleSendSms = async () => {
      if (!isPhoneValid) {
        onToast("请输入正确的 11 位管理员手机号");
        return;
      }
      setSendingSms(true);
      try {
        const res = await api.sendSmsCode(phone.trim());
        setCooldown(res.cooldown_seconds || 60);
        onToast(res.dev_code ? `测试验证码：${res.dev_code}` : "验证码已发送，请查收短信");
      } catch (err) {
        onToast(err instanceof Error ? err.message : "发送失败");
      } finally {
        setSendingSms(false);
      }
    };

    const handleAdminSmsLogin = async (e: React.FormEvent) => {
      e.preventDefault();
      setLoggingIn(true);
      try {
        const res = await api.smsLogin({ phone: phone.trim(), code: smsCode.trim() });
        setToken(res.access_token);
        onLoginSuccess(res.user);
        if (!res.user.is_admin) {
          onToast("当前账号不具备管理员权限");
        } else {
          onToast("管理员登录成功");
        }
      } catch (err) {
        onToast(err instanceof Error ? err.message : "登录失败");
      } finally {
        setLoggingIn(false);
      }
    };

    const handleAdminPwdLogin = async (e: React.FormEvent) => {
      e.preventDefault();
      setLoggingIn(true);
      try {
        const res = await api.login({ username: username.trim(), password });
        setToken(res.access_token);
        onLoginSuccess(res.user);
        if (!res.user.is_admin) {
          onToast("当前账号不具备管理员权限");
        } else {
          onToast("管理员登录成功");
        }
      } catch (err) {
        onToast(err instanceof Error ? err.message : "账号或密码错误");
      } finally {
        setLoggingIn(false);
      }
    };

    return (
      <div className="mx-auto max-w-md px-4 py-14">
        <div className="rounded-3xl border-[1.5px] border-ink bg-white p-7 shadow-neo">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-ink px-3 py-1 text-xs font-black text-brand">
            <ShieldCheck className="h-3.5 w-3.5" />
            /admin 运营后台入口
          </div>
          <h2 className="mt-3 text-2xl font-black text-ink">管理员身份验证</h2>
          <p className="mt-1 text-xs text-ink-muted">
            {user ? `当前已登录 ${user.phone || user.username}，暂无管理员权限，请切换管理员账号。` : "请使用管理员手机号或后台账号登录。"}
          </p>

          <div className="mt-4 grid grid-cols-2 gap-1.5 rounded-2xl border border-ink/10 bg-paper p-1 text-xs font-bold">
            <button
              type="button"
              onClick={() => setLoginMode("sms")}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 ${
                loginMode === "sms" ? "bg-ink text-white" : "text-ink-muted"
              }`}
            >
              <Smartphone className="h-3.5 w-3.5" />
              手机号登录
            </button>
            <button
              type="button"
              onClick={() => setLoginMode("password")}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 ${
                loginMode === "password" ? "bg-ink text-white" : "text-ink-muted"
              }`}
            >
              <KeyRound className="h-3.5 w-3.5" />
              账号密码
            </button>
          </div>

          {loginMode === "sms" ? (
            <form onSubmit={handleAdminSmsLogin} className="mt-5 space-y-3">
              <input
                required
                type="tel"
                maxLength={11}
                value={phone}
                onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))}
                placeholder="管理员 11 位手机号"
                className="w-full rounded-xl border border-ink/15 bg-paper/60 px-3.5 py-2.5 text-sm font-semibold outline-none focus:border-ink focus:bg-white"
              />
              <div className="flex gap-2">
                <input
                  required
                  maxLength={6}
                  value={smsCode}
                  onChange={(e) => setSmsCode(e.target.value.replace(/\D/g, ""))}
                  placeholder="6 位验证码"
                  className="flex-1 rounded-xl border border-ink/15 bg-paper/60 px-3.5 py-2.5 font-mono text-sm font-bold outline-none focus:border-ink focus:bg-white"
                />
                <button
                  type="button"
                  disabled={sendingSms || cooldown > 0 || !isPhoneValid}
                  onClick={handleSendSms}
                  className="shrink-0 rounded-xl border-[1.5px] border-ink bg-white px-3.5 py-2 text-xs font-black disabled:opacity-50"
                >
                  {cooldown > 0 ? `${cooldown}s` : sendingSms ? "发送中" : "获取验证码"}
                </button>
              </div>
              <button
                type="submit"
                disabled={loggingIn}
                className="w-full rounded-xl border-[1.5px] border-ink bg-brand py-3 text-sm font-black text-ink shadow-neo-sm hover:bg-brand-400 disabled:opacity-50"
              >
                {loggingIn ? "验证中..." : "进入管理后台"}
              </button>
            </form>
          ) : (
            <form onSubmit={handleAdminPwdLogin} className="mt-5 space-y-3">
              <input
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="管理员账号"
                className="w-full rounded-xl border border-ink/15 bg-paper/60 px-3.5 py-2.5 text-sm outline-none focus:border-ink focus:bg-white"
              />
              <input
                required
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="密码"
                className="w-full rounded-xl border border-ink/15 bg-paper/60 px-3.5 py-2.5 text-sm outline-none focus:border-ink focus:bg-white"
              />
              <button
                type="submit"
                disabled={loggingIn}
                className="w-full rounded-xl bg-ink py-3 text-sm font-black text-white hover:bg-pop disabled:opacity-50"
              >
                {loggingIn ? "验证中..." : "登录后台"}
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  const toggleSelect = (id: number) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleBatch = async (action: "hide" | "publish" | "delete" | "set_category") => {
    if (selectedIds.length === 0) return;
    if (action === "delete" && !window.confirm(`确认彻底删除选中的 ${selectedIds.length} 张表情包吗？`)) return;
    try {
      const res = await api.adminBatchMemes({
        ids: selectedIds,
        action,
        category: action === "set_category" ? batchCategory : undefined,
      });
      onToast(`批量操作完成，共影响 ${res.affected} 条素材`);
      await loadMemes();
      loadOverview();
      onDataChanged();
    } catch (err) {
      onToast(err instanceof Error ? err.message : "操作失败");
    }
  };

  const handleUploadFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      const fd = new FormData();
      Array.from(files).forEach((f) => fd.append("files", f));
      fd.append("category", uploadCat);
      fd.append("tags", uploadTags);
      const created = await api.adminUploadMemes(fd);
      onToast(`上传成功！已新增 ${created.length} 张表情包至 Cloudflare R2`);
      await loadMemes();
      loadOverview();
      onDataChanged();
    } catch (err) {
      onToast(err instanceof Error ? err.message : "上传失败");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleCreateCodes = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const created = await api.adminBatchRedeemCodes({
        prefix: codePrefix,
        count: codeCount,
        credits: codeCredits,
        max_uses: codeMaxUses,
        note: codeNote,
      });
      setFreshCodes(created);
      onToast(`成功生成 ${created.length} 个卡密兑换码！`);
      await loadCodes();
    } catch (err) {
      onToast(err instanceof Error ? err.message : "生成失败");
    }
  };

  const exportCodesCsv = (list: RedeemCodeItem[]) => {
    const csv = ["code,credits,max_uses,note", ...list.map((c) => `${c.code},${c.credits},${c.max_uses},${c.note}`)].join(
      "\n"
    );
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `memepop-codes-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const totalPages = Math.max(1, Math.ceil(memeTotal / 24));

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      {/* Admin Header & Nav */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border-[1.5px] border-ink bg-white p-5 shadow-neo">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-pop px-2.5 py-0.5 text-[11px] font-black text-white">
            <ShieldCheck className="h-3.5 w-3.5" />
            MemePop 运营管理后台
          </div>
          <h1 className="mt-1.5 text-2xl font-black text-ink">素材审核 · 卡密发卡 · 用户积分</h1>
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { id: "overview" as const, label: "概览看板", icon: BarChart3 },
            { id: "memes" as const, label: `素材管理 (${overview?.total_memes ?? memeTotal})`, icon: Images },
            { id: "codes" as const, label: "卡密兑换码", icon: Gift },
            { id: "users" as const, label: "用户积分", icon: Users },
            { id: "requests" as const, label: "催更审核", icon: MessageSquarePlus },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-black transition ${
                  tab === item.id
                    ? "border-[1.5px] border-ink bg-brand text-ink shadow-neo-sm"
                    : "border border-ink/15 bg-paper text-ink-muted hover:border-ink hover:text-ink"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: OVERVIEW */}
      {tab === "overview" && overview && (
        <div className="mt-6 space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: "全站表情包总量", val: overview.total_memes, sub: `已上架 ${overview.public_memes} · 已隐藏 ${overview.hidden_memes}` },
              { label: "注册用户数", val: overview.total_users, sub: "已开启全站手机号验证注册" },
              { label: "AI 生图任务", val: overview.total_tasks, sub: `充值订单 ${overview.total_orders} 笔` },
              { label: "有效卡密 / 待审催更", val: `${overview.active_redeem_codes} / ${overview.pending_requests}`, sub: "可随时在对应页签处理" },
            ].map((card) => (
              <div key={card.label} className="rounded-3xl border-[1.5px] border-ink bg-white p-5 shadow-neo-sm">
                <div className="text-xs font-bold text-ink-muted">{card.label}</div>
                <div className="mt-2 font-mono text-3xl font-black text-ink">{card.val}</div>
                <div className="mt-1 text-xs text-ink-muted">{card.sub}</div>
              </div>
            ))}
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            <div className="rounded-3xl border border-ink/12 bg-white p-6">
              <h3 className="text-sm font-black text-ink">按分类分布</h3>
              <div className="mt-4 space-y-3">
                {Object.entries(overview.by_category).map(([cat, cnt]) => {
                  const pct = overview.total_memes ? Math.round((cnt / overview.total_memes) * 100) : 0;
                  return (
                    <div key={cat}>
                      <div className="flex justify-between text-xs font-bold">
                        <span>{cat}</span>
                        <span className="font-mono">{cnt} ({pct}%)</span>
                      </div>
                      <div className="mt-1 h-2 overflow-hidden rounded-full bg-paper">
                        <div className="h-full bg-gradient-to-r from-brand to-pop" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-3xl border border-ink/12 bg-white p-6">
              <h3 className="text-sm font-black text-ink">按格式分布</h3>
              <div className="mt-4 space-y-3">
                {Object.entries(overview.by_format).map(([fmt, cnt]) => {
                  const pct = overview.total_memes ? Math.round((cnt / overview.total_memes) * 100) : 0;
                  return (
                    <div key={fmt}>
                      <div className="flex justify-between text-xs font-bold uppercase">
                        <span>{fmt}</span>
                        <span className="font-mono">{cnt} ({pct}%)</span>
                      </div>
                      <div className="mt-1 h-2 overflow-hidden rounded-full bg-paper">
                        <div className="h-full bg-ink" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: MEMES MANAGEMENT */}
      {tab === "memes" && (
        <div className="mt-6 space-y-5">
          {/* Batch Upload to R2 */}
          <div className="rounded-3xl border-[1.5px] border-ink bg-brand-50 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-sm font-black text-ink">批量上传新表情包（直传 Cloudflare R2）</div>
                <div className="text-xs text-ink-muted">支持一次选择最多 30 张 PNG / GIF / WebP / JPG，自动生成缩略图并上架</div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={uploadCat}
                  onChange={(e) => setUploadCat(e.target.value)}
                  className="rounded-xl border border-ink/20 bg-white px-3 py-2 text-xs font-bold"
                >
                  {CATEGORY_OPTIONS.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
                <input
                  type="text"
                  value={uploadTags}
                  onChange={(e) => setUploadTags(e.target.value)}
                  placeholder="标签（逗号分隔）"
                  className="w-40 rounded-xl border border-ink/20 bg-white px-3 py-2 text-xs font-semibold"
                />
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-xl border-[1.5px] border-ink bg-brand px-4 py-2 text-xs font-black text-ink shadow-neo-sm hover:bg-brand-400 disabled:opacity-50"
                >
                  <Upload className="h-4 w-4" />
                  {uploading ? "上传中..." : "选择图片上传"}
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleUploadFiles(e.target.files)}
                />
              </div>
            </div>
          </div>

          {/* Search & Batch Action Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ink/12 bg-white p-4">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
                <input
                  type="text"
                  value={memeQuery}
                  onChange={(e) => {
                    setMemeQuery(e.target.value);
                    setMemePage(1);
                  }}
                  placeholder="搜标题/标签..."
                  className="w-48 rounded-xl border border-ink/15 bg-paper/60 py-1.5 pl-8 pr-3 text-xs font-semibold outline-none focus:border-ink focus:bg-white"
                />
              </div>
              <select
                value={memeCat}
                onChange={(e) => {
                  setMemeCat(e.target.value);
                  setMemePage(1);
                }}
                className="rounded-xl border border-ink/15 bg-white px-3 py-1.5 text-xs font-bold"
              >
                <option value="all">全部分类</option>
                {CATEGORY_OPTIONS.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
              <select
                value={memeVis}
                onChange={(e) => {
                  setMemeVis(e.target.value);
                  setMemePage(1);
                }}
                className="rounded-xl border border-ink/15 bg-white px-3 py-1.5 text-xs font-bold"
              >
                <option value="all">全部状态</option>
                <option value="public">已上架</option>
                <option value="hidden">已隐藏</option>
              </select>
            </div>

            {selectedIds.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-black text-pop">已选 {selectedIds.length} 张</span>
                <button
                  type="button"
                  onClick={() => handleBatch("hide")}
                  className="rounded-lg border border-ink/20 bg-paper px-2.5 py-1 text-xs font-bold hover:bg-amber-100"
                >
                  批量隐藏
                </button>
                <button
                  type="button"
                  onClick={() => handleBatch("publish")}
                  className="rounded-lg border border-ink/20 bg-paper px-2.5 py-1 text-xs font-bold hover:bg-brand-50"
                >
                  批量上架
                </button>
                <select
                  value={batchCategory}
                  onChange={(e) => setBatchCategory(e.target.value)}
                  className="rounded-lg border border-ink/20 bg-white px-2 py-1 text-xs font-bold"
                >
                  {CATEGORY_OPTIONS.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => handleBatch("set_category")}
                  className="rounded-lg bg-ink px-2.5 py-1 text-xs font-bold text-white"
                >
                  批量改分类
                </button>
                <button
                  type="button"
                  onClick={() => handleBatch("delete")}
                  className="rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-bold text-white"
                >
                  批量删除
                </button>
              </div>
            )}
          </div>

          {/* Meme Grid */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {memes.map((m) => {
              const checked = selectedIds.includes(m.id);
              return (
                <div
                  key={m.id}
                  className={`overflow-hidden rounded-2xl border bg-white p-2 transition ${
                    checked ? "border-pop ring-2 ring-pop/30" : "border-ink/12"
                  } ${!m.is_public ? "opacity-60" : ""}`}
                >
                  <div className="checker-bg relative aspect-square rounded-xl p-1">
                    <img src={m.thumb_url} alt={m.title} loading="lazy" className="h-full w-full object-contain" />
                    <button
                      type="button"
                      onClick={() => toggleSelect(m.id)}
                      className="absolute left-1.5 top-1.5 rounded-lg bg-white/95 p-1 text-ink shadow-sm"
                    >
                      {checked ? <CheckSquare className="h-4 w-4 text-pop" /> : <Square className="h-4 w-4" />}
                    </button>
                    {!m.is_public && (
                      <span className="absolute right-1.5 top-1.5 rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                        已隐藏
                      </span>
                    )}
                  </div>
                  <div className="mt-2 truncate text-xs font-bold text-ink" title={m.title}>
                    #{m.id} {m.title}
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-ink-muted">
                    <span>{m.category} · {m.format}</span>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={async () => {
                          await api.adminUpdateMeme(m.id, { is_public: !m.is_public });
                          onToast(m.is_public ? "已隐藏下架" : "已重新上架");
                          loadMemes();
                          onDataChanged();
                        }}
                        className="rounded p-1 hover:bg-paper"
                        title={m.is_public ? "下架隐藏" : "恢复上架"}
                      >
                        {m.is_public ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5 text-brand-700" />}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          if (!window.confirm(`确认删除 #${m.id} ${m.title}？`)) return;
                          await api.adminDeleteMeme(m.id);
                          onToast("已删除素材");
                          loadMemes();
                          onDataChanged();
                        }}
                        className="rounded p-1 text-rose-500 hover:bg-rose-50"
                        title="彻底删除"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Pagination */}
          <div className="flex items-center justify-center gap-3 pt-2">
            <button
              type="button"
              disabled={memePage <= 1}
              onClick={() => setMemePage((p) => Math.max(1, p - 1))}
              className="rounded-xl border border-ink/15 bg-white px-4 py-1.5 text-xs font-bold disabled:opacity-40"
            >
              上一页
            </button>
            <span className="font-mono text-xs font-bold text-ink-muted">
              第 {memePage} / {totalPages} 页（共 {memeTotal} 条）
            </span>
            <button
              type="button"
              disabled={memePage >= totalPages}
              onClick={() => setMemePage((p) => Math.min(totalPages, p + 1))}
              className="rounded-xl border border-ink/15 bg-white px-4 py-1.5 text-xs font-bold disabled:opacity-40"
            >
              下一页
            </button>
          </div>
        </div>
      )}

      {/* TAB 3: REDEEM CODES */}
      {tab === "codes" && (
        <div className="mt-6 space-y-6">
          <form
            onSubmit={handleCreateCodes}
            className="rounded-3xl border-[1.5px] border-ink bg-white p-6 shadow-neo-sm"
          >
            <h3 className="text-base font-black text-ink">批量生成积分卡密 / 兑换码</h3>
            <p className="mt-0.5 text-xs text-ink-muted">生成后可一键复制或导出 CSV，直接上架微店/有赞/发卡平台</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-5">
              <div>
                <label className="text-[11px] font-bold text-ink-muted">前缀</label>
                <input
                  value={codePrefix}
                  onChange={(e) => setCodePrefix(e.target.value.toUpperCase())}
                  className="mt-1 w-full rounded-xl border border-ink/15 px-3 py-2 font-mono text-xs font-bold"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-ink-muted">生成数量</label>
                <input
                  type="number"
                  min={1}
                  max={200}
                  value={codeCount}
                  onChange={(e) => setCodeCount(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-ink/15 px-3 py-2 font-mono text-xs font-bold"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-ink-muted">单码积分</label>
                <input
                  type="number"
                  min={1}
                  value={codeCredits}
                  onChange={(e) => setCodeCredits(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-ink/15 px-3 py-2 font-mono text-xs font-bold"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-ink-muted">单码可用次数</label>
                <input
                  type="number"
                  min={1}
                  value={codeMaxUses}
                  onChange={(e) => setCodeMaxUses(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-ink/15 px-3 py-2 font-mono text-xs font-bold"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-ink-muted">备注</label>
                <input
                  value={codeNote}
                  onChange={(e) => setCodeNote(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-ink/15 px-3 py-2 text-xs font-semibold"
                />
              </div>
            </div>
            <button
              type="submit"
              className="mt-4 rounded-xl border-[1.5px] border-ink bg-brand px-6 py-2.5 text-xs font-black text-ink shadow-neo-sm hover:bg-brand-400"
            >
              立即批量生成
            </button>
          </form>

          {freshCodes.length > 0 && (
            <div className="rounded-3xl border-[1.5px] border-pop bg-pop-50 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-black text-pop">本次新生成 {freshCodes.length} 个卡密</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard
                        .writeText(freshCodes.map((c) => c.code).join("\n"))
                        .then(() => onToast("已复制全部新卡密！"));
                    }}
                    className="inline-flex items-center gap-1 rounded-xl bg-ink px-3 py-1.5 text-xs font-bold text-white"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    一键复制全部
                  </button>
                  <button
                    type="button"
                    onClick={() => exportCodesCsv(freshCodes)}
                    className="inline-flex items-center gap-1 rounded-xl border border-ink bg-white px-3 py-1.5 text-xs font-bold text-ink"
                  >
                    <Download className="h-3.5 w-3.5" />
                    导出 CSV
                  </button>
                </div>
              </div>
              <pre className="mt-3 max-h-40 overflow-y-auto rounded-xl bg-white p-3 font-mono text-xs text-ink">
                {freshCodes.map((c) => `${c.code}  (${c.credits} 积分)`).join("\n")}
              </pre>
            </div>
          )}

          <div className="overflow-hidden rounded-3xl border border-ink/12 bg-white">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-ink/10 bg-paper text-ink-muted">
                <tr>
                  <th className="px-4 py-3">兑换码</th>
                  <th className="px-4 py-3">面额</th>
                  <th className="px-4 py-3">已用 / 上限</th>
                  <th className="px-4 py-3">备注</th>
                  <th className="px-4 py-3">状态</th>
                  <th className="px-4 py-3 text-right">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink/8">
                {codes.map((c) => (
                  <tr key={c.code}>
                    <td className="px-4 py-3 font-mono font-black text-ink">{c.code}</td>
                    <td className="px-4 py-3 font-bold text-pop">+{c.credits}</td>
                    <td className="px-4 py-3 font-mono">{c.used_count} / {c.max_uses}</td>
                    <td className="px-4 py-3 text-ink-muted">{c.note}</td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2 py-0.5 font-bold ${c.is_active ? "bg-brand-50 text-brand-700" : "bg-slate-100 text-slate-500"}`}>
                        {c.is_active ? "启用中" : "已停用"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={async () => {
                          await api.adminToggleRedeemCode(c.code, !c.is_active);
                          onToast(c.is_active ? "已停用该兑换码" : "已重新启用");
                          loadCodes();
                        }}
                        className="rounded-lg border border-ink/15 px-2.5 py-1 font-bold hover:bg-paper"
                      >
                        {c.is_active ? "停用" : "启用"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: USERS & CREDITS */}
      {tab === "users" && (
        <div className="mt-6 space-y-4">
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={userQuery}
              onChange={(e) => setUserQuery(e.target.value)}
              placeholder="按手机号或昵称搜索用户..."
              className="w-64 rounded-xl border border-ink/15 bg-white px-3.5 py-2 text-xs font-semibold outline-none focus:border-ink"
            />
            <button
              type="button"
              onClick={loadUsers}
              className="rounded-xl bg-ink px-4 py-2 text-xs font-bold text-white"
            >
              搜索
            </button>
          </div>

          <div className="overflow-hidden rounded-3xl border border-ink/12 bg-white">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-ink/10 bg-paper text-ink-muted">
                <tr>
                  <th className="px-4 py-3">ID</th>
                  <th className="px-4 py-3">手机号 / 账号</th>
                  <th className="px-4 py-3">昵称</th>
                  <th className="px-4 py-3">当前积分</th>
                  <th className="px-4 py-3">手动调增 / 扣减</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink/8">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="px-4 py-3 font-mono">{u.id}</td>
                    <td className="px-4 py-3 font-mono font-bold text-ink">
                      {u.phone || u.username}
                      {u.is_admin && (
                        <span className="ml-2 rounded-full bg-pop px-2 py-0.5 text-[10px] font-bold text-white">
                          管理员
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-semibold">{u.nickname}</td>
                    <td className="px-4 py-3 font-mono font-black text-brand-700">
                      <span className="inline-flex items-center gap-1">
                        <Coins className="h-3.5 w-3.5 text-amber-500" />
                        {u.credits}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          placeholder="如 50 或 -10"
                          value={adjustDelta[u.id] || ""}
                          onChange={(e) => setAdjustDelta((prev) => ({ ...prev, [u.id]: e.target.value }))}
                          className="w-28 rounded-lg border border-ink/15 px-2.5 py-1 font-mono text-xs"
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            const val = Number(adjustDelta[u.id]);
                            if (!val) return;
                            try {
                              const res = await api.adminAdjustCredits(u.id, val, "后台管理员手动调整");
                              onToast(`调整成功！用户 #${u.id} 当前余额 ${res.balance} 积分`);
                              setAdjustDelta((prev) => ({ ...prev, [u.id]: "" }));
                              loadUsers();
                            } catch (err) {
                              onToast(err instanceof Error ? err.message : "调整失败");
                            }
                          }}
                          className="rounded-lg bg-brand px-3 py-1 font-black text-ink border border-ink"
                        >
                          执行
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: REQUESTS */}
      {tab === "requests" && (
        <div className="mt-6 overflow-hidden rounded-3xl border border-ink/12 bg-white">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-ink/10 bg-paper text-ink-muted">
              <tr>
                <th className="px-4 py-3">词条</th>
                <th className="px-4 py-3">描述</th>
                <th className="px-4 py-3">票数</th>
                <th className="px-4 py-3">状态</th>
                <th className="px-4 py-3 text-right">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink/8">
              {requests.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-3 font-bold text-ink">{r.title}</td>
                  <td className="px-4 py-3 text-ink-muted">{r.description || "—"}</td>
                  <td className="px-4 py-3 font-mono font-black text-pop">{r.votes}</td>
                  <td className="px-4 py-3">
                    <select
                      value={r.status}
                      onChange={async (e) => {
                        await api.adminUpdateRequest(
                          r.id,
                          e.target.value as "pending" | "collecting" | "published"
                        );
                        onToast("状态已更新");
                        loadRequests();
                        onDataChanged();
                      }}
                      className="rounded-lg border border-ink/15 bg-white px-2 py-1 font-bold"
                    >
                      <option value="pending">待评估</option>
                      <option value="collecting">收集中</option>
                      <option value="published">已上架</option>
                    </select>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={async () => {
                        await api.adminDeleteRequest(r.id);
                        onToast("已删除该催更词条");
                        loadRequests();
                        onDataChanged();
                      }}
                      className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
