# apps/web（React + Vite + shadcn/ui）

本项目为前端应用模板，用于快速搭建 B 端管理后台。

## 1) 安装依赖

在仓库根目录：

```bash
pnpm install
```

## 2) 启动后端（可选但推荐）

默认前端会通过 Vite 代理 `/api -> http://localhost:3000` 访问后端，因此建议先启动 API：

```bash
pnpm -C apps/api dev
```

启动成功后可访问健康检查：`http://localhost:3000/health`

## 3) 启动前端

```bash
pnpm -C apps/web dev
```

默认地址：`http://localhost:5173`

## 4) 环境变量（可选）

默认不需要配置。前端请求基址优先级：

1. `VITE_API_BASE_URL`
2. `/api`（走 Vite proxy）

如需直连其他环境，可在 `apps/web/.env.local` 配置：

```bash
VITE_API_BASE_URL=http://localhost:3000
```

## 5) 添加 shadcn/ui 组件

如需添加更多 shadcn/ui 组件，使用 shadcn CLI：

```bash
cd apps/web
pnpm dlx shadcn@latest add [component-name]
```

例如：

```bash
pnpm dlx shadcn@latest add table
pnpm dlx shadcn@latest add dialog
```

## 项目结构

```
apps/web/
├── src/
│   ├── api/           # API 客户端
│   ├── auth/          # 认证相关
│   ├── components/    # React 组件
│   │   └── ui/        # shadcn/ui 组件
│   ├── hooks/         # React Hooks
│   ├── layouts/       # 布局组件
│   ├── lib/           # 工具库
│   ├── pages/         # 页面组件
│   ├── router.tsx     # 路由配置
│   └── utils/         # 工具函数
├── components.json    # shadcn 配置
├── tailwind.config.cjs
└── vite.config.ts
```
