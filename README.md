# MemePop（波普表情）

面向国内 C 端用户的表情包图库与 AI 表情包工坊（前后端分离，前端以静态资源形式部署到 Cloudflare Workers）。

## 目录结构

- `backend/`：Python FastAPI 后端（PostgreSQL AsyncPG + Redis 缓存 + 积分流水账本 + 可插拔 AI 生图 Provider + 第三方支付/兑换码接口）
- `frontend/`：React + Vite + TypeScript + Tailwind CSS 前端（图库广场、在线 Canvas 加字、AI 工坊、积分中心）

## 本地启动

### 1. 启动后端

```bash
cd backend
.venv/bin/uvicorn app.main:app --reload --host 0.0.0.0 --port 8610
```

- 健康检查：`http://127.0.0.1:8610/api/health`
- 接口文档：`http://127.0.0.1:8610/docs`
- 内置体验兑换码：`WELCOME20`（兑换 20 积分）

### 2. 启动前端

```bash
cd frontend
pnpm install
pnpm dev
```

访问 `http://127.0.0.1:5610`。

## 前端部署到 Cloudflare Workers（Git 自动构建）

前端以 Worker 形式部署：`src/worker.ts` 负责把 `/api/*`、`/media/*` 反向代理到后端，其余路径由静态资源 + SPA 回退处理。推送 `master` 后由 Workers Builds 自动构建部署。

浏览器只与 Worker 同源通信（`https://<worker 域名>/api/...`），再由 Worker 转发到后端。这样后端可以是 `http://` 或非标端口，不会触发浏览器的 mixed content 拦截，也不需要配置 CORS。

Cloudflare Dashboard → Workers & Pages → `memepop-worker` → **Settings → Build** 需要保持：

| 设置 | 值 |
| --- | --- |
| 根目录 | `/frontend` |
| 构建命令 | `pnpm build` |
| 部署命令 | `npx wrangler deploy` |

注意事项：

- Dashboard 里的 Worker 名必须与 `frontend/wrangler.jsonc` 的 `name` 完全一致（当前为 `memepop-worker`），否则构建失败。
- pnpm 版本由 `frontend/package.json` 的 `packageManager` 字段钉死为 `pnpm@9.10.0`；不要添加 `pnpm-workspace.yaml`（pnpm 9 要求它包含 `packages` 字段，否则安装直接报错）。
- 构建命令必须填：Workers Builds 不会读取 `wrangler.jsonc` 里的 `build.command`，留空会导致 `dist/` 不存在、`wrangler deploy` 报 `assets.directory does not exist`。
- **后端地址**在 `frontend/wrangler.jsonc` 的 `vars.API_UPSTREAM` 里配置（当前 `http://yxzsai.com:18610`），改完 push 即生效。
- 构建变量 `VITE_API_BASE_URL` **留空或不设**：前端默认请求同域的 `/api`，由 Worker 代理。如果设了它，前端会绕过代理直连后端，HTTPS 页面调 HTTP 后端会被浏览器拦截。

### 本地调试代理

```bash
cd frontend
pnpm build && npx wrangler dev
```

`wrangler dev` 会在本机启动 Worker，`/api/*` 按 `API_UPSTREAM` 转发。注意本机 DNS 对后端域名的解析结果可能与公网不同。

### 后端需要配套的配置

- `PUBLIC_BASE_URL` / `R2_PUBLIC_BASE_URL` 必须是对外可访问的 HTTPS 地址：接口返回的图片地址是绝对路径，浏览器会直接加载它（不经过 Worker 代理）。
- 同源部署下浏览器请求不跨域，`CORS_ORIGINS` 仅在需要本地开发（`http://localhost:5610`）直连后端时需要。

## 接入真实 AI 生图模型

编辑 `backend/.env`：

```env
IMAGE_PROVIDER=openai_compatible
IMAGE_API_BASE_URL=https://你的生图接口/v1
IMAGE_API_KEY=你的APIKey
IMAGE_MODEL=seedream-3.0
```
