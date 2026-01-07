# BetterAuth配置

<cite>
**本文引用的文件**
- [apps/server-express-better-auth/src/index.ts](file://apps/server-express-better-auth/src/index.ts)
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts)
- [apps/server-express-better-auth/src/plugin/prisma.ts](file://apps/server-express-better-auth/src/plugin/prisma.ts)
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma)
- [apps/server-express-better-auth/web/src/contexts/AuthContext.tsx](file://apps/server-express-better-auth/web/src/contexts/AuthContext.tsx)
- [apps/server-express-better-auth/web/src/pages/LoginPage.tsx](file://apps/server-express-better-auth/web/src/pages/LoginPage.tsx)
- [apps/server-express-better-auth/web/src/pages/RegisterPage.tsx](file://apps/server-express-better-auth/web/src/pages/RegisterPage.tsx)
- [apps/server-express-better-auth/web/src/pages/AccountLinkingPage.tsx](file://apps/server-express-better-auth/web/src/pages/AccountLinkingPage.tsx)
- [apps/server-express-better-auth/.env](file://apps/server-express-better-auth/.env)
- [apps/server-express-better-auth/package.json](file://apps/server-express-better-auth/package.json)
</cite>

## 目录
1. [简介](#简介)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [详细组件分析](#详细组件分析)
6. [依赖关系分析](#依赖关系分析)
7. [性能考量](#性能考量)
8. [故障排查指南](#故障排查指南)
9. [结论](#结论)
10. [附录](#附录)

## 简介
本文件系统性地文档化 BetterAuth 认证框架在本仓库中的配置结构与初始化流程，重点覆盖：
- auth 配置对象各字段语义与最佳实践（社交登录、邮箱密码、账户绑定、OpenAPI 插件）
- prismaAdapter 如何将 BetterAuth 与 MySQL 数据库模型映射
- trustedOrigins 跨域安全策略设置逻辑
- BetterAuth 内部 API 代理机制 toNodeHandler 如何将请求转发至底层 Express 服务器并与前端 React 应用无缝集成
- 自定义插件扩展点与配置校验建议
- 启动失败的典型配置错误与解决方案

## 项目结构
该工程采用多包工作区组织，BetterAuth 相关代码集中在 server-express-better-auth 应用中，前端 React 应用位于 web 子目录。后端通过 Express 提供服务，BetterAuth 以 toNodeHandler 形式挂载到 /api/auth/* 路由下。

```mermaid
graph TB
subgraph "后端应用"
A["Express 应用<br/>apps/server-express-better-auth/src/index.ts"]
B["BetterAuth 实例<br/>apps/server-express-better-auth/src/plugin/better-auth/index.ts"]
C["Prisma 客户端<br/>apps/server-express-better-auth/src/plugin/prisma.ts"]
D["Prisma Schema<br/>apps/server-express-better-auth/db/prisma/schema.prisma"]
end
subgraph "前端应用"
E["React 应用<br/>apps/server-express-better-auth/web/src/App.tsx"]
F["认证上下文<br/>apps/server-express-better-auth/web/src/contexts/AuthContext.tsx"]
G["登录页<br/>apps/server-express-better-auth/web/src/pages/LoginPage.tsx"]
H["注册页<br/>apps/server-express-better-auth/web/src/pages/RegisterPage.tsx"]
I["账号绑定页<br/>apps/server-express-better-auth/web/src/pages/AccountLinkingPage.tsx"]
end
A --> B
B --> C
C --> D
F --> A
G --> F
H --> F
I --> F
```

图表来源
- [apps/server-express-better-auth/src/index.ts](file://apps/server-express-better-auth/src/index.ts#L1-L70)
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L1-L43)
- [apps/server-express-better-auth/src/plugin/prisma.ts](file://apps/server-express-better-auth/src/plugin/prisma.ts#L1-L10)
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L1-L72)
- [apps/server-express-better-auth/web/src/App.tsx](file://apps/server-express-better-auth/web/src/App.tsx#L1-L75)
- [apps/server-express-better-auth/web/src/contexts/AuthContext.tsx](file://apps/server-express-better-auth/web/src/contexts/AuthContext.tsx#L1-L326)
- [apps/server-express-better-auth/web/src/pages/LoginPage.tsx](file://apps/server-express-better-auth/web/src/pages/LoginPage.tsx#L1-L125)
- [apps/server-express-better-auth/web/src/pages/RegisterPage.tsx](file://apps/server-express-better-auth/web/src/pages/RegisterPage.tsx#L1-L154)
- [apps/server-express-better-auth/web/src/pages/AccountLinkingPage.tsx](file://apps/server-express-better-auth/web/src/pages/AccountLinkingPage.tsx#L1-L126)

章节来源
- [apps/server-express-better-auth/src/index.ts](file://apps/server-express-better-auth/src/index.ts#L1-L70)
- [apps/server-express-better-auth/package.json](file://apps/server-express-better-auth/package.json#L1-L62)

## 核心组件
- BetterAuth 实例：在插件目录中创建并导出，包含社交登录、邮箱密码、账户绑定、插件等配置。
- Express 服务器：在入口文件中创建，挂载 toNodeHandler 到 /api/auth/*，并配置 CORS、信任代理等中间件。
- Prisma 客户端与 Schema：提供 MySQL 数据库访问与模型映射。
- 前端认证上下文：封装登录、注册、社交登录、账号绑定、密码修改、会话检查等 API 调用。

章节来源
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L1-L43)
- [apps/server-express-better-auth/src/index.ts](file://apps/server-express-better-auth/src/index.ts#L1-L70)
- [apps/server-express-better-auth/src/plugin/prisma.ts](file://apps/server-express-better-auth/src/plugin/prisma.ts#L1-L10)
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L1-L72)
- [apps/server-express-better-auth/web/src/contexts/AuthContext.tsx](file://apps/server-express-better-auth/web/src/contexts/AuthContext.tsx#L1-L326)

## 架构总览
BetterAuth 作为认证核心，通过 toNodeHandler 将自身 API 暴露给 Express，前端 React 应用通过统一的 AuthContext 发起认证请求，实现与后端的无缝集成。

```mermaid
sequenceDiagram
participant FE as "前端 React 应用"
participant CTX as "AuthContext"
participant EXP as "Express 服务器"
participant HND as "toNodeHandler(BetterAuth)"
participant BA as "BetterAuth 核心"
participant DB as "Prisma 客户端/Schema"
FE->>CTX : 用户操作触发登录/注册/社交登录
CTX->>EXP : fetch('/api/auth/...') 请求
EXP->>HND : 匹配 /api/auth/* 并调用 toNodeHandler
HND->>BA : 分发到 BetterAuth 路由处理器
BA->>DB : 读写数据库用户、会话、账户、验证码等
DB-->>BA : 返回数据或错误
BA-->>HND : 返回认证结果
HND-->>EXP : 返回响应
EXP-->>CTX : 返回 JSON 响应
CTX-->>FE : 更新用户状态/跳转页面
```

图表来源
- [apps/server-express-better-auth/src/index.ts](file://apps/server-express-better-auth/src/index.ts#L1-L70)
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L1-L43)
- [apps/server-express-better-auth/web/src/contexts/AuthContext.tsx](file://apps/server-express-better-auth/web/src/contexts/AuthContext.tsx#L1-L326)

## 详细组件分析

### BetterAuth 配置对象详解
- 社交登录（GitHub/Google）
  - 字段位置：socialProviders 下的 github/google
  - 关键项：clientId、clientSecret、enabled（部分提供 enabled）
  - 作用：启用第三方登录，配置 OAuth 凭证
  - 参考路径：[apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L12-L22)
  - 环境变量：从环境变量注入，确保 .env 中存在对应键值
  - 参考路径：[apps/server-express-better-auth/.env](file://apps/server-express-better-auth/.env#L17-L22)

- 邮箱密码登录策略
  - 字段位置：emailAndPassword
  - 关键项：enabled、disableSignUp、sendVerificationEmail、signUp.autoSignIn、signUp.sendVerificationEmail
  - 作用：控制邮箱密码登录开关、是否允许注册、是否发送验证邮件、注册后自动登录等
  - 参考路径：[apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L27-L35)

- 账户绑定规则
  - 字段位置：account.accountLinking.allowDifferentEmails
  - 作用：允许不同邮箱绑定同一用户，便于社交账号与邮箱账号合并
  - 参考路径：[apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L7-L11)

- OpenAPI 插件集成
  - 字段位置：plugins
  - 关键项：openAPI()
  - 作用：生成并暴露 OpenAPI 文档接口，便于调试与集成
  - 参考路径：[apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L23-L26)

- 数据库适配器与模型映射
  - 字段位置：database
  - 关键项：prismaAdapter(prismaClient, { provider: 'mysql' })
  - 作用：将 BetterAuth 的用户、会话、账户、验证码等实体映射到 Prisma Schema
  - 参考路径：[apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L37-L40)
  - Prisma 客户端：全局单例 + 加速扩展
  - 参考路径：[apps/server-express-better-auth/src/plugin/prisma.ts](file://apps/server-express-better-auth/src/plugin/prisma.ts#L1-L10)
  - Prisma Schema：定义 User、Session、Account、Verification 等模型及唯一约束
  - 参考路径：[apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L1-L72)

- 跨域安全策略（trustedOrigins）
  - 字段位置：trustedOrigins
  - 作用：限定可信任的前端源，用于 Cookie 安全、CSRF 防护等
  - 参考路径：[apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L40-L43)

- 初始化与配置校验
  - 入口文件在启动时对 BetterAuth 进行一次会话查询以验证配置有效性
  - 参考路径：[apps/server-express-better-auth/src/index.ts](file://apps/server-express-better-auth/src/index.ts#L15-L24)

章节来源
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L1-L43)
- [apps/server-express-better-auth/src/plugin/prisma.ts](file://apps/server-express-better-auth/src/plugin/prisma.ts#L1-L10)
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L1-L72)
- [apps/server-express-better-auth/.env](file://apps/server-express-better-auth/.env#L17-L22)
- [apps/server-express-better-auth/src/index.ts](file://apps/server-express-better-auth/src/index.ts#L15-L24)

### Prisma Adapter 与 MySQL 映射
- Prisma 客户端初始化：全局单例 + 扩展加速
  - 参考路径：[apps/server-express-better-auth/src/plugin/prisma.ts](file://apps/server-express-better-auth/src/plugin/prisma.ts#L1-L10)
- BetterAuth 数据库适配器：prismaAdapter(prismaClient, { provider: 'mysql' })
  - 参考路径：[apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L37-L40)
- Prisma Schema 模型映射：
  - User：id、name、email、emailVerified、image、createdAt、updatedAt、username、displayUsername、关联 accounts/sessions
  - Session：id、expiresAt、token、ipAddress、userAgent、userId 外键
  - Account：id、accountId、providerId、userId 外键、accessToken、refreshToken、idToken、accessTokenExpiresAt、refreshTokenExpiresAt、scope、password
  - Verification：id、identifier、value、expiresAt
  - 参考路径：[apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L1-L72)

```mermaid
erDiagram
USER {
string id PK
string name
string email
boolean emailVerified
string image
datetime createdAt
datetime updatedAt
string username
string displayUsername
}
SESSION {
string id PK
datetime expiresAt
string token
string ipAddress
string userAgent
string userId FK
}
ACCOUNT {
string id PK
string accountId
string providerId
string userId FK
string accessToken
string refreshToken
string idToken
datetime accessTokenExpiresAt
datetime refreshTokenExpiresAt
string scope
string password
datetime createdAt
datetime updatedAt
}
VERIFICATION {
string id PK
string identifier
string value
datetime expiresAt
datetime createdAt
datetime updatedAt
}
USER ||--o{ SESSION : "has"
USER ||--o{ ACCOUNT : "has"
```

图表来源
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L1-L72)

章节来源
- [apps/server-express-better-auth/src/plugin/prisma.ts](file://apps/server-express-better-auth/src/plugin/prisma.ts#L1-L10)
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L37-L40)
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L1-L72)

### trustedOrigins 跨域安全策略
- 设置位置：auth 配置对象的 trustedOrigins 数组
- 作用：限制受信任的前端源，避免跨站请求伪造与 Cookie 安全问题
- 当前配置：本地开发源
  - 参考路径：[apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L40-L43)
- 建议：
  - 生产环境需明确列出域名与协议
  - 若使用反向代理或 CDN，需考虑 X-Forwarded-Proto/X-Forwarded-Host
  - 与前端 Vite/构建工具的 devServer.origin 保持一致

章节来源
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L40-L43)

### BetterAuth 内部 API 代理机制（toNodeHandler）
- 机制说明：toNodeHandler 将 BetterAuth 的内部路由转换为 Node/Express 可处理的 handler
- 挂载位置：Express 应用中将 /api/auth/* 路由转发给 toNodeHandler
  - 参考路径：[apps/server-express-better-auth/src/index.ts](file://apps/server-express-better-auth/src/index.ts#L27-L35)
- 与前端集成：
  - 前端通过 AuthContext 统一发起 /api/auth/* 请求
  - 支持 cookies 传递（credentials: 'include'），实现会话保持
  - 参考路径：[apps/server-express-better-auth/web/src/contexts/AuthContext.tsx](file://apps/server-express-better-auth/web/src/contexts/AuthContext.tsx#L69-L110)

```mermaid
flowchart TD
Start(["请求进入 /api/auth/*"]) --> Match["Express 路由匹配"]
Match --> Handler["toNodeHandler(auth)"]
Handler --> Dispatch["分发到 BetterAuth 路由处理器"]
Dispatch --> DB["Prisma 读写数据库"]
DB --> Resp["返回响应"]
Resp --> End(["返回给前端"])
```

图表来源
- [apps/server-express-better-auth/src/index.ts](file://apps/server-express-better-auth/src/index.ts#L27-L35)
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L1-L43)

章节来源
- [apps/server-express-better-auth/src/index.ts](file://apps/server-express-better-auth/src/index.ts#L27-L35)
- [apps/server-express-better-auth/web/src/contexts/AuthContext.tsx](file://apps/server-express-better-auth/web/src/contexts/AuthContext.tsx#L69-L110)

### 前端 React 集成要点
- 登录与注册：通过 AuthContext 调用 /api/auth/sign-in/email 与 /api/auth/sign-up/email
  - 参考路径：[apps/server-express-better-auth/web/src/contexts/AuthContext.tsx](file://apps/server-express-better-auth/web/src/contexts/AuthContext.tsx#L93-L143)
- 社交登录：调用 /api/auth/sign-in/social，根据返回 redirect 字段跳转
  - 参考路径：[apps/server-express-better-auth/web/src/contexts/AuthContext.tsx](file://apps/server-express-better-auth/web/src/contexts/AuthContext.tsx#L145-L169)
- 账号绑定/解绑：调用 /api/auth/link-social 与 /api/auth/unlink-account
  - 参考路径：[apps/server-express-better-auth/web/src/contexts/AuthContext.tsx](file://apps/server-express-better-auth/web/src/contexts/AuthContext.tsx#L186-L215)
- 会话检查：调用 /api/auth/get-session
  - 参考路径：[apps/server-express-better-auth/web/src/contexts/AuthContext.tsx](file://apps/server-express-better-auth/web/src/contexts/AuthContext.tsx#L69-L91)

章节来源
- [apps/server-express-better-auth/web/src/contexts/AuthContext.tsx](file://apps/server-express-better-auth/web/src/contexts/AuthContext.tsx#L69-L215)
- [apps/server-express-better-auth/web/src/pages/LoginPage.tsx](file://apps/server-express-better-auth/web/src/pages/LoginPage.tsx#L1-L125)
- [apps/server-express-better-auth/web/src/pages/RegisterPage.tsx](file://apps/server-express-better-auth/web/src/pages/RegisterPage.tsx#L1-L154)
- [apps/server-express-better-auth/web/src/pages/AccountLinkingPage.tsx](file://apps/server-express-better-auth/web/src/pages/AccountLinkingPage.tsx#L1-L126)

### 自定义插件扩展点与配置校验最佳实践
- 插件扩展点
  - 已启用插件：username、openAPI
  - 参考路径：[apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L23-L26)
- 配置校验建议
  - 在启动阶段执行一次会话查询以验证配置有效性
  - 参考路径：[apps/server-express-better-auth/src/index.ts](file://apps/server-express-better-auth/src/index.ts#L15-L24)
  - 确保 .env 中包含所有必需的环境变量（如社交登录凭据、数据库 URL、BetterAuth Secret 等）
  - 参考路径：[apps/server-express-better-auth/.env](file://apps/server-express-better-auth/.env#L1-L23)

章节来源
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L23-L26)
- [apps/server-express-better-auth/src/index.ts](file://apps/server-express-better-auth/src/index.ts#L15-L24)
- [apps/server-express-better-auth/.env](file://apps/server-express-better-auth/.env#L1-L23)

## 依赖关系分析
- 后端依赖
  - better-auth：认证核心
  - @prisma/client 与 prisma：数据库访问与迁移
  - express、cors、helmet、express-rate-limit：Web 服务与安全
  - 参考路径：[apps/server-express-better-auth/package.json](file://apps/server-express-better-auth/package.json#L32-L61)
- 前端依赖
  - @tanstack/react-query、react-router-dom：状态与路由
  - 参考路径：[apps/server-express-better-auth/web/src/App.tsx](file://apps/server-express-better-auth/web/src/App.tsx#L1-L75)

```mermaid
graph LR
P["package.json 依赖"] --> BA["better-auth"]
P --> PRIS["prisma/@prisma/client"]
P --> EXP["express"]
P --> CORS["cors"]
P --> HL["helmet"]
P --> RL["express-rate-limit"]
```

图表来源
- [apps/server-express-better-auth/package.json](file://apps/server-express-better-auth/package.json#L32-L61)

章节来源
- [apps/server-express-better-auth/package.json](file://apps/server-express-better-auth/package.json#L32-L61)

## 性能考量
- Prisma 加速扩展：通过扩展提升查询性能
  - 参考路径：[apps/server-express-better-auth/src/plugin/prisma.ts](file://apps/server-express-better-auth/src/plugin/prisma.ts#L1-L10)
- 速率限制：Express 层面的速率限制中间件
  - 参考路径：[apps/server-express-better-auth/src/index.ts](file://apps/server-express-better-auth/src/index.ts#L1-L70)
- CORS 配置：生产环境建议限制 origin，减少预检开销
  - 参考路径：[apps/server-express-better-auth/src/index.ts](file://apps/server-express-better-auth/src/index.ts#L39-L44)

## 故障排查指南
- 启动失败：BetterAuth 配置校验失败
  - 现象：启动日志输出配置错误
  - 排查：检查 .env 是否完整、BetterAuth 配置是否正确
  - 参考路径：[apps/server-express-better-auth/src/index.ts](file://apps/server-express-better-auth/src/index.ts#L15-L24)
  - 参考路径：[apps/server-express-better-auth/.env](file://apps/server-express-better-auth/.env#L1-L23)

- 社交登录失败
  - 现象：前端提示登录失败或无法跳转
  - 排查：确认社交登录凭据、回调 URL、trustedOrigins 是否匹配
  - 参考路径：[apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L12-L22)
  - 参考路径：[apps/server-express-better-auth/web/src/contexts/AuthContext.tsx](file://apps/server-express-better-auth/web/src/contexts/AuthContext.tsx#L145-L169)

- 账号绑定/解绑异常
  - 现象：绑定/解绑接口报错
  - 排查：确认回调 URL、用户会话、providerId 正确
  - 参考路径：[apps/server-express-better-auth/web/src/contexts/AuthContext.tsx](file://apps/server-express-better-auth/web/src/contexts/AuthContext.tsx#L186-L215)

- 数据库连接问题
  - 现象：Prisma 查询失败或迁移异常
  - 排查：确认 MYSQL_URL、Schema 模型与适配器配置一致
  - 参考路径：[apps/server-express-better-auth/.env](file://apps/server-express-better-auth/.env#L1-L16)
  - 参考路径：[apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L1-L10)
  - 参考路径：[apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L37-L40)

章节来源
- [apps/server-express-better-auth/src/index.ts](file://apps/server-express-better-auth/src/index.ts#L15-L24)
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L12-L22)
- [apps/server-express-better-auth/web/src/contexts/AuthContext.tsx](file://apps/server-express-better-auth/web/src/contexts/AuthContext.tsx#L145-L215)
- [apps/server-express-better-auth/.env](file://apps/server-express-better-auth/.env#L1-L16)
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L1-L10)

## 结论
本项目通过 toNodeHandler 将 BetterAuth 无缝集成到 Express 服务器，并以 AuthContext 统一前端认证交互。配置上充分利用了社交登录、邮箱密码、账户绑定与 OpenAPI 插件能力，配合 Prisma 适配器完成 MySQL 模型映射，同时通过 trustedOrigins 与 CORS 等中间件保障跨域安全。建议在生产环境中严格校验环境变量与可信源配置，并结合速率限制与安全中间件进一步加固。

## 附录
- 环境变量清单（示例）
  - MYSQL_URL：数据库连接字符串
  - BETTER_AUTH_SECRET：BetterAuth 密钥
  - BETTER_AUTH_URL：BetterAuth 基础 URL
  - GITHUB_CLIENT_ID/GITHUB_CLIENT_SECRET：GitHub OAuth 凭证
  - GOOGLE_CLIENT_ID/GOOGLE_CLIENT_SECRET：Google OAuth 凭证
  - 参考路径：[apps/server-express-better-auth/.env](file://apps/server-express-better-auth/.env#L1-L23)