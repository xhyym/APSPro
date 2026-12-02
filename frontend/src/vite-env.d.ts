/// <reference types="vite/client" />

// Worker 运行时绑定（见 wrangler.jsonc 的 assets.binding 与 vars）。
// 只声明用到的最小结构，避免为单个类型引入 @cloudflare/workers-types。
interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
  API_UPSTREAM: string;
}
