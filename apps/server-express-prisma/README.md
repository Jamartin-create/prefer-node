# Monorepo Template

本仓库为 **pnpm monorepo** 模板，用于快速搭建前后端项目。

## 包管理约定（强制）

- 本仓库 **只能使用 pnpm**（禁止 npm/yarn/npx）

## QuickStart

### 1) 安装依赖

在仓库根目录：

```bash
pnpm install
```

### 2) 启动子项目

#### apps/api（Express + Prisma 7 + PostgreSQL）

- 进入 QuickStart：见 `apps/api/QuickStart.md`
- 一键启动（开发模式）：

```bash
pnpm -C apps/api dev
```

#### apps/web（React + Vite + shadcn/ui）

- 进入 QuickStart：见 `apps/web/QuickStart.md`
- 一键启动（开发模式）：

```bash
pnpm -C apps/web dev
```

## Monorepo 结构

- `apps/*`：可运行应用（如 API 服务、前端应用）
- `packages/*`：可复用包（工具库/SDK 等）

## 技术栈

### 后端 (apps/api)

- Express.js
- Prisma 7 (PostgreSQL)
- TypeScript
- Zod (数据验证)

### 前端 (apps/web)

- React 19
- Vite
- TypeScript
- shadcn/ui
- Tailwind CSS
- React Router
