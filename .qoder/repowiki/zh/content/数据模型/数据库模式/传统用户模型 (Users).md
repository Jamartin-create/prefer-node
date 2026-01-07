# 传统用户模型（Users）

<cite>
**本文引用的文件**
- [schema.prisma](file://apps/server-express/db/prisma/schema.prisma)
- [20250524021739_init_user/migration.sql](file://apps/server-express/db/prisma/migrations/20250524021739_init_user/migration.sql)
- [20250524085854_add_user_salt/migration.sql](file://apps/server-express/db/prisma/migrations/20250524085854_add_user_salt/migration.sql)
- [20250524095442_email_un_required/migration.sql](file://apps/server-express/db/prisma/migrations/20250524095442_email_un_required/migration.sql)
- [passport.ts](file://apps/server-express/src/plugin/passport.ts)
- [auth/index.ts](file://apps/server-express/src/service/auth/index.ts)
- [auth/stragety-pwd.ts](file://apps/server-express/src/service/auth/stragety-pwd.ts)
- [auth/auth.ts](file://apps/server-express/src/routes/auth.ts)
- [auth/mail-verify.ts](file://apps/server-express/src/service/auth/mail-verify.ts)
- [utils/common.ts](file://apps/server-express/src/utils/common.ts)
- [redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts)
- [better-auth/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma)
- [better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts)
</cite>

## 目录
1. [引言](#引言)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [详细组件分析](#详细组件分析)
6. [依赖关系分析](#依赖关系分析)
7. [性能考量](#性能考量)
8. [故障排查指南](#故障排查指南)
9. [结论](#结论)
10. [附录](#附录)

## 引言
本文件面向迁移前的用户模型分析，聚焦于 Passport.js 体系下的数据结构设计与实现细节。我们将系统梳理：
- 用户主表 Users 的字段设计与约束（id 自增主键、username 唯一、email 可空、is_active 默认启用、profile_picture_url、bio、settings、created_at/update_at）
- 凭证与会话分离的必要性：为何需要 UsersIdentities 表补充密码/第三方凭证
- 传统模型在原生会话与第三方登录支持上的局限，以及带来的数据分散问题
- 与新架构（better-auth）在字段命名、唯一约束、会话与账户模型上的差异，体现项目代码规范的演进

## 项目结构
传统用户模型位于 server-express 应用内，采用 Prisma 管理数据库，配合 Passport.js 完成本地策略认证，并通过独立的 UsersIdentities 表存储凭证信息。路由层提供邮箱验证码与登录注册接口，工具层提供 PBKDF2 哈希与 JWT 签发。

```mermaid
graph TB
subgraph "服务端应用server-express"
R["路由层<br/>auth.ts"]
S["认证服务<br/>auth/index.ts"]
P["Passport 插件<br/>passport.ts"]
L["本地策略<br/>auth/stragety-pwd.ts"]
U["通用工具<br/>utils/common.ts"]
V["邮件验证<br/>auth/mail-verify.ts"]
C["Redis 缓存<br/>plugin/redisCache.ts"]
D["Prisma Schema<br/>db/prisma/schema.prisma"]
end
R --> S
S --> L
S --> P
S --> U
S --> V
P --> C
L --> D
S --> D
```

图表来源
- [auth/auth.ts](file://apps/server-express/src/routes/auth.ts#L1-L122)
- [auth/index.ts](file://apps/server-express/src/service/auth/index.ts#L1-L107)
- [passport.ts](file://apps/server-express/src/plugin/passport.ts#L1-L35)
- [auth/stragety-pwd.ts](file://apps/server-express/src/service/auth/stragety-pwd.ts#L1-L44)
- [utils/common.ts](file://apps/server-express/src/utils/common.ts#L1-L59)
- [auth/mail-verify.ts](file://apps/server-express/src/service/auth/mail-verify.ts#L1-L75)
- [redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts#L1-L91)
- [schema.prisma](file://apps/server-express/db/prisma/schema.prisma#L1-L35)

章节来源
- [auth/auth.ts](file://apps/server-express/src/routes/auth.ts#L1-L122)
- [auth/index.ts](file://apps/server-express/src/service/auth/index.ts#L1-L107)
- [schema.prisma](file://apps/server-express/db/prisma/schema.prisma#L1-L35)

## 核心组件
- 数据模型 Users：包含 id、username、email、is_active、profile_picture_url、bio、settings、created_at、update_at 等字段；id 为主键，username 与 email 均设为唯一约束（email 在迁移后改为可空）
- 凭证模型 UsersIdentities：用于存放不同 provider 的凭证（如 password、第三方），包括 salt、password_hash、access_token、refresh_token、expires_at 等
- Passport.js 插件：序列化/反序列化用户，结合 Redis 缓存提升会话读取性能
- 认证服务：本地策略验证、注册事务写入 Users 与 UsersIdentities、JWT 颁发
- 邮件验证：验证码发送与校验，基于 Redis 缓存
- 工具函数：PBKDF2 哈希、JWT 签发/校验、统一响应格式

章节来源
- [schema.prisma](file://apps/server-express/db/prisma/schema.prisma#L11-L35)
- [auth/index.ts](file://apps/server-express/src/service/auth/index.ts#L1-L107)
- [auth/stragety-pwd.ts](file://apps/server-express/src/service/auth/stragety-pwd.ts#L1-L44)
- [passport.ts](file://apps/server-express/src/plugin/passport.ts#L1-L35)
- [auth/mail-verify.ts](file://apps/server-express/src/service/auth/mail-verify.ts#L1-L75)
- [utils/common.ts](file://apps/server-express/src/utils/common.ts#L1-L59)

## 架构总览
传统架构以 Passport.js 的本地策略为核心，结合 Prisma 的 Users 与 UsersIdentities 分离存储用户资料与凭证。登录流程通过本地策略校验，注册流程在事务中同时写入用户与凭证记录。JWT 作为接口访问令牌，Redis 用于会话反序列化的缓存加速。

```mermaid
sequenceDiagram
participant Client as "客户端"
participant Route as "路由层"
participant Auth as "认证服务"
participant Strategy as "本地策略"
participant DB as "Prisma 数据库"
participant Cache as "Redis 缓存"
participant JWT as "JWT 工具"
Client->>Route : POST /auth/login/password
Route->>Auth : 调用 signin
Auth->>Strategy : passport.authenticate('local')
Strategy->>DB : 查询 Users按 username
Strategy->>DB : 查询 UsersIdentities按 user_id + provider='password'
Strategy->>Strategy : PBKDF2 哈希比对
Strategy-->>Auth : 返回用户或失败
Auth->>Cache : 反序列化时尝试读取缓存
Auth->>JWT : 签发 token
Auth-->>Client : 返回用户与 token
```

图表来源
- [auth/auth.ts](file://apps/server-express/src/routes/auth.ts#L38-L55)
- [auth/index.ts](file://apps/server-express/src/service/auth/index.ts#L22-L36)
- [auth/stragety-pwd.ts](file://apps/server-express/src/service/auth/stragety-pwd.ts#L14-L44)
- [passport.ts](file://apps/server-express/src/plugin/passport.ts#L1-L35)
- [utils/common.ts](file://apps/server-express/src/utils/common.ts#L33-L40)

## 详细组件分析

### 数据模型 Users 与 UsersIdentities
- Users 主表字段与约束
  - id：自增主键，Prisma 映射为整型自增
  - username：唯一约束，用于本地策略登录标识
  - email：唯一约束（迁移后允许为空），用于邮箱登录与注册
  - is_active：布尔默认值为 true，用于账户激活/冻结控制
  - profile_picture_url、bio、settings：可空字段，分别用于头像链接、个人简介与 JSON 配置
  - created_at、update_at：时间戳字段，created_at 默认当前时间，update_at 自动更新
- UsersIdentities 凭证表
  - user_id 关联 Users.id
  - provider：凭证来源（如 password、第三方 provider）
  - salt、password_hash：密码哈希与盐值
  - access_token、refresh_token、expires_at：第三方登录的令牌与过期时间
  - created_at、update_at：时间戳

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
USERS ||--o{ USERS_IDENTITIES : "拥有"
```

图表来源
- [schema.prisma](file://apps/server-express/db/prisma/schema.prisma#L11-L35)
- [20250524021739_init_user/migration.sql](file://apps/server-express/db/prisma/migrations/20250524021739_init_user/migration.sql#L1-L33)
- [20250524085854_add_user_salt/migration.sql](file://apps/server-express/db/prisma/migrations/20250524085854_add_user_salt/migration.sql#L1-L3)
- [20250524095442_email_un_required/migration.sql](file://apps/server-express/db/prisma/migrations/20250524095442_email_un_required/migration.sql#L1-L3)

章节来源
- [schema.prisma](file://apps/server-express/db/prisma/schema.prisma#L11-L35)
- [20250524021739_init_user/migration.sql](file://apps/server-express/db/prisma/migrations/20250524021739_init_user/migration.sql#L1-L33)
- [20250524085854_add_user_salt/migration.sql](file://apps/server-express/db/prisma/migrations/20250524085854_add_user_salt/migration.sql#L1-L3)
- [20250524095442_email_un_required/migration.sql](file://apps/server-express/db/prisma/migrations/20250524095442_email_un_required/migration.sql#L1-L3)

### Passport.js 会话与缓存
- 序列化：将用户关键信息（id、username、email）写入会话上下文
- 反序列化：优先从 Redis 读取用户缓存，若无则模拟从数据库加载并回填缓存，减少数据库压力
- 会话持久化：结合 Redis 提升反序列化性能，避免每次请求都查询数据库

```mermaid
flowchart TD
Start(["进入反序列化"]) --> CheckCache["检查 Redis 缓存"]
CheckCache --> CacheHit{"命中？"}
CacheHit --> |是| ReturnCache["返回缓存用户"]
CacheHit --> |否| LoadDB["模拟从数据库加载用户"]
LoadDB --> SaveCache["写入 Redis 缓存"]
SaveCache --> ReturnUser["返回用户对象"]
ReturnCache --> End(["结束"])
ReturnUser --> End
```

图表来源
- [passport.ts](file://apps/server-express/src/plugin/passport.ts#L1-L35)
- [redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts#L1-L91)

章节来源
- [passport.ts](file://apps/server-express/src/plugin/passport.ts#L1-L35)
- [redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts#L1-L91)

### 登录与注册流程
- 登录（本地策略）
  - 路由接收用户名/密码
  - 本地策略查询 Users 并关联 UsersIdentities，使用 PBKDF2 哈希比对
  - 成功后 Passport 写入会话，服务层签发 JWT
- 注册（邮箱+验证码）
  - 验证码校验通过后，开启事务：先写 Users，再写 UsersIdentities（provider=password，保存 salt 与 password_hash）
  - 失败回滚，确保数据一致性

```mermaid
sequenceDiagram
participant Client as "客户端"
participant Route as "路由层"
participant Auth as "认证服务"
participant Strategy as "本地策略"
participant DB as "Prisma 数据库"
participant JWT as "JWT 工具"
Client->>Route : POST /auth/signup
Route->>Auth : 调用 singup
Auth->>Auth : 验证码校验
Auth->>DB : 事务开始
Auth->>DB : 创建 Users
Auth->>DB : 创建 UsersIdentitiesprovider='password'
DB-->>Auth : 事务提交
Auth-->>Client : 注册成功
Client->>Route : POST /auth/login/password
Route->>Auth : 调用 signin
Auth->>Strategy : passport.authenticate('local')
Strategy->>DB : 查询 Users 与 UsersIdentities
Strategy-->>Auth : 返回用户或失败
Auth->>JWT : 签发 token
Auth-->>Client : 返回用户与 token
```

图表来源
- [auth/auth.ts](file://apps/server-express/src/routes/auth.ts#L38-L85)
- [auth/index.ts](file://apps/server-express/src/service/auth/index.ts#L22-L107)
- [auth/stragety-pwd.ts](file://apps/server-express/src/service/auth/stragety-pwd.ts#L14-L44)
- [utils/common.ts](file://apps/server-express/src/utils/common.ts#L33-L40)

章节来源
- [auth/auth.ts](file://apps/server-express/src/routes/auth.ts#L38-L85)
- [auth/index.ts](file://apps/server-express/src/service/auth/index.ts#L22-L107)
- [auth/stragety-pwd.ts](file://apps/server-express/src/service/auth/stragety-pwd.ts#L14-L44)
- [utils/common.ts](file://apps/server-express/src/utils/common.ts#L1-L59)

### 验证码与邮箱登录
- 邮箱验证码
  - 发送：限制发送频率，将验证码与时间戳写入 Redis，设置过期时间
  - 校验：从 Redis 读取并比对，正确即删除缓存
- 邮箱登录
  - 校验验证码后，按邮箱查找用户并签发 JWT

章节来源
- [auth/mail-verify.ts](file://apps/server-express/src/service/auth/mail-verify.ts#L1-L75)
- [auth/index.ts](file://apps/server-express/src/service/auth/index.ts#L38-L55)

### 设计背景与字段用途
- id 自增主键：简单可靠，适合中小型项目；在分布式场景下建议迁移到 UUID
- username 唯一约束：本地策略登录的关键标识，便于用户识别
- email 可选字段：支持仅用户名登录与邮箱登录两种路径；迁移后 email 允许为空，降低注册门槛
- is_active 状态字段：用于账户激活/冻结控制，默认启用，可在后续扩展为多状态
- profile_picture_url、bio、settings（JSON）：用于用户资料管理，settings 支持灵活配置项

章节来源
- [schema.prisma](file://apps/server-express/db/prisma/schema.prisma#L11-L21)
- [20250524095442_email_un_required/migration.sql](file://apps/server-express/db/prisma/migrations/20250524095442_email_un_required/migration.sql#L1-L3)

### 与新架构（better-auth）对比
- 用户模型
  - 传统：Users（id 自增）、UsersIdentities（凭证）
  - 新架构：User（id 字符串）、Session（原生会话）、Account（第三方/邮箱凭证）
- 唯一约束
  - 传统：username、email 唯一
  - 新架构：User 同时对 email 与 username 建唯一索引，更严格
- 会话与第三方登录
  - 传统：无原生会话模型，需通过 Passport 会话与 Redis 缓存实现；第三方登录凭证分散在 UsersIdentities
  - 新架构：内置 Session 与 Account 模型，原生支持会话与第三方登录，无需额外表
- 字段命名风格
  - 传统：created_at/update_at（驼峰式）
  - 新架构：createdAt/updatedAt（更一致的命名风格）
- 代码规范演进
  - 新架构 schema 使用 Prisma 的 @@unique 与 @@map 统一约束与表名映射，体现更强的声明式与一致性

章节来源
- [schema.prisma](file://apps/server-express/db/prisma/schema.prisma#L11-L35)
- [better-auth/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L10-L26)
- [better-auth/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L28-L41)
- [better-auth/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L43-L60)

## 依赖关系分析
- 路由层依赖认证服务
- 认证服务依赖本地策略、Passport 插件、JWT 工具、邮件验证与 Prisma
- 本地策略依赖 Prisma 查询 Users 与 UsersIdentities，并使用 PBKDF2 哈希
- Passport 插件依赖 Redis 缓存进行会话反序列化加速
- 邮件验证依赖 Redis 缓存与邮件插件

```mermaid
graph LR
Route["路由层"] --> AuthSvc["认证服务"]
AuthSvc --> Strategy["本地策略"]
AuthSvc --> Passport["Passport 插件"]
AuthSvc --> JWT["JWT 工具"]
AuthSvc --> Mail["邮件验证"]
Strategy --> Prisma["Prisma 数据库"]
Passport --> Redis["Redis 缓存"]
Mail --> Redis
```

图表来源
- [auth/auth.ts](file://apps/server-express/src/routes/auth.ts#L1-L122)
- [auth/index.ts](file://apps/server-express/src/service/auth/index.ts#L1-L107)
- [auth/stragety-pwd.ts](file://apps/server-express/src/service/auth/stragety-pwd.ts#L1-L44)
- [passport.ts](file://apps/server-express/src/plugin/passport.ts#L1-L35)
- [utils/common.ts](file://apps/server-express/src/utils/common.ts#L1-L59)
- [auth/mail-verify.ts](file://apps/server-express/src/service/auth/mail-verify.ts#L1-L75)
- [redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts#L1-L91)

章节来源
- [auth/auth.ts](file://apps/server-express/src/routes/auth.ts#L1-L122)
- [auth/index.ts](file://apps/server-express/src/service/auth/index.ts#L1-L107)
- [auth/stragety-pwd.ts](file://apps/server-express/src/service/auth/stragety-pwd.ts#L1-L44)
- [passport.ts](file://apps/server-express/src/plugin/passport.ts#L1-L35)
- [utils/common.ts](file://apps/server-express/src/utils/common.ts#L1-L59)
- [auth/mail-verify.ts](file://apps/server-express/src/service/auth/mail-verify.ts#L1-L75)
- [redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts#L1-L91)

## 性能考量
- 会话反序列化缓存：通过 Redis 缓存用户对象，显著降低数据库查询压力
- PBKDF2 哈希：在本地策略中进行哈希计算，注意并发与资源消耗
- 验证码缓存：Redis 存储验证码与发送时间，防止频繁发送
- 事务注册：注册时同时写入 Users 与 UsersIdentities，保证一致性但增加单次写入成本

章节来源
- [passport.ts](file://apps/server-express/src/plugin/passport.ts#L1-L35)
- [redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts#L1-L91)
- [auth/index.ts](file://apps/server-express/src/service/auth/index.ts#L92-L107)
- [auth/stragety-pwd.ts](file://apps/server-express/src/service/auth/stragety-pwd.ts#L14-L44)

## 故障排查指南
- 登录失败
  - 检查用户名是否存在与 UsersIdentities 是否存在对应 provider='password' 记录
  - 核对 PBKDF2 盐值与哈希是否匹配
- 注册失败
  - 确认验证码是否有效且未过期
  - 检查事务是否正常提交，Users 与 UsersIdentities 是否同时写入
- 会话读取异常
  - 检查 Redis 连接状态与缓存键值
  - 若 Redis 不可用，确认反序列化逻辑能降级使用内存态
- 邮件发送失败
  - 检查邮件插件配置与 Redis 缓存键过期设置

章节来源
- [auth/stragety-pwd.ts](file://apps/server-express/src/service/auth/stragety-pwd.ts#L14-L44)
- [auth/index.ts](file://apps/server-express/src/service/auth/index.ts#L76-L107)
- [auth/mail-verify.ts](file://apps/server-express/src/service/auth/mail-verify.ts#L1-L75)
- [passport.ts](file://apps/server-express/src/plugin/passport.ts#L1-L35)
- [redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts#L1-L91)

## 结论
传统用户模型在 Passport.js 体系下实现了清晰的“用户资料”与“凭证”分离，通过 UsersIdentities 补齐了密码与第三方登录能力。其设计强调：
- 用户名与邮箱的双登录入口
- 账户激活状态与资料扩展字段
- 通过 Redis 与事务优化性能与一致性

然而，该模型缺乏原生会话与第三方登录的内置支持，导致数据分散与额外维护成本。新架构（better-auth）以 Session 与 Account 模型统一了会话与凭证管理，字段命名风格更一致，体现了项目整体代码规范的演进方向。迁移建议优先评估现有业务对第三方登录与会话管理的需求，逐步替换 UsersIdentities 与 Passport 会话为 better-auth 的原生模型。

## 附录
- 迁移历史要点
  - 初始版本：Users 与 UsersIdentities 同时创建，email 为非空唯一
  - 添加盐值：为 UsersIdentities 增加 salt 字段
  - email 可空：将 Users.email 修改为可空，支持纯用户名登录路径

章节来源
- [20250524021739_init_user/migration.sql](file://apps/server-express/db/prisma/migrations/20250524021739_init_user/migration.sql#L1-L33)
- [20250524085854_add_user_salt/migration.sql](file://apps/server-express/db/prisma/migrations/20250524085854_add_user_salt/migration.sql#L1-L3)
- [20250524095442_email_un_required/migration.sql](file://apps/server-express/db/prisma/migrations/20250524095442_email_un_required/migration.sql#L1-L3)