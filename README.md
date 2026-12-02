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

前端目录自带 `wrangler.jsonc`（静态资源 + SPA 回退，`assets.directory = ./dist`），推送 `master` 后由 Workers Builds 自动构建部署。

Cloudflare Dashboard → Workers & Pages → `memepop-worker` → **Settings → Build** 需要保持：

| 设置 | 值 |
| --- | --- |
| 根目录 | `/frontend` |
| 构建命令 | `pnpm build` |
| 部署命令 | `npx wrangler deploy` |

注意事项：

- Dashboard 里的 Worker 名必须与 `frontend/wrangler.jsonc` 的 `name` 完全一致（当前为 `memepop-worker`），否则构建失败。
- pnpm 版本由 `frontend/package.json` 的 `packageManager` 字段钉死为 `pnpm@9.10.0`；不要添加 `pnpm-workspace.yaml`（pnpm 9 要求它包含 `packages` 字段，否则安装直接报错）。
- 构建变量里设置 `VITE_API_BASE_URL=https://你的后端域名`（留空则前端请求同域的 `/api`，仅本地 vite proxy 场景可用）。
- 构建命令必须填：Workers Builds 不会读取 `wrangler.jsonc` 里的 `build.command`，留空会导致 `dist/` 不存在、`wrangler deploy` 报 `assets.directory does not exist`。

### 后端需要配套的配置

- `CORS_ORIGINS` 必须包含前端的正式域名（`https://你的域名` 以及 `*.workers.dev` 预览域名），否则浏览器会拦截跨域请求。
- `PUBLIC_BASE_URL` 必须是对外可访问的后端地址（`https://api.你的域名`）。接口返回的图片地址是 `{PUBLIC_BASE_URL}/media/...` 的绝对路径，填成内网 IP 会导致前端图片全部加载失败。

## 接入真实 AI 生图模型

编辑 `backend/.env`：

```env
IMAGE_PROVIDER=openai_compatible
IMAGE_API_BASE_URL=https://你的生图接口/v1
IMAGE_API_KEY=你的APIKey
IMAGE_MODEL=seedream-3.0
```
