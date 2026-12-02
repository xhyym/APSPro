import type {
  AdminMeme,
  AdminOverview,
  AiTask,
  AlbumInfo,
  Category,
  CollectionInfo,
  CreditLedgerItem,
  CreditPackage,
  HotKeyword,
  Meme,
  MemeRequestItem,
  MemeStats,
  RedeemCodeItem,
  StylePreset,
  User,
} from "../types";

const API_BASE = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");
const TOKEN_KEY = "memepop_token";

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers = new Headers(init.headers);
  if (!headers.has("Content-Type") && init.body && !(init.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const res = await fetch(`${API_BASE}${path}`, { ...init, headers });
  if (!res.ok) {
    let msg = `请求失败 (${res.status})`;
    try {
      const data = await res.json();
      if (data?.detail) msg = typeof data.detail === "string" ? data.detail : JSON.stringify(data.detail);
    } catch {
      // ignore
    }
    throw new Error(msg);
  }
  return res.json() as Promise<T>;
}

export const api = {
  // Auth
  sendSmsCode: (phone: string) =>
    request<{
      sent: boolean;
      cooldown_seconds: number;
      expires_in: number;
      provider: string;
      dev_code?: string;
    }>("/api/auth/sms/send", {
      method: "POST",
      body: JSON.stringify({ phone }),
    }),
  smsLogin: (body: { phone: string; code: string }) =>
    request<{ access_token: string; is_new_user: boolean; user: User }>("/api/auth/sms/login", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  register: (body: { username: string; password: string; nickname?: string }) =>
    request<{ access_token: string; is_new_user?: boolean; user: User }>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  login: (body: { username: string; password: string }) =>
    request<{ access_token: string; is_new_user?: boolean; user: User }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  me: () => request<User>("/api/auth/me"),

  // Memes & Collections
  getCategories: () => request<{ items: Category[] }>("/api/memes/categories"),
  getCollections: () => request<{ items: CollectionInfo[] }>("/api/memes/collections"),
  getAlbums: (limit = 18) => request<{ items: AlbumInfo[] }>(`/api/memes/albums?limit=${limit}`),
  getHotKeywords: (limit = 12) => request<{ items: HotKeyword[] }>(`/api/memes/hot-keywords?limit=${limit}`),
  getMemeStats: () => request<MemeStats>("/api/memes/stats"),
  getMemes: (params: {
    category?: string;
    collection?: string;
    format?: string;
    q?: string;
    sort?: string;
    page?: number;
    page_size?: number;
  }) => {
    const qs = new URLSearchParams();
    if (params.category) qs.set("category", params.category);
    if (params.collection) qs.set("collection", params.collection);
    if (params.format && params.format !== "all") qs.set("format", params.format);
    if (params.q) qs.set("q", params.q);
    if (params.sort) qs.set("sort", params.sort);
    if (params.page) qs.set("page", String(params.page));
    if (params.page_size) qs.set("page_size", String(params.page_size));
    return request<{
      items: Meme[];
      total: number;
      page: number;
      page_size: number;
      expanded_terms: string[];
    }>(`/api/memes?${qs.toString()}`);
  },
  trackDownload: (id: number) =>
    request<{ id: number; downloads: number }>(`/api/memes/${id}/download`, { method: "POST" }),
  trackLike: (id: number) =>
    request<{ id: number; likes: number }>(`/api/memes/${id}/like`, { method: "POST" }),

  // Community & Quiz
  getRequests: () => request<MemeRequestItem[]>("/api/community/requests"),
  createRequest: (body: { title: string; description: string }) =>
    request<MemeRequestItem>("/api/community/requests", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  voteRequest: (id: number) =>
    request<MemeRequestItem>(`/api/community/requests/${id}/vote`, { method: "POST" }),
  claimBanweiReward: () =>
    request<{ claimed: boolean; already_claimed: boolean; credits_added: number; balance: number }>(
      "/api/community/banwei-reward",
      { method: "POST" }
    ),

  // AI Studio
  getStyles: () => request<StylePreset[]>("/api/studio/styles"),
  createTask: (body: {
    mode: "text2img" | "img2img";
    style: string;
    prompt: string;
    caption: string;
    count: number;
    transparent_bg: boolean;
  }) =>
    request<AiTask>("/api/studio/tasks", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  getTasks: () => request<AiTask[]>("/api/studio/tasks"),
  getTask: (id: string) => request<AiTask>(`/api/studio/tasks/${id}`),
  publishTask: (
    taskId: string,
    body: { title: string; category: string; caption: string; tags: string[]; image_index: number }
  ) =>
    request<Meme>(`/api/studio/tasks/${taskId}/publish`, {
      method: "POST",
      body: JSON.stringify(body),
    }),

  // Billing
  getPackages: () => request<CreditPackage[]>("/api/billing/packages"),
  createOrder: (package_code: string) =>
    request<{ id: string; pay_hint: string; amount_fen: number; credits: number }>("/api/billing/orders", {
      method: "POST",
      body: JSON.stringify({ package_code, channel: "third_party" }),
    }),
  redeemCode: (code: string) =>
    request<{ credits_added: number; balance: number }>("/api/billing/redeem", {
      method: "POST",
      body: JSON.stringify({ code }),
    }),
  getLedger: () => request<CreditLedgerItem[]>("/api/billing/ledger"),

  // Admin
  adminOverview: () => request<AdminOverview>("/api/admin/overview"),
  adminListMemes: (params: {
    q?: string;
    category?: string;
    format?: string;
    visibility?: string;
    page?: number;
    page_size?: number;
  }) => {
    const qs = new URLSearchParams();
    if (params.q) qs.set("q", params.q);
    if (params.category) qs.set("category", params.category);
    if (params.format && params.format !== "all") qs.set("format", params.format);
    if (params.visibility) qs.set("visibility", params.visibility);
    if (params.page) qs.set("page", String(params.page));
    if (params.page_size) qs.set("page_size", String(params.page_size));
    return request<{ items: AdminMeme[]; total: number; page: number; page_size: number }>(
      `/api/admin/memes?${qs.toString()}`
    );
  },
  adminUpdateMeme: (
    id: number,
    body: { title?: string; category?: string; tags?: string[]; is_public?: boolean }
  ) =>
    request<AdminMeme>(`/api/admin/memes/${id}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
  adminDeleteMeme: (id: number) =>
    request<{ deleted: number }>(`/api/admin/memes/${id}`, { method: "DELETE" }),
  adminBatchMemes: (body: {
    ids: number[];
    action: "hide" | "publish" | "delete" | "set_category";
    category?: string;
  }) =>
    request<{ affected: number }>("/api/admin/memes/batch-action", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  adminUploadMemes: (formData: FormData) =>
    request<AdminMeme[]>("/api/admin/memes/upload", {
      method: "POST",
      body: formData,
    }),
  adminListRedeemCodes: () => request<RedeemCodeItem[]>("/api/admin/redeem-codes"),
  adminBatchRedeemCodes: (body: {
    prefix: string;
    count: number;
    credits: number;
    max_uses: number;
    note: string;
  }) =>
    request<RedeemCodeItem[]>("/api/admin/redeem-codes/batch", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  adminToggleRedeemCode: (code: string, is_active: boolean) =>
    request<RedeemCodeItem>(`/api/admin/redeem-codes/${encodeURIComponent(code)}`, {
      method: "PATCH",
      body: JSON.stringify({ is_active }),
    }),
  adminListUsers: (q?: string) =>
    request<User[]>(`/api/admin/users${q ? `?q=${encodeURIComponent(q)}` : ""}`),
  adminAdjustCredits: (userId: number, delta: number, note: string) =>
    request<{ user_id: number; delta: number; balance: number }>(`/api/admin/users/${userId}/credits`, {
      method: "POST",
      body: JSON.stringify({ delta, note }),
    }),
  adminUpdateRequest: (reqId: number, status: "pending" | "collecting" | "published") =>
    request<MemeRequestItem>(`/api/admin/requests/${reqId}`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    }),
  adminDeleteRequest: (reqId: number) =>
    request<{ deleted: number }>(`/api/admin/requests/${reqId}`, { method: "DELETE" }),
};
