# MemePop（波普表情）

面向国内 C 端用户的表情包图库与 AI 表情包工坊（前后端分离，前端可直接打包部署到 Cloudflare Pages）。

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
npm run dev
```

访问 `http://127.0.0.1:5610`。

## 单独打包前端部署到 Cloudflare Pages

1. 在 Cloudflare Pages 环境变量中配置 `VITE_API_BASE_URL=https://你的后端域名`
2. 构建目录选 `frontend`，构建命令 `pnpm build`（或 `npm run build`），输出目录 `dist`。

## 接入真实 AI 生图模型

编辑 `backend/.env`：

```env
IMAGE_PROVIDER=openai_compatible
IMAGE_API_BASE_URL=https://你的生图接口/v1
IMAGE_API_KEY=你的APIKey
IMAGE_MODEL=seedream-3.0
```
