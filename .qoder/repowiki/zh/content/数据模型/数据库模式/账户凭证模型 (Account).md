# 账户凭证模型 (Account)

<cite>
**本文引用的文件**
- [apps/server-express/db/prisma/schema.prisma](file://apps/server-express/db/prisma/schema.prisma)
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma)
- [apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-49-16.048Z.sql](file://apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-49-16.048Z.sql)
- [apps/server-express-better-auth/db/prisma/migrations/20251014032921_add_auth_models/migration.sql](file://apps/server-express-better-auth/db/prisma/migrations/20251014032921_add_auth_models/migration.sql)
- [apps/server-express/src/service/auth/stragety-pwd.ts](file://apps/server-express/src/service/auth/stragety-pwd.ts)
- [apps/server-express/src/service/auth/index.ts](file://apps/server-express/src/service/auth/index.ts)
- [apps/server-express/src/plugin/passport.ts](file://apps/server-express/src/plugin/passport.ts)
- [apps/server-express/src/utils/common.ts](file://apps/server-express/src/utils/common.ts)
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts)
- [apps/server-express-better-auth/src/index.ts](file://apps/server-express-better-auth/src/index.ts)
- [apps/server-express-better-auth/web/src/contexts/AuthContext.tsx](file://apps/server-express-better-auth/web/src/contexts/AuthContext.tsx)
- [apps/server-express-better-auth/web/src/pages/AccountLinkingPage.tsx](file://apps/server-express-better-auth/web/src/pages/AccountLinkingPage.tsx)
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
本文件系统性阐述账户凭证模型（Account）的设计理念与实现要点，重点围绕以下目标：
- 解析 accountId、providerId 字段如何统一支持 GitHub、Google 等 OAuth2.0 提供商的集成；
- 说明 accessToken、refreshToken 及其过期时间字段在第三方登录授权中的作用机制；
- 描述 password 字段在本地密码登录中的加密存储策略（结合本地策略中的哈希逻辑）；
- 阐明 Account 与 User 的外键关联方式；
- 讨论 scope 字段在未来权限扩展中的潜在用途；
- 对比旧版 UsersIdentities 表，突出 Account 在多提供商支持、令牌管理标准化方面的改进。

## 项目结构
本仓库包含两套认证实现方案：
- 传统 Express + Passport + Prisma 的本地密码登录与邮件验证码登录；
- 基于 Better Auth 的现代化认证体系，内置 OAuth2 社交登录、账户绑定与会话管理。

```mermaid
graph TB
subgraph "传统认证Express + Passport"
A1["apps/server-express/db/prisma/schema.prisma<br/>定义 Users / UsersIdentities"]
A2["apps/server-express/src/service/auth/stragety-pwd.ts<br/>本地密码策略"]
A3["apps/server-express/src/service/auth/index.ts<br/>登录/注册入口"]
A4["apps/server-express/src/plugin/passport.ts<br/>序列化/反序列化"]
A5["apps/server-express/src/utils/common.ts<br/>PBKDF2/签发JWT"]
end
subgraph "Better Auth 认证"
B1["apps/server-express-better-auth/db/prisma/schema.prisma<br/>定义 User / Account / Session"]
B2["apps/server-express-better-auth/src/plugin/better-auth/index.ts<br/>配置社交提供商与插件"]
B3["apps/server-express-better-auth/src/index.ts<br/>挂载 /api/auth/* 处理器"]
B4["apps/server-express-better-auth/web/src/contexts/AuthContext.tsx<br/>前端调用 Better Auth API"]
B5["apps/server-express-better-auth/web/src/pages/AccountLinkingPage.tsx<br/>账户绑定页面"]
end
A1 --> A2 --> A3 --> A4 --> A5
B1 --> B2 --> B3 --> B4 --> B5
```

图表来源
- [apps/server-express/db/prisma/schema.prisma](file://apps/server-express/db/prisma/schema.prisma#L1-L35)
- [apps/server-express/src/service/auth/stragety-pwd.ts](file://apps/server-express/src/service/auth/stragety-pwd.ts#L1-L44)
- [apps/server-express/src/service/auth/index.ts](file://apps/server-express/src/service/auth/index.ts#L1-L106)
- [apps/server-express/src/plugin/passport.ts](file://apps/server-express/src/plugin/passport.ts#L1-L34)
- [apps/server-express/src/utils/common.ts](file://apps/server-express/src/utils/common.ts#L1-L58)
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L1-L72)
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L1-L43)
- [apps/server-express-better-auth/src/index.ts](file://apps/server-express-better-auth/src/index.ts#L1-L70)
- [apps/server-express-better-auth/web/src/contexts/AuthContext.tsx](file://apps/server-express-better-auth/web/src/contexts/AuthContext.tsx#L1-L326)
- [apps/server-express-better-auth/web/src/pages/AccountLinkingPage.tsx](file://apps/server-express-better-auth/web/src/pages/AccountLinkingPage.tsx#L1-L126)

章节来源
- [apps/server-express/db/prisma/schema.prisma](file://apps/server-express/db/prisma/schema.prisma#L1-L35)
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L1-L72)

## 核心组件
- Account 模型（Prisma）：统一承载第三方账户标识、提供商标识、访问令牌、刷新令牌、过期时间、范围与本地密码等字段；通过外键关联 User。
- 本地密码策略（Passport Local）：基于 PBKDF2 的盐值加盐哈希验证，与 UsersIdentities 中的 salt/password_hash 对应。
- Better Auth：提供社交登录、账户绑定、会话管理、OpenAPI 文档等能力，内部使用 Account/Session/User 模型。

章节来源
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L43-L60)
- [apps/server-express/src/service/auth/stragety-pwd.ts](file://apps/server-express/src/service/auth/stragety-pwd.ts#L1-L44)
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L1-L43)

## 架构总览
下图展示 Account 与 User 的关系，以及 Better Auth 如何通过 Prisma 适配器使用该模型。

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
USER ||--o{ ACCOUNT : "拥有多个账户凭证"
```

图表来源
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L10-L60)
- [apps/server-express-better-auth/db/prisma/migrations/20251014032921_add_auth_models/migration.sql](file://apps/server-express-better-auth/db/prisma/migrations/20251014032921_add_auth_models/migration.sql#L34-L68)

章节来源
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L10-L60)
- [apps/server-express-better-auth/db/prisma/migrations/20251014032921_add_auth_models/migration.sql](file://apps/server-express-better-auth/db/prisma/migrations/20251014032921_add_auth_models/migration.sql#L34-L68)

## 详细组件分析

### Account 模型字段与职责
- accountId：第三方提供商返回的用户唯一标识，用于区分不同提供商下的同一用户。
- providerId：提供商名称（如 github、google），用于标识是哪个 OAuth2.0 提供商。
- accessToken / refreshToken / idToken：第三方授权令牌及可选的 ID Token；refreshToken 用于刷新访问令牌。
- accessTokenExpiresAt / refreshTokenExpiresAt：令牌过期时间，便于自动刷新与失效处理。
- scope：授权范围字符串，可用于未来细粒度权限控制与动态授权。
- password：本地密码登录场景下的加密存储字段，配合本地策略使用。
- userId：外键关联 User，建立“一个用户可绑定多个第三方账户”的关系。

章节来源
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L43-L60)

### 与 User 的外键关联
- Account.userId 外键指向 User.id，删除级联（onDelete: Cascade），确保用户删除时清理其所有账户凭证。
- User.accounts 为一对多关系，便于查询某用户的全部第三方账户。

章节来源
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L10-L26)
- [apps/server-express-better-auth/db/prisma/migrations/20251014032921_add_auth_models/migration.sql](file://apps/server-express-better-auth/db/prisma/migrations/20251014032921_add_auth_models/migration.sql#L64-L68)

### OAuth2.0 提供商集成（GitHub、Google）
- Better Auth 在配置中启用 github/google 社交提供商，并读取环境变量中的客户端 ID/Secret。
- 前端通过调用 /api/auth/sign-in/social 初始化授权流程，成功后重定向回回调地址。
- Account.providerId 用于记录具体提供商；providerId 与 providerName 一致，便于统一识别。

章节来源
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L12-L22)
- [apps/server-express-better-auth/web/src/contexts/AuthContext.tsx](file://apps/server-express-better-auth/web/src/contexts/AuthContext.tsx#L145-L169)
- [apps/server-express-better-auth/web/src/pages/AccountLinkingPage.tsx](file://apps/server-express-better-auth/web/src/pages/AccountLinkingPage.tsx#L1-L126)

### 令牌管理与过期处理
- 访问令牌与刷新令牌分别存储于 accessToken、refreshToken，并以 accessTokenExpiresAt、refreshTokenExpiresAt 记录过期时间。
- 建议在刷新前检查过期时间，若即将过期则主动刷新；对过期的令牌进行安全回收。
- idToken 用于 OIDC 场景的身份声明，可与 accessToken 协同使用。

章节来源
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L43-L60)

### 本地密码登录与加密存储
- 本地策略通过 Passport Local 从数据库检索用户与对应的 UsersIdentities 条目，使用 PBKDF2 进行哈希校验。
- 注册时生成随机盐（salt），对明文密码进行 PBKDF2 哈希，将 salt 与 password_hash 存储在 UsersIdentities。
- 登录时将输入密码与存储的 salt 执行相同哈希算法，比较结果决定认证是否通过。

```mermaid
flowchart TD
Start(["开始：本地登录"]) --> LoadUser["按用户名查询用户"]
LoadUser --> HasIdentity{"是否存在 provider=password 的条目？"}
HasIdentity --> |否| Fail["认证失败：凭据不存在"]
HasIdentity --> |是| HashPwd["使用存储的 salt 对输入密码执行 PBKDF2 哈希"]
HashPwd --> Compare{"哈希结果是否匹配？"}
Compare --> |否| Fail
Compare --> |是| Success["认证成功：返回用户对象"]
```

图表来源
- [apps/server-express/src/service/auth/stragety-pwd.ts](file://apps/server-express/src/service/auth/stragety-pwd.ts#L14-L43)
- [apps/server-express/src/service/auth/index.ts](file://apps/server-express/src/service/auth/index.ts#L82-L106)
- [apps/server-express/src/utils/common.ts](file://apps/server-express/src/utils/common.ts#L12-L30)

章节来源
- [apps/server-express/src/service/auth/stragety-pwd.ts](file://apps/server-express/src/service/auth/stragety-pwd.ts#L1-L44)
- [apps/server-express/src/service/auth/index.ts](file://apps/server-express/src/service/auth/index.ts#L1-L106)
- [apps/server-express/src/utils/common.ts](file://apps/server-express/src/utils/common.ts#L1-L58)

### 与旧版 UsersIdentities 的对比
- 字段标准化：UsersIdentities 同时承载第三方令牌与本地密码；Account 将第三方令牌与本地密码分离，结构更清晰。
- 关系规范化：UsersIdentities 仅记录 user_id；Account 通过 userId 外键直接关联 User，关系更明确。
- 多提供商支持：UsersIdentities 使用 provider 字段区分来源；Account 使用 providerId 字段，语义更明确，便于扩展更多提供商。
- 令牌管理：UsersIdentities 有 access_token、refresh_token、expires_at；Account 采用 accessToken、refreshToken、accessTokenExpiresAt、refreshTokenExpiresAt，命名更直观。
- 本地密码：UsersIdentities 保存 salt 与 password_hash；Account 保存 password（本地密码场景），策略上仍可沿用 PBKDF2 哈希思路。

章节来源
- [apps/server-express/db/prisma/schema.prisma](file://apps/server-express/db/prisma/schema.prisma#L23-L34)
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L43-L60)

### 前端账户绑定与社交登录流程
- 前端通过 /api/auth/link-social 发起绑定，成功后跳转至提供商授权页面，授权完成后回到回调页。
- 前端通过 /api/auth/list-accounts 获取当前已绑定的提供商列表。
- Better Auth 配置允许不同邮箱绑定同一用户，支持账户链接。

```mermaid
sequenceDiagram
participant FE as "前端页面"
participant API as "/api/auth/*"
participant BA as "Better Auth"
participant Prov as "OAuth2 提供商"
FE->>API : POST /api/auth/link-social {provider, callbackURL}
API->>BA : 转发请求
BA-->>FE : 返回 {redirect, url}
FE->>Prov : 浏览器重定向到提供商授权页
Prov-->>FE : 授权完成并回调到 callbackURL
FE->>API : GET /api/auth/list-accounts
API->>BA : 查询已绑定账户
BA-->>FE : 返回账户列表
```

图表来源
- [apps/server-express-better-auth/web/src/contexts/AuthContext.tsx](file://apps/server-express-better-auth/web/src/contexts/AuthContext.tsx#L172-L215)
- [apps/server-express-better-auth/web/src/pages/AccountLinkingPage.tsx](file://apps/server-express-better-auth/web/src/pages/AccountLinkingPage.tsx#L1-L126)
- [apps/server-express-better-auth/src/index.ts](file://apps/server-express-better-auth/src/index.ts#L26-L35)
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L1-L43)

章节来源
- [apps/server-express-better-auth/web/src/contexts/AuthContext.tsx](file://apps/server-express-better-auth/web/src/contexts/AuthContext.tsx#L1-L326)
- [apps/server-express-better-auth/web/src/pages/AccountLinkingPage.tsx](file://apps/server-express-better-auth/web/src/pages/AccountLinkingPage.tsx#L1-L126)
- [apps/server-express-better-auth/src/index.ts](file://apps/server-express-better-auth/src/index.ts#L1-L70)
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L1-L43)

## 依赖关系分析
- Account 依赖 User：通过 userId 外键建立一对一/多对一关系，删除级联。
- Better Auth 依赖 Prisma Adapter：通过 prismaAdapter 将 Prisma 模型映射为 Better Auth 的数据层。
- 前端依赖 Better Auth API：通过 /api/auth/* 完成登录、绑定、解绑、会话查询等操作。

```mermaid
graph LR
U["User 模型"] <-- "userId 外键" --> A["Account 模型"]
P["Prisma Adapter"] --> A
BA["Better Auth"] --> P
FE["前端页面"] --> BA
```

图表来源
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L10-L60)
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L36-L40)
- [apps/server-express-better-auth/src/index.ts](file://apps/server-express-better-auth/src/index.ts#L26-L35)
- [apps/server-express-better-auth/web/src/contexts/AuthContext.tsx](file://apps/server-express-better-auth/web/src/contexts/AuthContext.tsx#L145-L215)

章节来源
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L10-L60)
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L36-L40)
- [apps/server-express-better-auth/src/index.ts](file://apps/server-express-better-auth/src/index.ts#L26-L35)
- [apps/server-express-better-auth/web/src/contexts/AuthContext.tsx](file://apps/server-express-better-auth/web/src/contexts/AuthContext.tsx#L145-L215)

## 性能考量
- 令牌过期检查：建议在访问受保护资源前检查 accessTokenExpiresAt，避免频繁刷新导致的网络开销。
- 缓存策略：用户会话与用户信息可在服务端缓存，减少数据库查询压力（参考 Passport 序列化/反序列化中的缓存示例）。
- PBKDF2 参数：PBKDF2 迭代次数与哈希长度已固定，建议保持稳定以平衡安全性与性能。
- 数据库索引：为 providerId、accountId 建立组合索引可提升第三方登录查询效率。

[本节为通用指导，不直接分析具体文件]

## 故障排查指南
- 本地登录失败：确认 UsersIdentities 中是否存在 provider=password 的条目；检查 salt 与 password_hash 是否正确；核对输入密码是否与存储哈希匹配。
- 社交登录无响应：检查 /api/auth/* 是否被正确挂载；确认 Better Auth 配置中的 clientId/Secret 是否正确；查看浏览器重定向回调 URL 是否与配置一致。
- 账户绑定失败：确认前端调用 /api/auth/link-social 成功并获得 redirect；检查回调页是否能正确列出已绑定账户；必要时尝试重新绑定。
- 会话异常：检查 CORS 配置与 Cookie 设置；确认信任代理设置（trust proxy）正确；查看 Better Auth 日志输出。

章节来源
- [apps/server-express/src/service/auth/stragety-pwd.ts](file://apps/server-express/src/service/auth/stragety-pwd.ts#L1-L44)
- [apps/server-express-better-auth/src/index.ts](file://apps/server-express-better-auth/src/index.ts#L26-L35)
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L12-L22)
- [apps/server-express-better-auth/web/src/contexts/AuthContext.tsx](file://apps/server-express-better-auth/web/src/contexts/AuthContext.tsx#L172-L215)

## 结论
Account 模型通过标准化的字段设计与外键关系，实现了对多提供商 OAuth2.0 的统一支持，并在令牌管理、权限扩展（scope）与本地密码存储方面提供了清晰的实现路径。相较旧版 UsersIdentities，Account 更强调“第三方凭证”与“本地凭证”的分离，使系统在可维护性与扩展性上具备明显优势。结合 Better Auth 的账户绑定与社交登录能力，整体认证体系更加健壮与易用。

[本节为总结性内容，不直接分析具体文件]

## 附录
- 数据库迁移参考：Account 表创建与外键约束定义。
- 前端交互参考：账户绑定页面与登录历史接口调用。

章节来源
- [apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-49-16.048Z.sql](file://apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-49-16.048Z.sql#L1-L7)
- [apps/server-express-better-auth/db/prisma/migrations/20251014032921_add_auth_models/migration.sql](file://apps/server-express-better-auth/db/prisma/migrations/20251014032921_add_auth_models/migration.sql#L34-L68)
- [apps/server-express-better-auth/web/src/pages/AccountLinkingPage.tsx](file://apps/server-express-better-auth/web/src/pages/AccountLinkingPage.tsx#L1-L126)