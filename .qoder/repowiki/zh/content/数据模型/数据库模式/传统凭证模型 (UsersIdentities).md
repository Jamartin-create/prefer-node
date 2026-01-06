# 传统凭证模型（UsersIdentities）

<cite>
**本文引用的文件**
- [apps/server-express/db/prisma/schema.prisma](file://apps/server-express/db/prisma/schema.prisma)
- [apps/server-express/db/prisma/migrations/20250524021739_init_user/migration.sql](file://apps/server-express/db/prisma/migrations/20250524021739_init_user/migration.sql)
- [apps/server-express/db/prisma/migrations/20250524085854_add_user_salt/migration.sql](file://apps/server-express/db/prisma/migrations/20250524085854_add_user_salt/migration.sql)
- [apps/server-express/db/prisma/migrations/20250524095637_del_unuse_column/migration.sql](file://apps/server-express/db/prisma/migrations/20250524095637_del_unuse_column/migration.sql)
- [apps/server-express/src/service/auth/stragety-pwd.ts](file://apps/server-express/src/service/auth/stragety-pwd.ts)
- [apps/server-express/src/service/auth/index.ts](file://apps/server-express/src/service/auth/index.ts)
- [apps/server-express/src/utils/common.ts](file://apps/server-express/src/utils/common.ts)
- [apps/server-express/src/plugin/passport.ts](file://apps/server-express/src/plugin/passport.ts)
- [apps/server-express/src/routes/auth.ts](file://apps/server-express/src/routes/auth.ts)
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma)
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
本文件对“传统凭证模型（UsersIdentities）”进行技术剖析，聚焦其在多身份登录场景中的角色与缺陷。重点包括：
- user_id 外键与 Users 表的关联机制；
- provider 字段标识登录方式（如 'local'、'github' 等）；
- access_token 与 refresh_token 在 OAuth2.0 授权流程中的作用；
- salt 与 password_hash 在本地密码加密中的应用（结合策略文件中的 PBKDF2 加密逻辑）；
- 当前模型在过期时间管理（仅 expires_at）、IP/UserAgent 记录与安全审计方面的不足；
- 与 Account 模型的对比：未使用 UUID 导致的可预测性风险，以及缺少统一 token 索引带来的性能瓶颈。

## 项目结构
该仓库包含两套认证实现方案：
- 传统凭证模型（server-express）：采用 Prisma 的 Users 与 UsersIdentities 表，配合 Passport Local 策略与 PBKDF2 密码哈希；
- Better Auth 方案（server-express-better-auth）：采用 Prisma 的 User、Account、Session、Verification 等模型，提供更完善的 OAuth2/OpenID Connect 能力与会话管理。

下图展示与 UsersIdentities 相关的数据库结构与关键文件位置：

```mermaid
graph TB
subgraph "Prisma Schema"
U["Users 表<br/>id, username, email, ..."]
UI["UsersIdentities 表<br/>id, user_id, provider, access_token, refresh_token, expires_at, salt, password_hash, ..."]
end
subgraph "认证服务"
STR["Local 策略<br/>stragety-pwd.ts"]
AUTH["认证入口<br/>auth/index.ts"]
PASS["Passport 配置<br/>plugin/passport.ts"]
ROUTE["登录路由<br/>routes/auth.ts"]
UTIL["工具函数<br/>utils/common.ts"]
end
U <-- "user_id 外键" --> UI
STR --> AUTH
AUTH --> PASS
ROUTE --> AUTH
STR --> UTIL
```

图表来源
- [apps/server-express/db/prisma/schema.prisma](file://apps/server-express/db/prisma/schema.prisma#L11-L34)
- [apps/server-express/src/service/auth/stragety-pwd.ts](file://apps/server-express/src/service/auth/stragety-pwd.ts#L1-L44)
- [apps/server-express/src/service/auth/index.ts](file://apps/server-express/src/service/auth/index.ts#L1-L106)
- [apps/server-express/src/plugin/passport.ts](file://apps/server-express/src/plugin/passport.ts#L1-L35)
- [apps/server-express/src/routes/auth.ts](file://apps/server-express/src/routes/auth.ts#L1-L122)
- [apps/server-express/src/utils/common.ts](file://apps/server-express/src/utils/common.ts#L1-L59)

章节来源
- [apps/server-express/db/prisma/schema.prisma](file://apps/server-express/db/prisma/schema.prisma#L11-L34)
- [apps/server-express/src/service/auth/stragety-pwd.ts](file://apps/server-express/src/service/auth/stragety-pwd.ts#L1-L44)
- [apps/server-express/src/service/auth/index.ts](file://apps/server-express/src/service/auth/index.ts#L1-L106)
- [apps/server-express/src/plugin/passport.ts](file://apps/server-express/src/plugin/passport.ts#L1-L35)
- [apps/server-express/src/routes/auth.ts](file://apps/server-express/src/routes/auth.ts#L1-L122)
- [apps/server-express/src/utils/common.ts](file://apps/server-express/src/utils/common.ts#L1-L59)

## 核心组件
- UsersIdentities 表：存储用户凭证信息，包括 provider、access_token、refresh_token、expires_at、salt、password_hash 等字段；通过 user_id 关联 Users 表。
- Local 策略（stragety-pwd.ts）：基于 passport-local，验证用户名与密码，使用 PBKDF2 进行密码哈希比对。
- 认证入口（auth/index.ts）：注册 Local 策略，处理登录请求，签发 JWT。
- 工具函数（utils/common.ts）：提供 PBKDF2 密码哈希与 JWT 签发/校验等通用能力。
- Passport 配置（plugin/passport.ts）：序列化/反序列化用户，支持 Redis 缓存优化。
- 登录路由（routes/auth.ts）：对外暴露 /auth/login/password 接口，调用认证入口。

章节来源
- [apps/server-express/db/prisma/schema.prisma](file://apps/server-express/db/prisma/schema.prisma#L11-L34)
- [apps/server-express/src/service/auth/stragety-pwd.ts](file://apps/server-express/src/service/auth/stragety-pwd.ts#L1-L44)
- [apps/server-express/src/service/auth/index.ts](file://apps/server-express/src/service/auth/index.ts#L1-L106)
- [apps/server-express/src/utils/common.ts](file://apps/server-express/src/utils/common.ts#L1-L59)
- [apps/server-express/src/plugin/passport.ts](file://apps/server-express/src/plugin/passport.ts#L1-L35)
- [apps/server-express/src/routes/auth.ts](file://apps/server-express/src/routes/auth.ts#L1-L122)

## 架构总览
下图展示从客户端到数据库的典型登录流程，突出 UsersIdentities 在本地密码认证中的关键作用：

```mermaid
sequenceDiagram
participant Client as "客户端"
participant Route as "登录路由<br/>routes/auth.ts"
participant Auth as "认证入口<br/>auth/index.ts"
participant Passport as "Passport<br/>plugin/passport.ts"
participant Strategy as "Local 策略<br/>stragety-pwd.ts"
participant Util as "工具函数<br/>utils/common.ts"
participant DB as "数据库<br/>Prisma"
Client->>Route : POST /auth/login/password
Route->>Auth : 调用 signin()
Auth->>Passport : passport.authenticate('local')
Passport->>Strategy : 触发 verify(username, password)
Strategy->>DB : 查询 Users按 username
Strategy->>DB : 查询 UsersIdentities按 user_id + provider='password'
Strategy->>Util : PBKDF2(password, salt)
Util-->>Strategy : 返回 password_hash
Strategy->>Strategy : 比对 hash
Strategy-->>Auth : 成功返回 user，失败返回错误
Auth->>Passport : req.login(user)
Auth-->>Client : 返回 { user, token }
```

图表来源
- [apps/server-express/src/routes/auth.ts](file://apps/server-express/src/routes/auth.ts#L1-L122)
- [apps/server-express/src/service/auth/index.ts](file://apps/server-express/src/service/auth/index.ts#L1-L106)
- [apps/server-express/src/plugin/passport.ts](file://apps/server-express/src/plugin/passport.ts#L1-L35)
- [apps/server-express/src/service/auth/stragety-pwd.ts](file://apps/server-express/src/service/auth/stragety-pwd.ts#L1-L44)
- [apps/server-express/src/utils/common.ts](file://apps/server-express/src/utils/common.ts#L1-L59)

## 详细组件分析

### 数据模型：UsersIdentities 与 Users 的关联
- 外键关系：UsersIdentities.user_id 引用 Users.id，形成一对一或多对一的凭证归属关系。
- provider 字段：标识登录方式，如 'password'（本地）、'github'、'google' 等，便于同一用户绑定多种身份。
- OAuth2.0 字段：access_token、refresh_token、expires_at 支持第三方登录后的令牌管理与续期。
- 本地密码字段：salt 与 password_hash 存储 PBKDF2 哈希值，避免明文存储密码。

```mermaid
erDiagram
USERS {
int id PK
string username UK
string email UK
boolean is_active
string profile_picture_url
string bio
json settings
datetime created_at
datetime update_at
}
USERS_IDENTITIES {
int id PK
int user_id FK
string provider
string access_token
string refresh_token
datetime expires_at
string salt
string password_hash
datetime created_at
datetime update_at
}
USERS ||--o{ USERS_IDENTITIES : "拥有凭证"
```

图表来源
- [apps/server-express/db/prisma/schema.prisma](file://apps/server-express/db/prisma/schema.prisma#L11-L34)

章节来源
- [apps/server-express/db/prisma/schema.prisma](file://apps/server-express/db/prisma/schema.prisma#L11-L34)

### 本地密码认证流程（PBKDF2）
- 策略入口：Local 策略在 verify 回调中执行以下步骤：
  1) 通过用户名查询 Users；
  2) 通过 user_id + provider='password' 查询 UsersIdentities；
  3) 使用 PBKDF2 对输入密码加盐哈希；
  4) 将结果与 password_hash 比对，一致则认证成功。
- 安全要点：salt 由注册时生成并存储，PBKDF2 参数固定，降低彩虹表与暴力破解风险。

```mermaid
flowchart TD
Start(["进入 Local 策略 verify"]) --> LoadUser["按用户名查询 Users"]
LoadUser --> HasUser{"找到用户？"}
HasUser --> |否| Fail["返回认证失败"]
HasUser --> |是| LoadIdentity["按 user_id + provider='password' 查询 UsersIdentities"]
LoadIdentity --> HasIdentity{"找到凭证？"}
HasIdentity --> |否| Fail
HasIdentity --> |是| HashPwd["PBKDF2(password, salt)"]
HashPwd --> Compare{"与 password_hash 一致？"}
Compare --> |否| Fail
Compare --> |是| Success["返回认证成功user"]
```

图表来源
- [apps/server-express/src/service/auth/stragety-pwd.ts](file://apps/server-express/src/service/auth/stragety-pwd.ts#L1-L44)
- [apps/server-express/src/utils/common.ts](file://apps/server-express/src/utils/common.ts#L1-L59)

章节来源
- [apps/server-express/src/service/auth/stragety-pwd.ts](file://apps/server-express/src/service/auth/stragety-pwd.ts#L1-L44)
- [apps/server-express/src/utils/common.ts](file://apps/server-express/src/utils/common.ts#L1-L59)

### OAuth2.0 授权与刷新
- 字段承载：access_token、refresh_token、expires_at 用于第三方登录后的令牌生命周期管理。
- 实践建议：
  - 在第三方回调后写入 UsersIdentities.provider='github'/'google' 及对应令牌；
  - 利用 expires_at 做到期检查，必要时使用 refresh_token 刷新；
  - 结合 IP/UserAgent 记录与审计日志，提升安全可观测性。

章节来源
- [apps/server-express/db/prisma/schema.prisma](file://apps/server-express/db/prisma/schema.prisma#L23-L34)

### 与 Account 模型的对比
- UUID 对比：Account 中的 id、userId、token 等均使用字符串 UUID，而 UsersIdentities.id 为自增整数。UUID 更难被预测，降低枚举与撞库风险。
- 统一 token 索引：Account.token 设有唯一索引，便于快速查找与撤销；UsersIdentities 未见统一 token 索引，可能带来查询与并发控制的性能瓶颈。
- 审计能力：Account.session 提供 ipAddress、userAgent 字段，便于登录历史与设备识别；UsersIdentities 缺失此类字段，审计能力较弱。

章节来源
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L10-L71)
- [apps/server-express/db/prisma/schema.prisma](file://apps/server-express/db/prisma/schema.prisma#L23-L34)

## 依赖关系分析
- 组件耦合：
  - routes/auth.ts 依赖 auth/index.ts；
  - auth/index.ts 依赖 passport.ts 与 stragety-pwd.ts；
  - stragety-pwd.ts 依赖 utils/common.ts 与 Prisma Client；
  - UsersIdentities 依赖 Prisma schema 与迁移脚本。
- 外部依赖：
  - passport-local、passport、jsonwebtoken 等。

```mermaid
graph LR
ROUTE["routes/auth.ts"] --> AUTH["auth/index.ts"]
AUTH --> PASS["plugin/passport.ts"]
AUTH --> STR["stragety-pwd.ts"]
STR --> UTIL["utils/common.ts"]
STR --> PRISMA["Prisma Client"]
PRISMA --> SCHEMA["schema.prisma"]
```

图表来源
- [apps/server-express/src/routes/auth.ts](file://apps/server-express/src/routes/auth.ts#L1-L122)
- [apps/server-express/src/service/auth/index.ts](file://apps/server-express/src/service/auth/index.ts#L1-L106)
- [apps/server-express/src/plugin/passport.ts](file://apps/server-express/src/plugin/passport.ts#L1-L35)
- [apps/server-express/src/service/auth/stragety-pwd.ts](file://apps/server-express/src/service/auth/stragety-pwd.ts#L1-L44)
- [apps/server-express/src/utils/common.ts](file://apps/server-express/src/utils/common.ts#L1-L59)
- [apps/server-express/db/prisma/schema.prisma](file://apps/server-express/db/prisma/schema.prisma#L11-L34)

章节来源
- [apps/server-express/src/routes/auth.ts](file://apps/server-express/src/routes/auth.ts#L1-L122)
- [apps/server-express/src/service/auth/index.ts](file://apps/server-express/src/service/auth/index.ts#L1-L106)
- [apps/server-express/src/plugin/passport.ts](file://apps/server-express/src/plugin/passport.ts#L1-L35)
- [apps/server-express/src/service/auth/stragety-pwd.ts](file://apps/server-express/src/service/auth/stragety-pwd.ts#L1-L44)
- [apps/server-express/src/utils/common.ts](file://apps/server-express/src/utils/common.ts#L1-L59)
- [apps/server-express/db/prisma/schema.prisma](file://apps/server-express/db/prisma/schema.prisma#L11-L34)

## 性能考量
- 查询路径：
  - 登录需两次数据库访问：一次查 Users，一次查 UsersIdentities；
  - 若 provider 字段未建索引，查询成本随用户规模增长。
- 缓存策略：
  - Passport 层已引入 Redis 缓存用户对象，减少重复加载；
  - 建议对 UsersIdentities 的 user_id/provider 组合建立复合索引以优化查询。
- Token 管理：
  - Account 模型对 token 建唯一索引，便于快速定位与撤销；
  - UsersIdentities 可考虑对 access_token/refresh_token 建立唯一索引，避免重复与并发问题。

[本节为通用性能讨论，不直接分析具体文件]

## 故障排查指南
- 认证失败（用户名或密码错误）：
  - 检查 Users 是否存在对应 username；
  - 检查 UsersIdentities 是否存在 provider='password' 的记录；
  - 确认 PBKDF2 参数与 salt 一致性；
  - 查看策略日志与错误返回。
- 注册流程异常：
  - 确认事务是否正确创建 Users 与 UsersIdentities；
  - 核对 salt 与 password_hash 是否写入成功。
- 会话与缓存：
  - 检查 Redis 是否可用，序列化/反序列化是否正常；
  - 确认 JWT 过期时间与签名密钥配置。

章节来源
- [apps/server-express/src/service/auth/stragety-pwd.ts](file://apps/server-express/src/service/auth/stragety-pwd.ts#L1-L44)
- [apps/server-express/src/service/auth/index.ts](file://apps/server-express/src/service/auth/index.ts#L1-L106)
- [apps/server-express/src/plugin/passport.ts](file://apps/server-express/src/plugin/passport.ts#L1-L35)

## 结论
- UsersIdentities 在传统凭证模型中承担了“本地密码”与“第三方登录”的统一凭证载体，具备良好的扩展性（通过 provider 字段）。
- 本地密码安全依赖 PBKDF2 与 salt，但当前模型在过期时间管理、IP/UserAgent 记录与审计方面存在短板。
- 与 Better Auth 的 Account 模型相比，UsersIdentities 在 UUID 使用、统一 token 索引与审计字段方面存在改进空间，建议引入 UUID、索引与审计字段以提升安全性与性能。

[本节为总结性内容，不直接分析具体文件]

## 附录

### 数据库演进与迁移要点
- 初始创建 Users 与 UsersIdentities 表；
- 后续添加 salt 字段以支持 PBKDF2；
- 删除冗余 provider_user_id 字段，简化模型。

章节来源
- [apps/server-express/db/prisma/migrations/20250524021739_init_user/migration.sql](file://apps/server-express/db/prisma/migrations/20250524021739_init_user/migration.sql#L1-L32)
- [apps/server-express/db/prisma/migrations/20250524085854_add_user_salt/migration.sql](file://apps/server-express/db/prisma/migrations/20250524085854_add_user_salt/migration.sql#L1-L2)
- [apps/server-express/db/prisma/migrations/20250524095637_del_unuse_column/migration.sql](file://apps/server-express/db/prisma/migrations/20250524095637_del_unuse_column/migration.sql#L1-L8)