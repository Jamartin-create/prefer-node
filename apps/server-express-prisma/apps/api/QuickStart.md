# @template/api QuickStart

## 环境要求

- Node.js >= 18（运行服务/开发调试）
- Node.js >= 20（执行 Prisma 相关命令：generate / migrate / db push / seed / reset）
- pnpm（本仓库禁止使用 npm/yarn）
- PostgreSQL（本地或远程均可）

## 1. 安装依赖

在仓库根目录执行：

```bash
pnpm install
```

## 2. 配置环境变量

复制环境变量模板（在 `apps/api` 下执行）：

```bash
cp env.example .env
```

然后按需修改 `.env` 中的 `DATABASE_URL`、`PORT`。

如需在浏览器中跨域访问（例如前端运行在 `http://localhost:5173`，直接请求 `http://localhost:3000`），请配置：

- `CORS_ORIGINS`：允许的 Origin 白名单（逗号分隔）。**当请求携带 credentials（withCredentials / credentials: "include"）时必须配置**，否则会被浏览器拦截。

示例：

```bash
# apps/api/.env
CORS_ORIGINS="http://localhost:8081,http://localhost:5173"
```

## 3. 同步 Prisma -> 数据库

### 方案 A（推荐模板期）：直接 push（不生成迁移文件）

```bash
pnpm -C apps/api db:push
pnpm -C apps/api prisma:generate
```

> 注意：`prisma:generate` 会在生成前自动删除 `apps/api/generated` 目录（用于避免旧的生成文件残留）。

### 方案 B：使用 migrate（需要提交迁移文件时）

```bash
pnpm -C apps/api db:migrate
pnpm -C apps/api prisma:generate
```

## 4. 运行 seed（可选）

```bash
pnpm -C apps/api db:seed
```

## 5. 启动项目

```bash
pnpm -C apps/api dev
```

默认会监听 `PORT`（未设置则为 3000）。

启动后可用的基础路由：

- `GET /health`：健康检查

## 日常维护：如何修改 Prisma

1. 修改 `prisma/schema.prisma`
2. 选择一种方式同步到数据库：
   - 模板期：`pnpm -C apps/api db:push`
   - 需要迁移：`pnpm -C apps/api db:migrate`
3. 重新生成 client：`pnpm -C apps/api prisma:generate`
4. 如需初始化数据：编辑 `prisma/seed.ts`，再执行 `pnpm -C apps/api db:seed`

## 项目结构

```
apps/api/
├── src/
│   ├── controllers/      # 控制器层（MVC）
│   │   ├── BaseController.ts
│   │   └── auth/
│   ├── services/         # 服务层（业务逻辑）
│   │   ├── BaseService.ts
│   │   └── auth/
│   ├── routes/           # 路由定义
│   │   └── admin/
│   ├── middleware/       # Express 中间件
│   ├── schemas/          # Zod 验证 schema
│   ├── utils/            # 工具函数
│   ├── errors/           # 错误定义
│   └── index.ts          # 入口文件
├── plugin/               # 插件（cors, prisma, node-cache）
├── prisma/               # Prisma schema 和 migrations
└── generated/            # Prisma 生成的 client（自动生成）
```

## 常见问题

### TypeScript 报错：Cannot find name 'process'

当你在编辑 `prisma.config.ts` 这类 **不在 `src/` 下** 的配置文件时，IDE 可能使用"inferred project"，导致 Node 全局类型（如 `process`）不可见。

本项目已在 `apps/api/prisma.config.ts` 中添加 `/// <reference types="node" />` 来显式启用 Node 类型；同时确保已安装 `@types/node`（见 `apps/api/package.json`）。
