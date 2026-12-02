export interface User {
  id: number;
  username: string;
  phone?: string | null;
  nickname: string;
  credits: number;
  is_admin?: boolean;
  created_at: string;
}

export interface Category {
  id: string;
  name: string;
  emoji: string;
}

export interface CollectionInfo {
  id: string;
  name: string;
  emoji: string;
  tagline: string;
  count: number;
  quotes: string[];
  scenarios: string[];
}

export interface AlbumInfo {
  name: string;
  category: string;
  count: number;
  cover_url: string;
}

export interface HotKeyword {
  keyword: string;
  count: number;
  source: "search" | "album";
}

export interface MemeStats {
  total: number;
  by_category: Record<string, number>;
  by_format: Record<string, number>;
}

export interface Meme {
  id: number;
  title: string;
  caption: string;
  category: string;
  collection?: string | null;
  style: string;
  tags: string[];
  image_url: string;
  thumb_url: string;
  format: string;
  width: number;
  height: number;
  is_ai: boolean;
  prompt?: string | null;
  downloads: number;
  likes: number;
  created_at: string;
}

export interface MemeRequestItem {
  id: number;
  title: string;
  description: string;
  votes: number;
  status: string;
  created_at: string;
}

export interface StylePreset {
  id: string;
  name: string;
  description: string;
  badge: string;
  accent: string;
  sample_prompt: string;
}

export interface AiTask {
  id: string;
  mode: "text2img" | "img2img";
  style: string;
  prompt: string;
  caption: string;
  count: number;
  transparent_bg: boolean;
  cost_credits: number;
  status: "pending" | "running" | "succeeded" | "failed";
  result_urls: string[];
  error_message?: string | null;
  published_meme_id?: number | null;
  created_at: string;
  finished_at?: string | null;
}

export interface CreditPackage {
  code: string;
  name: string;
  credits: number;
  price_yuan: number;
  amount_fen: number;
  tag?: string | null;
  description: string;
}

export interface CreditLedgerItem {
  id: number;
  delta: number;
  balance_after: number;
  reason: string;
  ref_id?: string | null;
  note: string;
  created_at: string;
}

export interface AdminOverview {
  total_memes: number;
  public_memes: number;
  hidden_memes: number;
  total_users: number;
  total_tasks: number;
  total_orders: number;
  pending_requests: number;
  active_redeem_codes: number;
  by_category: Record<string, number>;
  by_format: Record<string, number>;
}

export interface AdminMeme extends Meme {
  is_public: boolean;
}

export interface RedeemCodeItem {
  code: string;
  credits: number;
  max_uses: number;
  used_count: number;
  is_active: boolean;
  note: string;
  created_at: string;
}
