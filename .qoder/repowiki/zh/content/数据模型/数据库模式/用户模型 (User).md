# 用户模型 (User)

<cite>
**本文引用的文件**
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma)
- [apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-49-16.048Z.sql](file://apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-49-16.048Z.sql)
- [apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-59-29.894Z.sql](file://apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-59-29.894Z.sql)
- [apps/server-express-better-auth/web/src/contexts/AuthContext.tsx](file://apps/server-express-better-auth/web/src/contexts/AuthContext.tsx)
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts)
- [apps/server-express/db/prisma/migrations/20250524021739_init_user/migration.sql](file://apps/server-express/db/prisma/migrations/20250524021739_init_user/migration.sql)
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
本文件聚焦于 BetterAuth 体系下的用户模型（User），系统性解析其字段设计、数据类型与约束、时间戳管理、与 Session/Account 的关系，以及在前端 AuthContext 中的状态支撑方式。同时对比传统 Users 表（下划线命名）与当前 Prisma 模型（驼峰命名）的演进差异，并说明 id 从整型自增到字符串 UUID 的迁移原因与分布式系统优势。

## 项目结构
BetterAuth 体系的用户模型由以下部分组成：
- 数据层：Prisma 模型定义与数据库迁移脚本
- 认证后端：BetterAuth 配置与适配器
- 前端：React 上下文（AuthContext）用于用户状态管理

```mermaid
graph TB
subgraph "前端"
AC["AuthContext.tsx<br/>用户状态管理"]
end
subgraph "后端"
BA["better-auth/index.ts<br/>BetterAuth 配置"]
PRISMA["schema.prisma<br/>User/Session/Account 模型"]
end
subgraph "数据库"
MIG1["2025-10-14T02-49-16.048Z.sql<br/>初始表结构"]
MIG2["2025-10-14T02-59-29.894Z.sql<br/>新增 username/displayUsername"]
end
AC --> BA
BA --> PRISMA
PRISMA --> MIG1
PRISMA --> MIG2
```

图表来源
- [apps/server-express-better-auth/web/src/contexts/AuthContext.tsx](file://apps/server-express-better-auth/web/src/contexts/AuthContext.tsx#L1-L326)
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L1-L43)
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L1-L72)
- [apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-49-16.048Z.sql](file://apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-49-16.048Z.sql#L1-L7)
- [apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-59-29.894Z.sql](file://apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-59-29.894Z.sql#L1-L3)

章节来源
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L1-L72)
- [apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-49-16.048Z.sql](file://apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-49-16.048Z.sql#L1-L7)
- [apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-59-29.894Z.sql](file://apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-59-29.894Z.sql#L1-L3)
- [apps/server-express-better-auth/web/src/contexts/AuthContext.tsx](file://apps/server-express-better-auth/web/src/contexts/AuthContext.tsx#L1-L326)
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L1-L43)

## 核心组件
- 用户模型（User）
  - 字段与约束：id、name、email、emailVerified、image、createdAt、updatedAt、username、displayUsername；并包含 email 与 username 的唯一性约束。
  - 关系：与 Session（一对多）、Account（一对多）。
- 会话模型（Session）
  - 字段与约束：id、expiresAt、token、createdAt、updatedAt、ipAddress、userAgent、userId；token 唯一。
  - 关系：与 User 外键关联（级联删除）。
- 账户模型（Account）
  - 字段与约束：id、accountId、providerId、userId；以及可选的令牌与过期时间、范围、密码等。
  - 关系：与 User 外键关联（级联删除）。
- 前端上下文（AuthContext）
  - 提供用户状态、登录/注册/登出、账户绑定/解绑、密码修改、用户信息更新、登录历史查询等能力。

章节来源
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L10-L72)
- [apps/server-express-better-auth/web/src/contexts/AuthContext.tsx](file://apps/server-express-better-auth/web/src/contexts/AuthContext.tsx#L1-L326)

## 架构总览
用户模型在 BetterAuth 体系中的角色与交互如下：

```mermaid
classDiagram
class User {
+string id
+string name
+string email
+boolean emailVerified
+string? image
+string? username
+string? displayUsername
+datetime createdAt
+datetime updatedAt
+Session[] sessions
+Account[] accounts
}
class Session {
+string id
+datetime expiresAt
+string token
+string? ipAddress
+string? userAgent
+datetime createdAt
+datetime updatedAt
+string userId
+User user
}
class Account {
+string id
+string accountId
+string providerId
+string userId
+User user
}
User "1" --> "N" Session : "拥有"
User "1" --> "N" Account : "拥有"
```

图表来源
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L10-L72)

## 详细组件分析

### 字段与数据类型约束
- id
  - 类型：String（UUID）
  - 约束：主键
  - 设计动机：采用 UUID 替代整型自增 ID，便于跨库合并、分布式部署与幂等写入，避免 ID 冲突。
- name
  - 类型：String
  - 约束：非空
  - 用途：用户显示名称或全名。
- email
  - 类型：String
  - 约束：唯一索引（@unique）
  - 用途：登录凭据之一，作为 BetterAuth 默认登录字段。
- emailVerified
  - 类型：Boolean
  - 默认值：false
  - 用途：标识邮箱是否已验证。
- image
  - 类型：String?
  - 约束：可空
  - 用途：头像或图片 URL。
- createdAt / updatedAt
  - 类型：DateTime
  - 约束：createdAt 默认当前时间；updatedAt 在更新时自动更新。
  - 用途：审计与排序。
- username
  - 类型：String?
  - 约束：唯一索引（@unique）
  - 用途：可选的用户名，用于更友好的展示与检索。
- displayUsername
  - 类型：String?
  - 约束：可空
  - 用途：展示用用户名，可与 username 不同。
- 关系
  - sessions：User 与 Session 为 1:N
  - accounts：User 与 Account 为 1:N

章节来源
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L10-L72)
- [apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-49-16.048Z.sql](file://apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-49-16.048Z.sql#L1-L7)
- [apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-59-29.894Z.sql](file://apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-59-29.894Z.sql#L1-L3)

### id 从 Int 自增到 String UUID 的演进与分布式优势
- 历史对比
  - 传统 Users 表（旧方案）：id 使用整型自增，字段命名采用下划线风格（如 created_at、update_at）。
  - 当前 BetterAuth 方案：id 使用 String（UUID），字段命名采用驼峰风格（createdAt、updatedAt），并引入 username 与 displayUsername。
- 迁移原因
  - 分布式一致性：UUID 保证全局唯一，避免跨实例/跨库合并时的 ID 冲突。
  - 幂等写入：UUID 可在不同节点重复生成而不冲突，适合分布式注册与导入场景。
  - 可观测性：UUID 更利于日志追踪与审计。
- 对比迁移脚本
  - 初始表结构中，id 为 varchar(36)，email 为唯一，createdAt/updatedAt 为 timestamp(3)。
  - 后续迁移添加 username 唯一索引与 displayUsername 文本字段。

章节来源
- [apps/server-express/db/prisma/migrations/20250524021739_init_user/migration.sql](file://apps/server-express/db/prisma/migrations/20250524021739_init_user/migration.sql#L1-L32)
- [apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-49-16.048Z.sql](file://apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-49-16.048Z.sql#L1-L7)
- [apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-59-29.894Z.sql](file://apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-59-29.894Z.sql#L1-L3)

### username 与 displayUsername 的区别与使用场景
- username
  - 唯一索引，适合用于登录、搜索与外部引用。
- displayUsername
  - 可空，适合展示用昵称，允许与 username 不一致，便于隐私与个性化展示。
- 实践建议
  - 登录凭据优先使用 email（BetterAuth 默认），username 作为可选补充。
  - 展示层优先使用 displayUsername，若为空则回退到 username 或 name。

章节来源
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L10-L72)
- [apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-59-29.894Z.sql](file://apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-59-29.894Z.sql#L1-L3)

### 时间戳管理机制（createdAt / updatedAt）
- createdAt
  - 默认值：当前时间（默认 now()）。
- updatedAt
  - 更新行为：通过 Prisma 的 @updatedAt 自动更新。
- 与传统命名规范的演进
  - 旧 Users 表使用下划线命名（如 created_at、update_at）。
  - 新模型采用驼峰命名（createdAt、updatedAt），提升代码一致性与可读性。

章节来源
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L10-L72)
- [apps/server-express/db/prisma/migrations/20250524021739_init_user/migration.sql](file://apps/server-express/db/prisma/migrations/20250524021739_init_user/migration.sql#L1-L32)

### 与 Session、Account 的 1:N 关系
- User 与 Session
  - 关系字段：userId -> User.id
  - 约束：外键，删除时级联删除 Session
- User 与 Account
  - 关系字段：userId -> User.id
  - 约束：外键，删除时级联删除 Account
- 关系图

```mermaid
erDiagram
USER {
string id PK
string name
string email UK
boolean emailVerified
string? image
string? username UK
string? displayUsername
datetime createdAt
datetime updatedAt
}
SESSION {
string id PK
datetime expiresAt
string token UK
string? ipAddress
string? userAgent
datetime createdAt
datetime updatedAt
string userId FK
}
ACCOUNT {
string id PK
string accountId
string providerId
string userId FK
}
USER ||--o{ SESSION : "拥有"
USER ||--o{ ACCOUNT : "拥有"
```

图表来源
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L10-L72)

章节来源
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L10-L72)

### 唯一性校验与 @@unique 索引
- email 唯一
  - 通过 @@unique([email]) 确保邮箱唯一，防止重复注册。
- username 唯一
  - 通过 @@unique([username]) 确保用户名唯一，便于登录与检索。
- 前端与后端协同
  - 前端 AuthContext 提供注册、登录、更新用户信息等接口，后端通过 Prisma 模型与数据库索引保障唯一性。

章节来源
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L23-L25)

### 前端状态管理与 User 模型支撑
- AuthContext.tsx
  - 用户状态：user（包含 id、name、email、emailVerified、createdAt）。
  - 登录/注册：调用后端 /api/auth/* 接口，成功后设置 user。
  - 用户信息更新：调用 /api/auth/update-user，随后刷新会话状态。
  - 社交登录/账户绑定：通过 /api/auth/sign-in/social、/api/auth/link-social 等接口完成。
- 与 Session/Account 的关系
  - User 与 Session/Account 的 1:N 关系由 Prisma 模型定义，前端通过后端接口间接体现这些关系的存在与维护。

```mermaid
sequenceDiagram
participant UI as "前端界面"
participant Ctx as "AuthContext"
participant API as "后端接口"
participant DB as "数据库(User/Session/Account)"
UI->>Ctx : "点击登录/注册"
Ctx->>API : "发起登录/注册请求"
API->>DB : "校验唯一性/创建用户/生成会话"
DB-->>API : "返回用户与会话信息"
API-->>Ctx : "返回 { user, ... }"
Ctx->>Ctx : "设置 user 状态"
Ctx-->>UI : "渲染用户信息/路由跳转"
```

图表来源
- [apps/server-express-better-auth/web/src/contexts/AuthContext.tsx](file://apps/server-express-better-auth/web/src/contexts/AuthContext.tsx#L93-L143)
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L10-L72)

章节来源
- [apps/server-express-better-auth/web/src/contexts/AuthContext.tsx](file://apps/server-express-better-auth/web/src/contexts/AuthContext.tsx#L1-L326)

## 依赖分析
- 模型依赖
  - User 依赖 Session 与 Account 的外键关系。
  - Session 与 Account 依赖 User 的主键。
- 后端依赖
  - BetterAuth 配置启用 username 插件与 OpenAPI 插件，并通过 Prisma 适配器连接 MySQL。
- 前端依赖
  - AuthContext 依赖后端认证接口，返回的 user 结构与 Prisma 模型保持一致。

```mermaid
graph LR
PRISMA["schema.prisma"] --> USER["User 模型"]
PRISMA --> SESSION["Session 模型"]
PRISMA --> ACCOUNT["Account 模型"]
BA["better-auth/index.ts"] --> PRISMA
AC["AuthContext.tsx"] --> BA
```

图表来源
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L10-L72)
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L1-L43)
- [apps/server-express-better-auth/web/src/contexts/AuthContext.tsx](file://apps/server-express-better-auth/web/src/contexts/AuthContext.tsx#L1-L326)

章节来源
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L10-L72)
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L1-L43)
- [apps/server-express-better-auth/web/src/contexts/AuthContext.tsx](file://apps/server-express-better-auth/web/src/contexts/AuthContext.tsx#L1-L326)

## 性能考虑
- UUID 选择
  - 优点：全局唯一、跨库合并友好、减少热点写入冲突。
  - 注意：索引大小与顺序写入可能略逊于自增整数，但可通过合适的索引策略与分片策略平衡。
- 唯一索引
  - email 与 username 的唯一性索引确保插入与更新时的快速冲突检测。
- 时间戳
  - createdAt/updatedAt 的自动维护简化了业务逻辑，减少冗余字段与更新开销。

## 故障排查指南
- 唯一性冲突
  - 现象：注册/更新时提示邮箱或用户名已存在。
  - 排查：检查 email 与 username 是否已在数据库中存在；确认前端输入是否符合唯一性要求。
- 登录凭据不匹配
  - 现象：登录失败。
  - 排查：确认登录字段（email）是否正确；检查 BetterAuth 配置与插件是否启用。
- 会话状态异常
  - 现象：登录后 user 为空或状态未更新。
  - 排查：检查 /api/auth/get-session 与 /api/auth/sign-in/email 返回的数据结构；确认 cookies 传递与 CORS 设置。

章节来源
- [apps/server-express-better-auth/web/src/contexts/AuthContext.tsx](file://apps/server-express-better-auth/web/src/contexts/AuthContext.tsx#L69-L110)
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L23-L25)

## 结论
BetterAuth 体系下的用户模型以 UUID 为主键、驼峰命名、清晰的关系与唯一性约束为核心特征，既满足现代分布式系统的需求，又通过 Prisma 与前端上下文形成完整的用户状态管理闭环。username 与 displayUsername 的分离提升了灵活性，而 email 与 username 的唯一性索引确保了注册与登录的可靠性。

## 附录
- 字段对照与命名演进
  - 旧 Users 表：id、username、email、is_active、profile_picture_url、bio、settings、created_at、update_at
  - 新 User 模型：id、username、email、emailVerified、image、createdAt、updatedAt、displayUsername
- 相关迁移脚本
  - 初始表结构与唯一索引
  - 添加 username 与 displayUsername 的后续迁移

章节来源
- [apps/server-express/db/prisma/migrations/20250524021739_init_user/migration.sql](file://apps/server-express/db/prisma/migrations/20250524021739_init_user/migration.sql#L1-L32)
- [apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-49-16.048Z.sql](file://apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-49-16.048Z.sql#L1-L7)
- [apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-59-29.894Z.sql](file://apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-59-29.894Z.sql#L1-L3)