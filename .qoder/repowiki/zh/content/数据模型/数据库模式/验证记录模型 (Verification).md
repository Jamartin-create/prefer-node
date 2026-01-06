# 验证记录模型（Verification）

<cite>
**本文引用的文件**
- [apps/server-express/src/service/auth/mail-verify.ts](file://apps/server-express/src/service/auth/mail-verify.ts)
- [apps/server-express/src/service/auth/index.ts](file://apps/server-express/src/service/auth/index.ts)
- [apps/server-express/src/routes/auth.ts](file://apps/server-express/src/routes/auth.ts)
- [apps/server-express/db/prisma/schema.prisma](file://apps/server-express/db/prisma/schema.prisma)
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma)
- [apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-49-16.048Z.sql](file://apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-49-16.048Z.sql)
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts)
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
本技术文档聚焦于“验证记录模型（Verification）”的设计与实现，重点解释以下方面：
- identifier 与 value 字段的组合用途：identifier 存储邮箱地址，value 存储验证码或令牌。
- expiresAt 字段在安全时效控制中的关键作用，防止凭证被长期滥用。
- createdAt/updatedAt 时间戳在审计与调试中的价值。
- 结合 mail-verify.ts 服务逻辑，说明该模型如何支撑注册验证、登录验证等核心流程。
- 提供数据库查询示例，说明如何验证一个验证码的有效性。

## 项目结构
本仓库包含两套认证实现：
- 基于 Prisma 的 Express 实现（apps/server-express）
- 基于 Better Auth 的实现（apps/server-express-better-auth）

两者均定义了 Verification 模型，但前者在运行时通过 Redis 缓存管理验证码，后者在数据库中持久化存储验证码记录。

```mermaid
graph TB
subgraph "Express 实现"
A["mail-verify.ts<br/>发送/校验验证码Redis 缓存"]
B["auth 路由<br/>/auth/mail/code/:type"]
C["auth 服务入口<br/>signinByEmail/singup"]
end
subgraph "Prisma Schema"
D["schema.prisma<br/>Verification 模型"]
end
subgraph "Better Auth 实现"
E["better-auth/index.ts<br/>配置 emailAndPassword 等"]
F["migration SQL<br/>verification 表结构"]
end
A --> D
B --> A
C --> A
E --> F
```

图表来源
- [apps/server-express/src/service/auth/mail-verify.ts](file://apps/server-express/src/service/auth/mail-verify.ts#L1-L74)
- [apps/server-express/src/routes/auth.ts](file://apps/server-express/src/routes/auth.ts#L87-L121)
- [apps/server-express/src/service/auth/index.ts](file://apps/server-express/src/service/auth/index.ts#L1-L90)
- [apps/server-express/db/prisma/schema.prisma](file://apps/server-express/db/prisma/schema.prisma#L1-L35)
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L62-L71)
- [apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-49-16.048Z.sql](file://apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-49-16.048Z.sql#L1-L7)
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L1-L43)

章节来源
- [apps/server-express/src/service/auth/mail-verify.ts](file://apps/server-express/src/service/auth/mail-verify.ts#L1-L74)
- [apps/server-express/src/routes/auth.ts](file://apps/server-express/src/routes/auth.ts#L87-L121)
- [apps/server-express/src/service/auth/index.ts](file://apps/server-express/src/service/auth/index.ts#L1-L90)
- [apps/server-express/db/prisma/schema.prisma](file://apps/server-express/db/prisma/schema.prisma#L1-L35)
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L62-L71)
- [apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-49-16.048Z.sql](file://apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-49-16.048Z.sql#L1-L7)
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L1-L43)

## 核心组件
- 验证记录模型（Verification）
  - 字段定义：id、identifier、value、expiresAt、createdAt、updatedAt
  - 数据库映射：Prisma 模型与 MySQL 迁移表结构一致
- 邮件验证码服务（mail-verify.ts）
  - 发送验证码：限制发送频率、邮件发送、缓存验证码
  - 校验验证码：从缓存读取并比对，命中后删除缓存
- 认证服务入口（auth 服务）
  - 登录邮箱验证码校验
  - 注册流程中的验证码校验
- Better Auth 配置
  - emailAndPassword 配置项，可扩展为使用 Verification 表进行验证码持久化

章节来源
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L62-L71)
- [apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-49-16.048Z.sql](file://apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-49-16.048Z.sql#L1-L7)
- [apps/server-express/src/service/auth/mail-verify.ts](file://apps/server-express/src/service/auth/mail-verify.ts#L1-L74)
- [apps/server-express/src/service/auth/index.ts](file://apps/server-express/src/service/auth/index.ts#L1-L90)
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L1-L43)

## 架构总览
下图展示了验证码从发送到校验的关键交互路径，以及与数据库/缓存的关系。

```mermaid
sequenceDiagram
participant Client as "客户端"
participant Route as "路由层<br/>/auth/mail/code/ : type"
participant MailSvc as "邮件验证码服务<br/>mail-verify.ts"
participant Cache as "Redis 缓存"
participant DB as "Prisma 客户端"
Client->>Route : "POST /auth/mail/code/ : type"
Route->>MailSvc : "sendVerifyCode(email, type)"
MailSvc->>Cache : "setCache(key, {code, cti}, ttl)"
MailSvc-->>Route : "发送成功"
Route-->>Client : "返回成功"
Client->>Route : "提交验证码"
Route->>MailSvc : "verifyCode(email, type, code)"
MailSvc->>Cache : "getCache(key)"
alt "命中且匹配"
MailSvc->>Cache : "deleteCache(key)"
MailSvc-->>Route : "true"
else "未命中或不匹配"
MailSvc-->>Route : "false"
end
Route-->>Client : "返回校验结果"
```

图表来源
- [apps/server-express/src/routes/auth.ts](file://apps/server-express/src/routes/auth.ts#L87-L121)
- [apps/server-express/src/service/auth/mail-verify.ts](file://apps/server-express/src/service/auth/mail-verify.ts#L1-L74)

## 详细组件分析

### 验证记录模型（Verification）设计
- 字段语义
  - id：唯一标识
  - identifier：标识符，用于区分不同业务场景的主体，如邮箱地址
  - value：值，存储验证码或一次性令牌
  - expiresAt：过期时间，用于安全时效控制
  - createdAt/updatedAt：审计与调试用的时间戳
- 数据库映射
  - Prisma 模型与 MySQL 迁移表结构一致，确保字段类型与约束匹配
- 与 Better Auth 的关系
  - Better Auth 的 emailAndPassword 默认不发送验证邮件，可通过配置扩展为使用 Verification 表进行持久化验证码

```mermaid
erDiagram
VERIFICATION {
string id PK
string identifier
string value
datetime expiresAt
datetime createdAt
datetime updatedAt
}
```

图表来源
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L62-L71)
- [apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-49-16.048Z.sql](file://apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-49-16.048Z.sql#L1-L7)

章节来源
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L62-L71)
- [apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-49-16.048Z.sql](file://apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-49-16.048Z.sql#L1-L7)

### 邮件验证码服务（mail-verify.ts）
- 发送验证码
  - 限制发送频率（同一类型+邮箱在一定时间窗口内不可重复发送）
  - 生成随机验证码并发送邮件
  - 将验证码写入 Redis 缓存，设置 TTL
- 校验验证码
  - 从 Redis 读取缓存，比对验证码
  - 成功后删除缓存，避免重复使用

```mermaid
flowchart TD
Start(["开始"]) --> CheckType["校验 type 是否合法"]
CheckType --> GenKey["生成缓存键 key = verify_code_{type}:{email}"]
GenKey --> LoadCache["读取缓存"]
LoadCache --> Throttle{"是否在冷却时间内？"}
Throttle --> |是| ErrThrottle["抛出发送过于频繁错误"]
Throttle --> |否| SendMail["生成验证码并发送邮件"]
SendMail --> SaveCache["写入缓存 {code, cti} 并设置 TTL"]
SaveCache --> End(["结束"])
subgraph "校验流程"
VStart(["开始"]) --> VLoad["读取缓存"]
VLoad --> Exists{"是否存在缓存？"}
Exists --> |否| VFail["返回 false"]
Exists --> |是| Compare["比对验证码"]
Compare --> Match{"是否匹配？"}
Match --> |是| Delete["删除缓存"] --> VTrue["返回 true"]
Match --> |否| VFail
end
```

图表来源
- [apps/server-express/src/service/auth/mail-verify.ts](file://apps/server-express/src/service/auth/mail-verify.ts#L1-L74)

章节来源
- [apps/server-express/src/service/auth/mail-verify.ts](file://apps/server-express/src/service/auth/mail-verify.ts#L1-L74)

### 认证服务入口（auth 服务）
- 登录邮箱验证码校验
  - 调用 verifyCode(email, 'login', code)，成功后继续登录流程
- 注册流程中的验证码校验
  - 在注册前调用 verifyCode(email, 'registry', code)，校验通过后继续创建用户

```mermaid
sequenceDiagram
participant Client as "客户端"
participant AuthSvc as "auth 服务入口"
participant MailSvc as "mail-verify.ts"
participant Cache as "Redis 缓存"
Client->>AuthSvc : "登录请求邮箱+验证码"
AuthSvc->>MailSvc : "verifyCode(email, 'login', code)"
MailSvc->>Cache : "getCache(key)"
alt "匹配"
MailSvc-->>AuthSvc : "true"
AuthSvc-->>Client : "登录成功"
else "不匹配"
MailSvc-->>AuthSvc : "false"
AuthSvc-->>Client : "验证码错误"
end
```

图表来源
- [apps/server-express/src/service/auth/index.ts](file://apps/server-express/src/service/auth/index.ts#L1-L90)
- [apps/server-express/src/service/auth/mail-verify.ts](file://apps/server-express/src/service/auth/mail-verify.ts#L1-L74)

章节来源
- [apps/server-express/src/service/auth/index.ts](file://apps/server-express/src/service/auth/index.ts#L1-L90)

### Better Auth 集成点
- Better Auth 配置中 emailAndPassword.enabled=true，当前示例未启用发送验证邮件
- 可通过扩展 Better Auth 的验证流程，将验证码持久化到 Verification 表，以统一管理临时凭证

章节来源
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L1-L43)

## 依赖关系分析
- 组件耦合
  - 路由层依赖邮件验证码服务
  - 邮件验证码服务依赖 Redis 缓存与邮件插件
  - 认证服务入口依赖邮件验证码服务
  - Better Auth 通过 Prisma 适配器连接数据库，Verification 表为其提供数据模型基础
- 外部依赖
  - Redis：验证码缓存与 TTL 控制
  - 邮件服务：发送验证码
  - Prisma：数据库访问与模型映射

```mermaid
graph LR
Route["auth 路由"] --> MailSvc["mail-verify.ts"]
MailSvc --> Redis["Redis 缓存"]
MailSvc --> MailPlugin["邮件插件"]
AuthSvc["auth 服务入口"] --> MailSvc
BetterAuth["better-auth 配置"] --> Prisma["Prisma 适配器"]
Prisma --> DB["MySQL 数据库"]
BetterAuth --> VerModel["Verification 模型"]
```

图表来源
- [apps/server-express/src/routes/auth.ts](file://apps/server-express/src/routes/auth.ts#L87-L121)
- [apps/server-express/src/service/auth/mail-verify.ts](file://apps/server-express/src/service/auth/mail-verify.ts#L1-L74)
- [apps/server-express/src/service/auth/index.ts](file://apps/server-express/src/service/auth/index.ts#L1-L90)
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L1-L43)
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L62-L71)

章节来源
- [apps/server-express/src/routes/auth.ts](file://apps/server-express/src/routes/auth.ts#L87-L121)
- [apps/server-express/src/service/auth/mail-verify.ts](file://apps/server-express/src/service/auth/mail-verify.ts#L1-L74)
- [apps/server-express/src/service/auth/index.ts](file://apps/server-express/src/service/auth/index.ts#L1-L90)
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L1-L43)
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L62-L71)

## 性能考量
- 缓存优先策略
  - 验证码采用 Redis 缓存，避免频繁数据库写入，降低延迟与压力
- TTL 设计
  - 验证码 TTL 通常较短（如 5 分钟），减少资源占用与安全风险
- 发送频率限制
  - 同一类型+邮箱在冷却窗口内不可重复发送，防止滥用与抖动
- 数据库查询优化
  - Verification 表建议在 identifier 上建立索引，便于按主体快速检索
  - 查询时应同时检查 expiresAt，避免扫描过期记录

## 故障排查指南
- 验证码发送过于频繁
  - 现象：提示“验证码已发送，请稍后再试”
  - 排查：确认缓存键是否存在、冷却时间是否生效
  - 参考路径：[apps/server-express/src/service/auth/mail-verify.ts](file://apps/server-express/src/service/auth/mail-verify.ts#L1-L74)
- 验证码错误
  - 现象：登录/注册时报错“验证码错误”
  - 排查：确认验证码是否正确、是否已被使用（缓存已删除）、是否过期
  - 参考路径：[apps/server-express/src/service/auth/index.ts](file://apps/server-express/src/service/auth/index.ts#L1-L90)
- 邮件发送失败
  - 现象：日志记录发送失败
  - 排查：检查邮件插件配置、网络连通性
  - 参考路径：[apps/server-express/src/service/auth/mail-verify.ts](file://apps/server-express/src/service/auth/mail-verify.ts#L1-L74)
- Better Auth 验证邮件未发送
  - 现象：emailAndPassword.sendVerificationEmail=false
  - 排查：根据业务需求开启发送或扩展为使用 Verification 表
  - 参考路径：[apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L1-L43)

章节来源
- [apps/server-express/src/service/auth/mail-verify.ts](file://apps/server-express/src/service/auth/mail-verify.ts#L1-L74)
- [apps/server-express/src/service/auth/index.ts](file://apps/server-express/src/service/auth/index.ts#L1-L90)
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L1-L43)

## 结论
- Verification 模型通过 identifier/value/expiresAt 的组合，为邮箱验证码、密码重置链接等临时凭证提供了清晰的数据结构与安全控制。
- 在 Express 实现中，验证码通过 Redis 缓存管理，具备高并发与低延迟特性；在 Better Auth 中，Verification 模型为扩展持久化验证码提供了基础。
- createdAt/updatedAt 为审计与调试提供了时间维度信息，有助于定位问题与合规追踪。
- 建议在数据库侧对 identifier 建立索引，并在查询时结合 expiresAt 过滤，确保性能与安全兼顾。

## 附录

### identifier 与 value 字段的组合用途
- identifier：存储邮箱地址等主体标识，用于区分不同业务场景（如注册、登录）
- value：存储验证码或一次性令牌，支持一次性使用与过期控制

章节来源
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L62-L71)

### expiresAt 字段的安全与时效控制
- 通过 expiresAt 防止验证码被长期滥用
- 在查询时应同时检查 expiresAt，避免使用过期记录

章节来源
- [apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-49-16.048Z.sql](file://apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-49-16.048Z.sql#L1-L7)

### createdAt/updatedAt 的审计与调试价值
- createdAt/updatedAt 记录凭证创建与更新时间，便于审计与问题回溯

章节来源
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L62-L71)

### 如何验证一个验证码的有效性（数据库查询示例）
- 查询条件
  - identifier = 邮箱地址
  - value = 用户输入验证码
  - expiresAt > 当前时间
- 建议索引
  - 在 identifier 上建立索引，提升按主体检索效率
- 扩展建议
  - 对于 Better Auth，可在 emailAndPassword 流程中引入 Verification 表，统一管理临时凭证

章节来源
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L62-L71)
- [apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-49-16.048Z.sql](file://apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-49-16.048Z.sql#L1-L7)