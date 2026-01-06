# 会话模型 (Session)

<cite>
**本文引用的文件**
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma)
- [apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-49-16.048Z.sql](file://apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-49-16.048Z.sql)
- [apps/server-express-better-auth/db/prisma/migrations/20251014032921_add_auth_models/migration.sql](file://apps/server-express-better-auth/db/prisma/migrations/20251014032921_add_auth_models/migration.sql)
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts)
- [apps/server-express-better-auth/src/index.ts](file://apps/server-express-better-auth/src/index.ts)
- [apps/server-express-better-auth/web/src/contexts/AuthContext.tsx](file://apps/server-express-better-auth/web/src/contexts/AuthContext.tsx)
- [apps/server-express-better-auth/src/plugin/prisma.ts](file://apps/server-express-better-auth/src/plugin/prisma.ts)
</cite>

## 目录
1. [简介](#简介)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [详细组件分析](#详细组件分析)
6. [依赖分析](#依赖分析)
7. [性能考虑](#性能考虑)
8. [故障排查指南](#故障排查指南)
9. [结论](#结论)
10. [附录](#附录)

## 简介
本文件聚焦于认证系统中的会话模型（Session），系统化阐述其在用户登录态管理中的关键作用：通过 token、expiresAt、ipAddress、userAgent 等安全相关字段，实现会话的创建、验证与过期处理；明确 Session 与 User 的多对一关系及 ON DELETE CASCADE 外键约束，确保用户删除时自动清理其会话；强调 token 唯一性约束在防会话冲突中的价值；说明 createdAt/updatedAt 时间戳在审计与生命周期管理中的应用；并结合 BetterAuth 配置与前端调用，给出基于 Prisma 的查询示例与安全最佳实践建议。

## 项目结构
会话模型位于 BetterAuth 示例后端工程的数据层，采用 Prisma 管理 MySQL 数据库，迁移脚本定义了 User、Session、Account、Verification 等核心表及其约束。BetterAuth 作为认证核心，通过 Express 中间件接管 /api/auth/* 路由，负责会话的签发、校验与清理。

```mermaid
graph TB
subgraph "后端"
A["Express 应用<br/>/api/auth/* 路由"]
B["BetterAuth 核心<br/>认证与会话管理"]
C["Prisma 客户端<br/>数据库访问"]
end
subgraph "数据库"
U["User 表"]
S["Session 表"]
AC["Account 表"]
V["Verification 表"]
end
A --> B
B --> C
C --> U
C --> S
C --> AC
C --> V
S --- U
```

图表来源
- [apps/server-express-better-auth/src/index.ts](file://apps/server-express-better-auth/src/index.ts#L1-L70)
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L1-L43)
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L1-L72)

章节来源
- [apps/server-express-better-auth/src/index.ts](file://apps/server-express-better-auth/src/index.ts#L1-L70)
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L1-L72)

## 核心组件
- 用户（User）：存储用户基本信息，与 Session 建立一对多关系，支持 username、displayUsername 等扩展字段。
- 会话（Session）：存储用户登录态，包含：
  - token：会话标识符，唯一性约束，防止冲突
  - expiresAt：会话过期时间，用于过期判定
  - ipAddress、userAgent：安全上下文，可用于会话绑定与审计
  - createdAt、updatedAt：审计与生命周期管理
  - userId：指向 User 的外键，ON DELETE CASCADE 确保用户删除时自动清理会话
- 账户（Account）：第三方账号与凭证，与 User 多对一，外键同样支持级联删除
- 验证（Verification）：验证码记录，用于邮箱/手机号等验证流程

章节来源
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L10-L41)
- [apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-49-16.048Z.sql](file://apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-49-16.048Z.sql#L1-L7)
- [apps/server-express-better-auth/db/prisma/migrations/20251014032921_add_auth_models/migration.sql](file://apps/server-express-better-auth/db/prisma/migrations/20251014032921_add_auth_models/migration.sql#L1-L68)

## 架构总览
BetterAuth 通过 toNodeHandler 将认证逻辑注入到 Express，统一处理登录、登出、会话校验等请求。前端通过 /api/auth/* 发起会话检查与登录操作，后端将请求交由 BetterAuth 处理，同时 Prisma 负责持久化与查询。

```mermaid
sequenceDiagram
participant FE as "前端应用"
participant BE as "Express 应用"
participant BA as "BetterAuth"
participant PR as "Prisma 客户端"
participant DB as "MySQL 数据库"
FE->>BE : "GET /api/auth/get-session"
BE->>BA : "toNodeHandler(req,res)"
BA->>PR : "查询 Session(token/过期/绑定信息)"
PR->>DB : "执行 SQL 查询"
DB-->>PR : "返回会话记录"
PR-->>BA : "会话数据"
BA-->>BE : "认证结果"
BE-->>FE : "返回用户信息或未认证"
```

图表来源
- [apps/server-express-better-auth/src/index.ts](file://apps/server-express-better-auth/src/index.ts#L1-L70)
- [apps/server-express-better-auth/web/src/contexts/AuthContext.tsx](file://apps/server-express-better-auth/web/src/contexts/AuthContext.tsx#L53-L134)
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L1-L43)

## 详细组件分析

### 数据模型设计与关系
- 多对一关系：Session.userId -> User.id，ON DELETE CASCADE，确保用户被删除时，其所有会话自动清理，避免悬挂会话。
- 唯一性约束：Session.token 唯一，防止重复会话令牌导致的冲突与并发问题。
- 审计字段：createdAt/updatedAt 便于审计与生命周期管理，支持统计活跃会话、清理过期会话等任务。
- 安全字段：ipAddress、userAgent 记录会话创建时的网络与浏览器环境，为后续会话绑定与风控提供依据。

```mermaid
erDiagram
USER {
string id PK
text name
string email UK
boolean emailVerified
text image
datetime createdAt
datetime updatedAt
string username UK
text displayUsername
}
SESSION {
string id PK
datetime expiresAt
string token UK
datetime createdAt
datetime updatedAt
text ipAddress
text userAgent
string userId FK
}
ACCOUNT {
string id PK
text accountId
text providerId
string userId FK
text accessToken
text refreshToken
text idToken
datetime accessTokenExpiresAt
datetime refreshTokenExpiresAt
text scope
text password
datetime createdAt
datetime updatedAt
}
VERIFICATION {
string id PK
text identifier
text value
datetime expiresAt
datetime createdAt
datetime updatedAt
}
USER ||--o{ SESSION : "拥有多个会话"
USER ||--o{ ACCOUNT : "拥有多个账户"
```

图表来源
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L10-L71)
- [apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-49-16.048Z.sql](file://apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-49-16.048Z.sql#L1-L7)
- [apps/server-express-better-auth/db/prisma/migrations/20251014032921_add_auth_models/migration.sql](file://apps/server-express-better-auth/db/prisma/migrations/20251014032921_add_auth_models/migration.sql#L1-L68)

章节来源
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L10-L41)
- [apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-49-16.048Z.sql](file://apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-49-16.048Z.sql#L1-L7)
- [apps/server-express-better-auth/db/prisma/migrations/20251014032921_add_auth_models/migration.sql](file://apps/server-express-better-auth/db/prisma/migrations/20251014032921_add_auth_models/migration.sql#L1-L68)

### 会话生命周期与安全字段
- token：全局唯一，作为会话标识，用于请求携带与服务端校验。
- expiresAt：会话过期时间，服务端应在此时间点后拒绝该会话。
- ipAddress、userAgent：记录会话创建时的来源与环境，可作为后续绑定策略的基础。
- createdAt/updatedAt：用于审计与运维，支持统计与清理任务。

章节来源
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L28-L41)
- [apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-49-16.048Z.sql](file://apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-49-16.048Z.sql#L1-L7)

### 与 BetterAuth 的集成
- BetterAuth 通过 toNodeHandler 统一处理 /api/auth/* 请求，内部完成会话签发、校验与清理。
- Express 层设置信任代理以正确解析客户端真实 IP，配合 Session.ipAddress 字段用于绑定与审计。
- Prisma 客户端通过 prismaAdapter 与数据库交互，BetterAuth 配置指定数据库适配器与提供方。

```mermaid
sequenceDiagram
participant FE as "前端应用"
participant EX as "Express 应用"
participant BA as "BetterAuth"
participant AD as "Prisma 适配器"
participant DB as "MySQL"
FE->>EX : "POST /api/auth/sign-in/email"
EX->>BA : "toNodeHandler(req,res)"
BA->>AD : "写入/读取 Session 记录"
AD->>DB : "INSERT/SELECT/UPDATE"
DB-->>AD : "返回结果"
AD-->>BA : "会话数据"
BA-->>EX : "响应"
EX-->>FE : "返回用户与会话信息"
```

图表来源
- [apps/server-express-better-auth/src/index.ts](file://apps/server-express-better-auth/src/index.ts#L1-L70)
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L1-L43)
- [apps/server-express-better-auth/src/plugin/prisma.ts](file://apps/server-express-better-auth/src/plugin/prisma.ts#L1-L10)

章节来源
- [apps/server-express-better-auth/src/index.ts](file://apps/server-express-better-auth/src/index.ts#L1-L70)
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L1-L43)
- [apps/server-express-better-auth/src/plugin/prisma.ts](file://apps/server-express-better-auth/src/plugin/prisma.ts#L1-L10)

### 前端会话检查流程
前端通过 /api/auth/get-session 检查当前会话有效性，若返回包含用户信息则视为已登录；否则重置为未登录状态。该流程依赖后端 BetterAuth 的会话校验能力。

```mermaid
sequenceDiagram
participant FE as "前端应用"
participant EX as "Express 应用"
participant BA as "BetterAuth"
FE->>EX : "GET /api/auth/get-session"
EX->>BA : "toNodeHandler(req,res)"
BA-->>EX : "返回用户信息或未认证"
EX-->>FE : "返回结果"
```

图表来源
- [apps/server-express-better-auth/web/src/contexts/AuthContext.tsx](file://apps/server-express-better-auth/web/src/contexts/AuthContext.tsx#L53-L134)
- [apps/server-express-better-auth/src/index.ts](file://apps/server-express-better-auth/src/index.ts#L1-L70)

章节来源
- [apps/server-express-better-auth/web/src/contexts/AuthContext.tsx](file://apps/server-express-better-auth/web/src/contexts/AuthContext.tsx#L53-L134)

### 查询示例：按 token 查找有效会话并关联用户
以下为基于 Prisma 的查询思路（不直接展示代码内容）：
- 使用 Prisma 客户端查询 Session 表，筛选 token 等值匹配
- 同时过滤 expiresAt >= 当前时间，确保只返回未过期会话
- 使用 include 或 select 关联 User，获取用户信息
- 可选：按 ipAddress、userAgent 进行绑定校验（如启用绑定策略）

章节来源
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L28-L41)
- [apps/server-express-better-auth/db/prisma/migrations/20251014032921_add_auth_models/migration.sql](file://apps/server-express-better-auth/db/prisma/migrations/20251014032921_add_auth_models/migration.sql#L18-L31)

### 安全性最佳实践
- IP 与 User-Agent 绑定：在会话校验阶段，若启用绑定策略，需比对当前请求的来源与会话记录中的 ipAddress、userAgent，发现异常立即拒绝并清理会话。
- 会话过期策略：服务端在每次请求时检查 expiresAt，过期即拒绝；同时定期清理过期会话，降低泄露风险。
- 唯一性约束：保持 token 唯一，避免并发冲突；生成新会话时确保 token 不重复。
- 审计与日志：利用 createdAt/updatedAt 记录会话生命周期，结合数据库审计与应用日志，追踪异常登录行为。
- CORS 与信任代理：正确配置信任代理以获取真实客户端 IP，避免代理层影响会话绑定与风控判断。

章节来源
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L28-L41)
- [apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-49-16.048Z.sql](file://apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-49-16.048Z.sql#L1-L7)
- [apps/server-express-better-auth/src/index.ts](file://apps/server-express-better-auth/src/index.ts#L1-L70)

## 依赖分析
- 外键与级联：Session.userId -> User.id，ON DELETE CASCADE；Account.userId -> User.id，ON DELETE CASCADE。用户删除时自动清理会话与账户，避免悬挂数据。
- Prisma 适配器：BetterAuth 通过 prismaAdapter 与 Prisma 客户端交互，统一数据访问层。
- Express 中间件：toNodeHandler 将认证请求接入 BetterAuth，CORS、信任代理等中间件保障请求解析与跨域安全。

```mermaid
graph LR
BA["BetterAuth 配置"] --> AD["Prisma 适配器"]
AD --> PR["Prisma 客户端"]
PR --> DB["MySQL 数据库"]
DB --> U["User 表"]
DB --> S["Session 表"]
DB --> AC["Account 表"]
EX["Express 应用"] --> BA
EX --> PR
```

图表来源
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L1-L43)
- [apps/server-express-better-auth/src/plugin/prisma.ts](file://apps/server-express-better-auth/src/plugin/prisma.ts#L1-L10)
- [apps/server-express-better-auth/src/index.ts](file://apps/server-express-better-auth/src/index.ts#L1-L70)

章节来源
- [apps/server-express-better-auth/db/prisma/migrations/20251014032921_add_auth_models/migration.sql](file://apps/server-express-better-auth/db/prisma/migrations/20251014032921_add_auth_models/migration.sql#L64-L68)
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L1-L43)
- [apps/server-express-better-auth/src/index.ts](file://apps/server-express-better-auth/src/index.ts#L1-L70)

## 性能考虑
- 唯一索引与外键：token 唯一索引与 userId 外键索引有助于快速查询与一致性保障。
- 审计字段：createdAt/updatedAt 支持高效统计与清理任务，建议定期维护索引与分区策略。
- 会话清理：建议定时任务清理过期会话，减少无效数据扫描压力。
- 缓存与加速：Prisma 扩展加速可提升查询性能，结合业务热点数据进行缓存优化。

章节来源
- [apps/server-express-better-auth/db/prisma/migrations/20251014032921_add_auth_models/migration.sql](file://apps/server-express-better-auth/db/prisma/migrations/20251014032921_add_auth_models/migration.sql#L1-L68)
- [apps/server-express-better-auth/src/plugin/prisma.ts](file://apps/server-express-better-auth/src/plugin/prisma.ts#L1-L10)

## 故障排查指南
- 会话无法获取：检查 /api/auth/get-session 是否正确调用，确认 cookies 传递与 CORS 配置。
- 登录后仍显示未登录：确认 BetterAuth toNodeHandler 是否正确挂载至 /api/auth/*，并检查信任代理设置。
- 会话冲突或重复：检查 token 唯一性约束是否生效，排查并发创建会话的场景。
- 用户删除后仍有会话：确认 ON DELETE CASCADE 是否生效，检查外键约束与迁移脚本。

章节来源
- [apps/server-express-better-auth/src/index.ts](file://apps/server-express-better-auth/src/index.ts#L1-L70)
- [apps/server-express-better-auth/web/src/contexts/AuthContext.tsx](file://apps/server-express-better-auth/web/src/contexts/AuthContext.tsx#L53-L134)
- [apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-49-16.048Z.sql](file://apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-49-16.048Z.sql#L1-L7)

## 结论
Session 模型通过 token 唯一性、expiresAt 过期控制、ipAddress 与 userAgent 安全上下文，以及 createdAt/updatedAt 审计字段，构建了完整的会话生命周期管理体系。与 User 的多对一关系及 ON DELETE CASCADE 外键约束，确保用户删除时会话自动清理，避免悬挂数据。结合 BetterAuth 的统一认证入口与 Prisma 的数据访问，形成安全、可审计、易维护的会话管理方案。

## 附录
- 数据库迁移与表结构参考路径：
  - [apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-49-16.048Z.sql](file://apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-49-16.048Z.sql#L1-L7)
  - [apps/server-express-better-auth/db/prisma/migrations/20251014032921_add_auth_models/migration.sql](file://apps/server-express-better-auth/db/prisma/migrations/20251014032921_add_auth_models/migration.sql#L1-L68)
- Prisma 模式定义参考路径：
  - [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L10-L41)
- BetterAuth 集成与配置参考路径：
  - [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L1-L43)
  - [apps/server-express-better-auth/src/index.ts](file://apps/server-express-better-auth/src/index.ts#L1-L70)
- 前端会话检查参考路径：
  - [apps/server-express-better-auth/web/src/contexts/AuthContext.tsx](file://apps/server-express-better-auth/web/src/contexts/AuthContext.tsx#L53-L134)