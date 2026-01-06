# Passport集成

<cite>
**本文引用的文件**
- [apps/server-express/src/index.ts](file://apps/server-express/src/index.ts)
- [apps/server-express/src/plugin/passport.ts](file://apps/server-express/src/plugin/passport.ts)
- [apps/server-express/src/service/auth/index.ts](file://apps/server-express/src/service/auth/index.ts)
- [apps/server-express/src/service/auth/stragety-pwd.ts](file://apps/server-express/src/service/auth/stragety-pwd.ts)
- [apps/server-express/src/plugin/redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts)
- [apps/server-express/src/utils/common.ts](file://apps/server-express/src/utils/common.ts)
- [apps/server-express/src/routes/auth.ts](file://apps/server-express/src/routes/auth.ts)
- [apps/server-express/src/routes/index.ts](file://apps/server-express/src/routes/index.ts)
- [apps/server-express/src/utils/exceptions.ts](file://apps/server-express/src/utils/exceptions.ts)
- [apps/server-express/src/plugin/logger.ts](file://apps/server-express/src/plugin/logger.ts)
- [apps/server-express/db/prisma/schema.prisma](file://apps/server-express/db/prisma/schema.prisma)
- [apps/server-express/db/prisma/migrations/20250524021739_init_user/migration.sql](file://apps/server-express/db/prisma/migrations/20250524021739_init_user/migration.sql)
- [apps/server-express/db/prisma/migrations/20250524085854_add_user_salt/migration.sql](file://apps/server-express/db/prisma/migrations/20250524085854_add_user_salt/migration.sql)
- [apps/server-express/db/prisma/migrations/20250524095442_email_un_required/migration.sql](file://apps/server-express/db/prisma/migrations/20250524095442_email_un_required/migration.sql)
- [apps/server-express/db/prisma/migrations/20250524095637_del_unuse_column/migration.sql](file://apps/server-express/db/prisma/migrations/20250524095637_del_unuse_column/migration.sql)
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
本文件深入解析 prefer-node 项目中 Passport.js 在 server-express 应用内的集成实现，重点覆盖：
- 本地策略（LocalStrategy）的配置与执行流程
- serializeUser 与 deserializeUser 的用户会话序列化与反序列化机制
- 基于 Redis 的缓存优化与降级策略
- 基于 PBKDF2 的密码加盐哈希验证逻辑（用户凭证查询、密码比对、错误处理）
- Passport 中间件在 Express 路由中的注册方式
- 与 JWT 认证的协同工作模式
- 常见集成问题排查与性能优化建议（缓存策略与数据库索引）

## 项目结构
server-express 子项目采用按功能模块划分的组织方式，认证相关代码集中在 plugin、service、routes 等目录中，Prisma 数据模型定义在 db/prisma 下，便于清晰分离“中间件/插件”、“业务服务”、“路由入口”和“数据层”。

```mermaid
graph TB
subgraph "Express 应用"
A["index.ts<br/>应用启动与中间件装配"]
R["routes/index.ts<br/>路由聚合"]
RA["routes/auth.ts<br/>认证路由"]
end
subgraph "认证插件与服务"
P["plugin/passport.ts<br/>Passport 配置"]
RP["plugin/redisCache.ts<br/>Redis 缓存"]
L["plugin/logger.ts<br/>日志"]
U["utils/common.ts<br/>通用工具(PBKDF2/JWT)"]
S["service/auth/index.ts<br/>signin/注册等"]
SP["service/auth/stragety-pwd.ts<br/>本地策略"]
end
subgraph "数据模型"
D["db/prisma/schema.prisma<br/>Users/UsersIdentities"]
end
A --> R
R --> RA
A --> P
P --> RP
P --> L
S --> SP
S --> U
SP --> U
S --> D
SP --> D
```

图表来源
- [apps/server-express/src/index.ts](file://apps/server-express/src/index.ts#L1-L80)
- [apps/server-express/src/routes/index.ts](file://apps/server-express/src/routes/index.ts#L1-L28)
- [apps/server-express/src/routes/auth.ts](file://apps/server-express/src/routes/auth.ts#L1-L122)
- [apps/server-express/src/plugin/passport.ts](file://apps/server-express/src/plugin/passport.ts#L1-L35)
- [apps/server-express/src/plugin/redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts#L1-L91)
- [apps/server-express/src/plugin/logger.ts](file://apps/server-express/src/plugin/logger.ts#L1-L45)
- [apps/server-express/src/utils/common.ts](file://apps/server-express/src/utils/common.ts#L1-L59)
- [apps/server-express/src/service/auth/index.ts](file://apps/server-express/src/service/auth/index.ts#L1-L107)
- [apps/server-express/src/service/auth/stragety-pwd.ts](file://apps/server-express/src/service/auth/stragety-pwd.ts#L1-L44)
- [apps/server-express/db/prisma/schema.prisma](file://apps/server-express/db/prisma/schema.prisma#L1-L34)

章节来源
- [apps/server-express/src/index.ts](file://apps/server-express/src/index.ts#L1-L80)
- [apps/server-express/src/routes/index.ts](file://apps/server-express/src/routes/index.ts#L1-L28)

## 核心组件
- Passport 中间件与会话：在应用启动时初始化并启用会话中间件，负责序列化/反序列化用户标识。
- 本地策略（LocalStrategy）：通过用户名与密码进行认证，使用 PBKDF2 哈希比对。
- Redis 缓存：在 deserializeUser 中读写用户缓存，提升会话恢复性能。
- JWT 协同：登录成功后签发 JWT，用于后续接口鉴权。
- 路由与服务：统一暴露 /auth 登录/注册接口，内部委派给认证服务。

章节来源
- [apps/server-express/src/plugin/passport.ts](file://apps/server-express/src/plugin/passport.ts#L1-L35)
- [apps/server-express/src/service/auth/stragety-pwd.ts](file://apps/server-express/src/service/auth/stragety-pwd.ts#L1-L44)
- [apps/server-express/src/plugin/redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts#L1-L91)
- [apps/server-express/src/utils/common.ts](file://apps/server-express/src/utils/common.ts#L1-L59)
- [apps/server-express/src/service/auth/index.ts](file://apps/server-express/src/service/auth/index.ts#L1-L107)
- [apps/server-express/src/routes/auth.ts](file://apps/server-express/src/routes/auth.ts#L1-L122)

## 架构总览
下图展示从客户端请求到认证完成的整体流程，包括 Passport 初始化、本地策略校验、会话建立、JWT 签发与缓存命中/未命中路径。

```mermaid
sequenceDiagram
participant C as "客户端"
participant E as "Express 应用(index.ts)"
participant R as "路由(auth.ts)"
participant S as "认证服务(service/auth/index.ts)"
participant P as "Passport(plugin/passport.ts)"
participant LS as "本地策略(service/auth/stragety-pwd.ts)"
participant DB as "数据库(Prisma)"
participant RC as "Redis 缓存(plugin/redisCache.ts)"
participant UT as "通用工具(utils/common.ts)"
C->>E : 请求 /v1/auth/login/password
E->>R : 路由转发
R->>S : 调用 signin()
S->>P : passport.authenticate('local')
P->>LS : 触发 verify(username,password)
LS->>DB : 查询用户与身份信息
LS->>UT : PBKDF2 加盐哈希
LS-->>P : 返回用户或失败
P-->>S : 回调用户/错误
S->>E : req.login() 建立会话
S->>UT : jwtSign() 签发 JWT
S-->>C : 返回 {user, auth.token}
Note over P,RC : 反序列化时尝试从 Redis 读取用户缓存
P->>RC : getCache(session : user-cache : {id})
alt 命中
RC-->>P : 返回缓存用户
else 未命中
P->>DB : 加载完整用户信息
P->>RC : setCache(session : user-cache : {id}, TTL)
RC-->>P : 完成缓存
end
```

图表来源
- [apps/server-express/src/index.ts](file://apps/server-express/src/index.ts#L1-L80)
- [apps/server-express/src/routes/auth.ts](file://apps/server-express/src/routes/auth.ts#L1-L122)
- [apps/server-express/src/service/auth/index.ts](file://apps/server-express/src/service/auth/index.ts#L1-L107)
- [apps/server-express/src/plugin/passport.ts](file://apps/server-express/src/plugin/passport.ts#L1-L35)
- [apps/server-express/src/service/auth/stragety-pwd.ts](file://apps/server-express/src/service/auth/stragety-pwd.ts#L1-L44)
- [apps/server-express/src/plugin/redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts#L1-L91)
- [apps/server-express/src/utils/common.ts](file://apps/server-express/src/utils/common.ts#L1-L59)

## 详细组件分析

### Passport 中间件与会话配置
- 初始化顺序：先启用会话中间件，再启用 passport.initialize() 与 passport.session()，确保后续中间件能访问 req.user。
- 会话存储：当前使用内存会话存储（默认），生产环境建议替换为 Redis 或其他持久化存储以支持多实例部署。
- 日志：全局日志与认证日志分别输出，便于审计与排障。

章节来源
- [apps/server-express/src/index.ts](file://apps/server-express/src/index.ts#L1-L80)
- [apps/server-express/src/plugin/logger.ts](file://apps/server-express/src/plugin/logger.ts#L1-L45)

### serializeUser 与 deserializeUser 的会话序列化/反序列化
- serializeUser：将用户关键字段（id、username、email）序列化为会话标识，写入 session。
- deserializeUser：
  - 使用 Redis 缓存键前缀拼接用户 id，优先从缓存读取。
  - 命中则直接返回缓存用户；未命中时记录日志并回退到从数据库加载（当前代码注释提示实际应从 DB 加载完整用户）。
  - 将完整用户信息写入 Redis 并设置过期时间，提升后续反序列化性能。
- 降级策略：当 Redis 不可用或连接异常时，日志记录警告并跳过缓存操作，保证系统仍可运行。

```mermaid
flowchart TD
Start(["进入 deserializeUser"]) --> BuildKey["构建缓存键 session:user-cache:{id}"]
BuildKey --> TryGet["Redis getCache(key)"]
TryGet --> Hit{"命中？"}
Hit --> |是| ReturnCache["返回缓存用户"]
Hit --> |否| LoadFull["加载完整用户(注释提示应从DB)"]
LoadFull --> SetCache["setCache(key, 用户, TTL)"]
SetCache --> ReturnFull["返回完整用户"]
ReturnCache --> End(["结束"])
ReturnFull --> End
```

图表来源
- [apps/server-express/src/plugin/passport.ts](file://apps/server-express/src/plugin/passport.ts#L1-L35)
- [apps/server-express/src/plugin/redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts#L1-L91)

章节来源
- [apps/server-express/src/plugin/passport.ts](file://apps/server-express/src/plugin/passport.ts#L1-L35)
- [apps/server-express/src/plugin/redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts#L1-L91)

### 本地策略（LocalStrategy）与 PBKDF2 密码验证
- 策略注册：在认证服务中注册本地策略，供 passport.authenticate('local') 调用。
- 凭证查询：
  - 先按用户名查询用户，不存在则返回失败。
  - 再按 user_id 与 provider='password' 查询用户身份表，不存在则返回失败。
- 密码比对：
  - 使用通用工具中的 PBKDF2 方法，以身份表中的 salt 与提交密码生成哈希。
  - 将生成的哈希与身份表中的 password_hash 比对，不一致则返回失败。
- 错误处理：
  - 统一记录日志并返回 {message:'用户名或密码错误'}，由上层 passport.authenticate 回调处理。
- 注册流程：注册时同样使用 PBKDF2 生成哈希并写入 UsersIdentities 表。

```mermaid
flowchart TD
A["verify(username,password)"] --> QUser["查询用户 by username"]
QUser --> Exists{"找到用户？"}
Exists --> |否| Fail["返回失败(用户名或密码错误)"]
Exists --> |是| QIdentity["查询身份 provider=password"]
QIdentity --> HasId{"找到身份？"}
HasId --> |否| Fail
HasId --> |是| Hash["pbkdf2(password, salt)"]
Hash --> Compare{"哈希匹配？"}
Compare --> |否| Fail
Compare --> |是| Done["返回用户"]
```

图表来源
- [apps/server-express/src/service/auth/stragety-pwd.ts](file://apps/server-express/src/service/auth/stragety-pwd.ts#L1-L44)
- [apps/server-express/src/utils/common.ts](file://apps/server-express/src/utils/common.ts#L1-L59)

章节来源
- [apps/server-express/src/service/auth/stragety-pwd.ts](file://apps/server-express/src/service/auth/stragety-pwd.ts#L1-L44)
- [apps/server-express/src/utils/common.ts](file://apps/server-express/src/utils/common.ts#L1-L59)

### Passport 在 Express 路由中的注册与使用
- 注册顺序：在应用启动时，先配置会话与 Cookie 解析，再启用 passport.initialize() 与 passport.session()。
- 登录流程：路由层接收 /auth/login/:type，当 type='password' 时调用认证服务的 signin()，内部通过 passport.authenticate('local') 完成认证，随后建立会话并签发 JWT。
- 注册流程：注册服务会校验验证码、生成随机 salt、PBKDF2 哈希、事务写入 Users 与 UsersIdentities。

章节来源
- [apps/server-express/src/index.ts](file://apps/server-express/src/index.ts#L1-L80)
- [apps/server-express/src/routes/auth.ts](file://apps/server-express/src/routes/auth.ts#L1-L122)
- [apps/server-express/src/service/auth/index.ts](file://apps/server-express/src/service/auth/index.ts#L1-L107)

### 与 JWT 的协同工作模式
- 登录成功后，认证服务使用通用工具签发 JWT，包含用户 id，并随响应返回。
- 应用层使用 express-jwt 中间件对除认证接口外的路由进行全局鉴权，未携带有效 JWT 的请求会被拦截。
- 该模式实现了“会话 + JWT”的混合方案：会话用于短期状态保持，JWT 用于无状态接口鉴权。

章节来源
- [apps/server-express/src/service/auth/index.ts](file://apps/server-express/src/service/auth/index.ts#L1-L107)
- [apps/server-express/src/utils/common.ts](file://apps/server-express/src/utils/common.ts#L1-L59)
- [apps/server-express/src/index.ts](file://apps/server-express/src/index.ts#L1-L80)

### 数据模型与索引
- Users：包含唯一索引 username 与可空 email。
- UsersIdentities：包含 provider 与 password_hash/salt 字段，用于本地密码认证。
- 迁移记录显示：
  - 初始创建 Users 与 UsersIdentities 表
  - 添加 salt 字段
  - 将 email 设为可空
  - 删除冗余列 provider_user_id

章节来源
- [apps/server-express/db/prisma/schema.prisma](file://apps/server-express/db/prisma/schema.prisma#L1-L34)
- [apps/server-express/db/prisma/migrations/20250524021739_init_user/migration.sql](file://apps/server-express/db/prisma/migrations/20250524021739_init_user/migration.sql#L1-L32)
- [apps/server-express/db/prisma/migrations/20250524085854_add_user_salt/migration.sql](file://apps/server-express/db/prisma/migrations/20250524085854_add_user_salt/migration.sql#L1-L2)
- [apps/server-express/db/prisma/migrations/20250524095442_email_un_required/migration.sql](file://apps/server-express/db/prisma/migrations/20250524095442_email_un_required/migration.sql#L1-L2)
- [apps/server-express/db/prisma/migrations/20250524095637_del_unuse_column/migration.sql](file://apps/server-express/db/prisma/migrations/20250524095637_del_unuse_column/migration.sql#L1-L8)

## 依赖关系分析
- Passport 依赖本地策略模块提供 verify 回调。
- 本地策略依赖 Prisma 客户端与通用工具（PBKDF2）。
- 认证服务依赖 Passport、本地策略与通用工具。
- 会话中间件依赖 Cookie 解析与 Redis 连接（用于缓存）。
- JWT 中间件依赖环境变量中的密钥与过期时间配置。

```mermaid
graph LR
IDX["index.ts"] --> PASS["plugin/passport.ts"]
IDX --> SES["express-session"]
IDX --> JWT["express-jwt"]
AUTH["routes/auth.ts"] --> SVC["service/auth/index.ts"]
SVC --> STR["service/auth/stragety-pwd.ts"]
STR --> PRISMA["db/prisma/client"]
STR --> UTIL["utils/common.ts"]
PASS --> REDIS["plugin/redisCache.ts"]
PASS --> LOG["plugin/logger.ts"]
SVC --> LOG
```

图表来源
- [apps/server-express/src/index.ts](file://apps/server-express/src/index.ts#L1-L80)
- [apps/server-express/src/routes/auth.ts](file://apps/server-express/src/routes/auth.ts#L1-L122)
- [apps/server-express/src/service/auth/index.ts](file://apps/server-express/src/service/auth/index.ts#L1-L107)
- [apps/server-express/src/service/auth/stragety-pwd.ts](file://apps/server-express/src/service/auth/stragety-pwd.ts#L1-L44)
- [apps/server-express/src/plugin/passport.ts](file://apps/server-express/src/plugin/passport.ts#L1-L35)
- [apps/server-express/src/plugin/redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts#L1-L91)
- [apps/server-express/src/utils/common.ts](file://apps/server-express/src/utils/common.ts#L1-L59)
- [apps/server-express/src/plugin/logger.ts](file://apps/server-express/src/plugin/logger.ts#L1-L45)

章节来源
- [apps/server-express/src/index.ts](file://apps/server-express/src/index.ts#L1-L80)
- [apps/server-express/src/service/auth/index.ts](file://apps/server-express/src/service/auth/index.ts#L1-L107)

## 性能考量
- Redis 缓存命中率优化
  - 反序列化阶段优先命中缓存，未命中时写入缓存并设置合理 TTL（当前代码示例为 1 小时）。
  - 当 Redis 不可用时自动降级，避免阻塞请求。
- 数据库查询优化
  - Users 表已对 username 建唯一索引，建议在 UsersIdentities 上对 user_id 与 provider 建复合索引，加速本地认证查询。
  - PBKDF2 参数（迭代次数、哈希长度）已在通用工具中固定，可根据硬件能力评估是否调整。
- 会话存储
  - 当前使用内存会话，建议在生产环境切换为 Redis 会话存储，以支持水平扩展与高可用。
- 接口限流
  - 已启用 express-rate-limit，防止暴力破解与高频请求。

章节来源
- [apps/server-express/src/plugin/passport.ts](file://apps/server-express/src/plugin/passport.ts#L1-L35)
- [apps/server-express/src/plugin/redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts#L1-L91)
- [apps/server-express/src/utils/common.ts](file://apps/server-express/src/utils/common.ts#L1-L59)
- [apps/server-express/src/index.ts](file://apps/server-express/src/index.ts#L1-L80)
- [apps/server-express/db/prisma/schema.prisma](file://apps/server-express/db/prisma/schema.prisma#L1-L34)

## 故障排查指南
- 会话丢失
  - 检查会话中间件是否在 passport.initialize()/passport.session() 之前正确启用。
  - 确认 Cookie 解析中间件已启用且浏览器允许第三方 Cookie（若跨域）。
  - 若使用 Redis 会话存储，请确认连接正常与键空间命名一致。
- 反序列化异常
  - 查看 deserializeUser 的日志输出，确认缓存键是否存在、Redis 是否可用。
  - 若 Redis 不可用，确认降级逻辑是否生效（当前代码会在不可用时跳过缓存）。
- 登录失败
  - 检查本地策略日志，确认用户名是否存在、身份记录是否存在、salt 与 password_hash 是否正确。
  - 确认 PBKDF2 生成的哈希与存储值一致。
- JWT 未生效
  - 确认 express-jwt 中间件已正确配置密钥与算法，并排除了认证接口路径。
  - 检查客户端是否携带正确的 Authorization 头与令牌格式。

章节来源
- [apps/server-express/src/index.ts](file://apps/server-express/src/index.ts#L1-L80)
- [apps/server-express/src/plugin/passport.ts](file://apps/server-express/src/plugin/passport.ts#L1-L35)
- [apps/server-express/src/service/auth/stragety-pwd.ts](file://apps/server-express/src/service/auth/stragety-pwd.ts#L1-L44)
- [apps/server-express/src/plugin/redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts#L1-L91)
- [apps/server-express/src/plugin/logger.ts](file://apps/server-express/src/plugin/logger.ts#L1-L45)
- [apps/server-express/src/utils/exceptions.ts](file://apps/server-express/src/utils/exceptions.ts#L1-L53)

## 结论
本项目在 server-express 中实现了较为完整的 Passport + JWT 认证体系：
- 本地策略通过 PBKDF2 实现安全的密码验证，并与数据库模型紧密配合。
- 会话序列化/反序列化结合 Redis 缓存，兼顾性能与可靠性。
- 登录成功后签发 JWT，配合全局 JWT 中间件实现无状态接口鉴权。
- 通过合理的日志与异常处理，提升了可观测性与可维护性。

## 附录
- 常用接口
  - POST /v1/auth/login/password：用户名+密码登录
  - POST /v1/auth/signup：邮箱+验证码+密码注册
  - POST /v1/auth/mail/code/:type：发送验证码
- 关键配置项
  - SERVER_SESSION_SECRET：会话签名密钥
  - SERVER_JWT_SALT：JWT 签名密钥
  - REDIS_URL：Redis 连接地址
  - SERVER_PORT：服务监听端口

章节来源
- [apps/server-express/src/routes/auth.ts](file://apps/server-express/src/routes/auth.ts#L1-L122)
- [apps/server-express/src/index.ts](file://apps/server-express/src/index.ts#L1-L80)
- [apps/server-express/src/plugin/redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts#L1-L91)
- [apps/server-express/src/utils/common.ts](file://apps/server-express/src/utils/common.ts#L1-L59)