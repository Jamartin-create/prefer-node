# 模板使用说明

本模板用于快速搭建 monorepo 前后端项目。

## 使用步骤

### 1. 复制模板

将 `templates` 目录下的所有文件复制到新项目目录，或使用 git clone：

```bash
git clone <template-repo-url> <your-project-name>
cd <your-project-name>
```

### 2. 修改项目名称

- 修改根目录 `package.json` 中的 `name` 字段
- 修改 `apps/api/package.json` 中的 `name` 字段（如 `@template/api` -> `@your-project/api`）
- 修改 `apps/web/package.json` 中的 `name` 字段（如 `@template/web` -> `@your-project/web`）

### 3. 安装依赖

```bash
pnpm install
```

### 4. 配置后端

1. 复制 `apps/api/env.example` 为 `apps/api/.env`
2. 修改 `.env` 中的数据库连接串和其他配置
3. 初始化数据库：

```bash
pnpm -C apps/api db:push
pnpm -C apps/api prisma:generate
```

### 5. 启动项目

```bash
# 启动后端
pnpm -C apps/api dev

# 启动前端（新终端）
pnpm -C apps/web dev
```

## 模板包含的内容

### 后端 (apps/api)

- ✅ Express.js 基础架构
- ✅ Prisma 7 + PostgreSQL
- ✅ TypeScript 配置
- ✅ Zod 数据验证
- ✅ CORS 配置
- ✅ 错误处理中间件
- ✅ 基础 Controller/Service 类
- ✅ 分页工具

### 前端 (apps/web)

- ✅ React 19 + Vite
- ✅ TypeScript 配置
- ✅ shadcn/ui 基础组件
- ✅ Tailwind CSS
- ✅ React Router
- ✅ HTTP 客户端封装
- ✅ 侧边栏布局
- ✅ 示例 Dashboard 页面

## 下一步

1. **添加业务模型**：在 `apps/api/prisma/schema.prisma` 中定义你的数据模型
2. **创建业务路由**：参考 `apps/api/src/routes/admin/auth.ts` 创建新的路由
3. **添加前端页面**：在 `apps/web/src/pages/` 中添加新页面
4. **添加 shadcn 组件**：使用 `pnpm dlx shadcn@latest add [component]` 添加需要的 UI 组件

## 注意事项

- 本模板使用 pnpm 作为包管理器，禁止使用 npm/yarn
- Prisma 相关命令需要 Node.js >= 20
- 所有业务相关的代码已移除，仅保留基础架构
