# 认证API

<cite>
**本文引用的文件**
- [apps/server-express/src/routes/auth.ts](file://apps/server-express/src/routes/auth.ts)
- [apps/server-express/src/service/auth/index.ts](file://apps/server-express/src/service/auth/index.ts)
- [apps/server-express/src/service/auth/mail-verify.ts](file://apps/server-express/src/service/auth/mail-verify.ts)
- [apps/server-express/src/service/auth/stragety-pwd.ts](file://apps/server-express/src/service/auth/stragety-pwd.ts)
- [apps/server-express/src/plugin/passport.ts](file://apps/server-express/src/plugin/passport.ts)
- [apps/server-express/src/plugin/nodemailer.ts](file://apps/server-express/src/plugin/nodemailer.ts)
- [apps/server-express/src/plugin/redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts)
- [apps/server-express/src/utils/common.ts](file://apps/server-express/src/utils/common.ts)
- [apps/server-express/src/utils/exceptions.ts](file://apps/server-express/src/utils/exceptions.ts)
- [apps/server-express/db/prisma/schema.prisma](file://apps/server-express/db/prisma/schema.prisma)
- [apps/server-express/src/plugin/swagger.ts](file://apps/server-express/src/plugin/swagger.ts)
</cite>

## 目录
1. [简介](#简介)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [详细组件分析](#详细组件分析)
6. [依赖关系分析](#依赖关系分析)
7. [性能考虑](#性能考虑)
8. [故障排查指南](#故障排查指南)
9. [结论](#结论)
10. [附录](#附录)

## 简介
本文件面向开发者，提供认证API的完整说明，覆盖以下端点：
- POST /auth/login/{type}：支持 password 与 email 两种登录方式
- POST /auth/signup：用户注册（需邮箱验证码）
- POST /auth/mail/code/{type}：发送邮箱验证码（支持 registry 与 login 类型）

文档明确各端点的请求路径、请求体参数、数据格式、登录流程差异、注册邮箱验证机制、JWT 令牌生成与传递方式，并结合 Swagger 注解说明 HTTP 状态码（200/400/401）的含义。同时提供 curl 示例与成功/失败响应样例，解释验证码发送频率限制策略与错误处理机制。

## 项目结构
认证相关模块主要位于 apps/server-express/src 下，采用“路由层 -> 服务层 -> 插件/工具层”的分层设计：
- 路由层：定义 REST 接口与 Swagger 注解
- 服务层：实现业务逻辑（登录、注册、验证码发送与校验）
- 插件/工具层：Passport 策略、Redis 缓存、邮件发送、通用工具（JWT、PBKDF2）

```mermaid
graph TB
subgraph "Express 应用"
R["路由层<br/>/src/routes/auth.ts"]
S["服务层<br/>/src/service/auth/*"]
P["插件层<br/>/src/plugin/*"]
U["工具层<br/>/src/utils/*"]
end
R --> S
S --> P
S --> U
P --> U
```

图表来源
- [apps/server-express/src/routes/auth.ts](file://apps/server-express/src/routes/auth.ts#L1-L122)
- [apps/server-express/src/service/auth/index.ts](file://apps/server-express/src/service/auth/index.ts#L1-L107)
- [apps/server-express/src/plugin/passport.ts](file://apps/server-express/src/plugin/passport.ts#L1-L35)
- [apps/server-express/src/plugin/redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts#L1-L91)
- [apps/server-express/src/plugin/nodemailer.ts](file://apps/server-express/src/plugin/nodemailer.ts#L1-L43)
- [apps/server-express/src/utils/common.ts](file://apps/server-express/src/utils/common.ts#L1-L59)

章节来源
- [apps/server-express/src/routes/auth.ts](file://apps/server-express/src/routes/auth.ts#L1-L122)
- [apps/server-express/src/service/auth/index.ts](file://apps/server-express/src/service/auth/index.ts#L1-L107)

## 核心组件
- 登录接口：/auth/login/{type}
  - 支持类型：password（用户名+密码）、email（邮箱+验证码）
  - 请求体参数：当 type=password 时需要 username/password；当 type=email 时需要 email/code
  - 响应：成功返回 { code: 0, msg: "ok", data: { user, auth: { token } } }，失败返回 { code, msg }
- 注册接口：/auth/signup
  - 请求体参数：username、password、email、code
  - 响应：成功返回 { code: 0, msg: "ok" }，失败返回 { code, msg }
- 验证码接口：/auth/mail/code/{type}
  - 参数：type ∈ {registry, login}
  - 请求体参数：email
  - 响应：成功返回 { code: 0, msg: "ok" }，失败返回 { code, msg }

章节来源
- [apps/server-express/src/routes/auth.ts](file://apps/server-express/src/routes/auth.ts#L1-L122)
- [apps/server-express/src/service/auth/index.ts](file://apps/server-express/src/service/auth/index.ts#L1-L107)
- [apps/server-express/src/service/auth/mail-verify.ts](file://apps/server-express/src/service/auth/mail-verify.ts#L1-L75)

## 架构总览
认证流程涉及 Passport 本地策略、PBKDF2 密码哈希、Redis 缓存验证码、SMTP 邮件发送与 JWT 签发。

```mermaid
sequenceDiagram
participant C as "客户端"
participant R as "路由层<br/>/src/routes/auth.ts"
participant S as "服务层<br/>/src/service/auth/*"
participant P as "Passport 策略<br/>/src/service/auth/stragety-pwd.ts"
participant DB as "Prisma 客户端"
participant RC as "Redis 缓存<br/>/src/plugin/redisCache.ts"
participant NM as "邮件发送<br/>/src/plugin/nodemailer.ts"
rect rgb(255,255,255)
Note over C,R : 登录password
C->>R : POST /auth/login/password
R->>S : 调用 signin()
S->>P : passport.authenticate('local')
P->>DB : 查询用户与凭据
DB-->>P : 用户信息
P-->>S : 验证通过/失败
S-->>R : 返回 { user, auth : { token } }
R-->>C : 200 { code, msg, data }
end
rect rgb(255,255,255)
Note over C,R : 登录email
C->>R : POST /auth/login/email
R->>S : 调用 sigininByEmail(email, code)
S->>RC : verifyCode(email, 'login', code)
RC-->>S : 校验结果
S->>DB : 查询用户
DB-->>S : 用户信息
S-->>R : 返回 { user, auth : { token } }
R-->>C : 200 { code, msg, data }
end
rect rgb(255,255,255)
Note over C,R : 注册
C->>R : POST /auth/signup
R->>S : 调用 singup({ username, password, email, code })
S->>RC : verifyCode(email, 'registry', code)
RC-->>S : 校验结果
S->>DB : 事务创建用户与身份记录
DB-->>S : 成功
S-->>R : 返回 { code : 0, msg : "ok" }
R-->>C : 200 { code, msg }
end
rect rgb(255,255,255)
Note over C,R : 发送验证码
C->>R : POST /auth/mail/code/{type}
R->>S : 调用 sendVerifyCode(email, type)
S->>RC : 检查冷却时间
S->>NM : 发送邮件
NM-->>S : 成功/失败
S->>RC : 存储验证码与时间戳
S-->>R : 返回 { code : 0, msg : "ok" }
R-->>C : 200 { code, msg }
end
```

图表来源
- [apps/server-express/src/routes/auth.ts](file://apps/server-express/src/routes/auth.ts#L1-L122)
- [apps/server-express/src/service/auth/index.ts](file://apps/server-express/src/service/auth/index.ts#L1-L107)
- [apps/server-express/src/service/auth/stragety-pwd.ts](file://apps/server-express/src/service/auth/stragety-pwd.ts#L1-L44)
- [apps/server-express/src/plugin/redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts#L1-L91)
- [apps/server-express/src/plugin/nodemailer.ts](file://apps/server-express/src/plugin/nodemailer.ts#L1-L43)

## 详细组件分析

### 登录接口：/auth/login/{type}
- 支持的登录类型
  - password：用户名+密码，使用 Passport 本地策略进行认证
  - email：邮箱+验证码，先校验验证码，再查询用户并签发 JWT
- 请求体参数
  - password：username、password
  - email：email、code
- 成功响应
  - 返回 { code: 0, msg: "ok", data: { user, auth: { token } } }
- 失败响应
  - 400：type 非法
  - 401：用户名或密码错误（password 场景）
  - 其他错误：{ code, msg }（来自异常处理）
- 流程差异
  - password：通过 Passport 策略校验用户名与密码，成功后使用 JWT 签发 token
  - email：先通过 Redis 验证码校验，再查询用户，最后签发 token

```mermaid
sequenceDiagram
participant C as "客户端"
participant R as "路由层"
participant S as "服务层"
participant P as "Passport 策略"
participant DB as "Prisma"
participant RC as "Redis"
C->>R : POST /auth/login/{type}
alt type=password
R->>S : signin()
S->>P : authenticate('local')
P->>DB : 查询用户与凭据
DB-->>P : 用户信息
P-->>S : 验证结果
S-->>R : { user, auth : { token } }
else type=email
R->>S : sigininByEmail(email, code)
S->>RC : verifyCode(...)
RC-->>S : 校验结果
S->>DB : 查询用户
DB-->>S : 用户信息
S-->>R : { user, auth : { token } }
else
R-->>C : 400 { code, msg }
end
R-->>C : 200 { code, msg, data }
```

图表来源
- [apps/server-express/src/routes/auth.ts](file://apps/server-express/src/routes/auth.ts#L1-L122)
- [apps/server-express/src/service/auth/index.ts](file://apps/server-express/src/service/auth/index.ts#L1-L107)
- [apps/server-express/src/service/auth/stragety-pwd.ts](file://apps/server-express/src/service/auth/stragety-pwd.ts#L1-L44)
- [apps/server-express/src/plugin/redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts#L1-L91)

章节来源
- [apps/server-express/src/routes/auth.ts](file://apps/server-express/src/routes/auth.ts#L1-L122)
- [apps/server-express/src/service/auth/index.ts](file://apps/server-express/src/service/auth/index.ts#L1-L107)
- [apps/server-express/src/service/auth/stragety-pwd.ts](file://apps/server-express/src/service/auth/stragety-pwd.ts#L1-L44)

### 注册接口：/auth/signup
- 请求体参数
  - username、password、email、code
- 注册流程
  - 校验必填参数
  - 使用 Redis 验证码校验（type=registry）
  - 使用 PBKDF2 生成盐与哈希，开启 Prisma 事务
  - 创建用户与身份记录（provider=password，保存 salt 与 password_hash）
- 成功响应
  - 返回 { code: 0, msg: "ok" }
- 失败响应
  - { code, msg }（包括参数缺失、验证码错误、哈希失败、数据库错误等）

```mermaid
flowchart TD
Start(["进入 /auth/signup"]) --> CheckParams["校验必填参数"]
CheckParams --> ParamsOK{"参数齐全？"}
ParamsOK --> |否| ErrParams["抛出参数缺失错误"]
ParamsOK --> |是| VerifyCode["verifyCode(email,'registry',code)"]
VerifyCode --> CodeOK{"验证码有效？"}
CodeOK --> |否| ErrCode["抛出验证码错误"]
CodeOK --> |是| HashPwd["pbkdf2(password,salt)"]
HashPwd --> HashOK{"哈希成功？"}
HashOK --> |否| ErrHash["抛出哈希错误"]
HashOK --> Txn["Prisma 事务：创建用户与身份记录"]
Txn --> Done(["返回 { code: 0, msg: 'ok' }"])
ErrParams --> End(["结束"])
ErrCode --> End
ErrHash --> End
```

图表来源
- [apps/server-express/src/service/auth/index.ts](file://apps/server-express/src/service/auth/index.ts#L1-L107)
- [apps/server-express/src/utils/common.ts](file://apps/server-express/src/utils/common.ts#L1-L59)
- [apps/server-express/src/service/auth/mail-verify.ts](file://apps/server-express/src/service/auth/mail-verify.ts#L1-L75)

章节来源
- [apps/server-express/src/service/auth/index.ts](file://apps/server-express/src/service/auth/index.ts#L1-L107)
- [apps/server-express/src/utils/common.ts](file://apps/server-express/src/utils/common.ts#L1-L59)

### 验证码接口：/auth/mail/code/{type}
- 支持的 type
  - registry：注册场景
  - login：登录场景
- 请求体参数
  - email
- 发送策略
  - 检查 Redis 中是否存在该邮箱的验证码记录，若存在且距离上次发送小于 55 秒，则拒绝重复发送
  - 生成 6 位随机验证码，发送邮件（主题与内容由模板化字符串组成），并将验证码与当前时间戳写入 Redis，有效期 5 分钟
- 成功响应
  - 返回 { code: 0, msg: "ok" }
- 失败响应
  - { code, msg }（包括未知类型、用户已存在、邮件发送失败、冷却时间未过等）

```mermaid
flowchart TD
Enter(["进入 /auth/mail/code/{type}"]) --> ValidateType["校验 type ∈ {registry, login}"]
ValidateType --> TypeOK{"type 合法？"}
TypeOK --> |否| ErrType["抛出未知邮件类型"]
TypeOK --> |是| CheckDup["检查 Redis 冷却时间"]
CheckDup --> Cooldown{"冷却时间已过？"}
Cooldown --> |否| ErrCooldown["抛出验证码已发送，请稍后再试"]
Cooldown --> |是| CheckUser["根据 type 检查用户状态"]
CheckUser --> Registry{"type=registry？"}
Registry --> |是| Exists{"用户已存在？"}
Exists --> |是| ErrExists["抛出用户已存在"]
Exists --> |否| GenCode["生成验证码"]
Registry --> |否| GenCode
GenCode --> SendMail["sendMail(email, {subject,html})"]
SendMail --> MailOK{"发送成功？"}
MailOK --> |否| ErrMail["抛出邮件发送失败"]
MailOK --> Store["setCache(key,{code,cti},300)"]
Store --> Done(["返回 { code: 0, msg: 'ok' }"])
ErrType --> End(["结束"])
ErrCooldown --> End
ErrExists --> End
ErrMail --> End
```

图表来源
- [apps/server-express/src/service/auth/mail-verify.ts](file://apps/server-express/src/service/auth/mail-verify.ts#L1-L75)
- [apps/server-express/src/plugin/nodemailer.ts](file://apps/server-express/src/plugin/nodemailer.ts#L1-L43)
- [apps/server-express/src/plugin/redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts#L1-L91)

章节来源
- [apps/server-express/src/service/auth/mail-verify.ts](file://apps/server-express/src/service/auth/mail-verify.ts#L1-L75)
- [apps/server-express/src/plugin/nodemailer.ts](file://apps/server-express/src/plugin/nodemailer.ts#L1-L43)
- [apps/server-express/src/plugin/redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts#L1-L91)

### JWT 令牌生成与传递
- 生成方式
  - 登录成功后，使用通用工具函数签发 JWT，配置过期时间与随机 jti
- 传递方式
  - 在登录成功响应的数据中返回 { auth: { token } }，客户端应将其保存并在后续请求头中携带（通常为 Authorization: Bearer <token>）
- 配置项
  - 过期时间与密钥来源于环境变量（SERVER_JWT_EXP、SERVER_JWT_SALT）

章节来源
- [apps/server-express/src/utils/common.ts](file://apps/server-express/src/utils/common.ts#L1-L59)
- [apps/server-express/src/service/auth/index.ts](file://apps/server-express/src/service/auth/index.ts#L1-L107)

### Swagger 注解与状态码
- /auth/login/{type}
  - 200：登录成功
  - 400：登录类型非法
  - 401：用户名或密码错误
- /auth/signup
  - 200：注册成功
- /auth/mail/code/{type}
  - 200：验证码发送成功
- 其他错误：统一返回 { code, msg }，由全局异常处理器转换为标准响应

章节来源
- [apps/server-express/src/routes/auth.ts](file://apps/server-express/src/routes/auth.ts#L1-L122)
- [apps/server-express/src/utils/exceptions.ts](file://apps/server-express/src/utils/exceptions.ts#L1-L53)

## 依赖关系分析
- 路由层依赖服务层；服务层依赖 Passport 策略、Redis 缓存、邮件发送与通用工具
- Passport 策略依赖 Prisma 客户端与 PBKDF2 工具
- 验证码模块依赖 Redis 缓存与邮件发送
- 数据模型由 Prisma Schema 定义

```mermaid
graph LR
Routes["/src/routes/auth.ts"] --> Service["/src/service/auth/index.ts"]
Service --> Strategy["/src/service/auth/stragety-pwd.ts"]
Service --> MailVerify["/src/service/auth/mail-verify.ts"]
Strategy --> Prisma["Prisma Client"]
Strategy --> Common["/src/utils/common.ts"]
MailVerify --> Redis["/src/plugin/redisCache.ts"]
MailVerify --> Nodemailer["/src/plugin/nodemailer.ts"]
Routes --> Passport["/src/plugin/passport.ts"]
Passport --> Redis
```

图表来源
- [apps/server-express/src/routes/auth.ts](file://apps/server-express/src/routes/auth.ts#L1-L122)
- [apps/server-express/src/service/auth/index.ts](file://apps/server-express/src/service/auth/index.ts#L1-L107)
- [apps/server-express/src/service/auth/stragety-pwd.ts](file://apps/server-express/src/service/auth/stragety-pwd.ts#L1-L44)
- [apps/server-express/src/service/auth/mail-verify.ts](file://apps/server-express/src/service/auth/mail-verify.ts#L1-L75)
- [apps/server-express/src/plugin/passport.ts](file://apps/server-express/src/plugin/passport.ts#L1-L35)
- [apps/server-express/src/plugin/redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts#L1-L91)
- [apps/server-express/src/plugin/nodemailer.ts](file://apps/server-express/src/plugin/nodemailer.ts#L1-L43)
- [apps/server-express/src/utils/common.ts](file://apps/server-express/src/utils/common.ts#L1-L59)

章节来源
- [apps/server-express/src/routes/auth.ts](file://apps/server-express/src/routes/auth.ts#L1-L122)
- [apps/server-express/src/service/auth/index.ts](file://apps/server-express/src/service/auth/index.ts#L1-L107)
- [apps/server-express/src/service/auth/stragety-pwd.ts](file://apps/server-express/src/service/auth/stragety-pwd.ts#L1-L44)
- [apps/server-express/src/service/auth/mail-verify.ts](file://apps/server-express/src/service/auth/mail-verify.ts#L1-L75)
- [apps/server-express/src/plugin/passport.ts](file://apps/server-express/src/plugin/passport.ts#L1-L35)
- [apps/server-express/src/plugin/redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts#L1-L91)
- [apps/server-express/src/plugin/nodemailer.ts](file://apps/server-express/src/plugin/nodemailer.ts#L1-L43)
- [apps/server-express/src/utils/common.ts](file://apps/server-express/src/utils/common.ts#L1-L59)

## 性能考虑
- Redis 缓存
  - 验证码与会话缓存均依赖 Redis，若 Redis 不可用，系统会降级为“跳过缓存”策略，但仍可正常运行
  - 建议确保 Redis 连接稳定，避免频繁重连导致延迟
- 邮件发送
  - SMTP 发送为同步阻塞操作，建议在高并发场景下增加队列或异步处理
- 密码哈希
  - PBKDF2 参数固定，计算成本较高，注意控制登录并发与限流策略
- 会话序列化
  - Passport 的序列化/反序列化会尝试从 Redis 读取用户缓存，减少数据库压力

章节来源
- [apps/server-express/src/plugin/redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts#L1-L91)
- [apps/server-express/src/plugin/passport.ts](file://apps/server-express/src/plugin/passport.ts#L1-L35)
- [apps/server-express/src/utils/common.ts](file://apps/server-express/src/utils/common.ts#L1-L59)

## 故障排查指南
- 常见错误与定位
  - 验证码发送过于频繁：检查 Redis 中的冷却键与时间戳，确认是否超过 55 秒
  - 验证码错误：核对 Redis 中存储的验证码与用户输入是否一致
  - 用户名或密码错误：确认 Passport 策略中 PBKDF2 哈希是否匹配
  - 邮件发送失败：检查 SMTP 配置与网络连通性
  - 会话缓存不可用：确认 Redis 是否连接成功，日志中是否有错误提示
- 统一异常处理
  - 所有业务异常最终由全局异常处理器转换为 { code, msg } 标准响应
  - 401 权限类错误会被特殊处理为“暂无权限”

章节来源
- [apps/server-express/src/service/auth/mail-verify.ts](file://apps/server-express/src/service/auth/mail-verify.ts#L1-L75)
- [apps/server-express/src/service/auth/stragety-pwd.ts](file://apps/server-express/src/service/auth/stragety-pwd.ts#L1-L44)
- [apps/server-express/src/plugin/nodemailer.ts](file://apps/server-express/src/plugin/nodemailer.ts#L1-L43)
- [apps/server-express/src/plugin/redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts#L1-L91)
- [apps/server-express/src/utils/exceptions.ts](file://apps/server-express/src/utils/exceptions.ts#L1-L53)

## 结论
本认证API提供了完整的登录、注册与验证码发送能力，采用 Passport 本地策略与 PBKDF2 哈希保障安全，结合 Redis 缓存与 SMTP 邮件实现高效可靠的用户体验。通过清晰的 Swagger 注解与统一的响应格式，开发者可快速集成并扩展认证功能。

## 附录

### API 定义与示例

- 登录（密码）
  - 方法与路径：POST /auth/login/password
  - 请求体参数：username、password
  - 成功响应：{ code: 0, msg: "ok", data: { user, auth: { token } } }
  - 失败响应：{ code, msg }（400/401 或其他错误）
  - curl 示例：
    - curl -X POST http://localhost:3000/auth/login/password -H "Content-Type: application/json" -d '{"username":"test","password":"pwd"}'

- 登录（邮箱验证码）
  - 方法与路径：POST /auth/login/email
  - 请求体参数：email、code
  - 成功响应：{ code: 0, msg: "ok", data: { user, auth: { token } } }
  - 失败响应：{ code, msg }（400/401 或其他错误）
  - curl 示例：
    - curl -X POST http://localhost:3000/auth/login/email -H "Content-Type: application/json" -d '{"email":"test@example.com","code":"123456"}'

- 注册
  - 方法与路径：POST /auth/signup
  - 请求体参数：username、password、email、code
  - 成功响应：{ code: 0, msg: "ok" }
  - 失败响应：{ code, msg }
  - curl 示例：
    - curl -X POST http://localhost:3000/auth/signup -H "Content-Type: application/json" -d '{"username":"test","password":"pwd","email":"test@example.com","code":"123456"}'

- 发送验证码
  - 方法与路径：POST /auth/mail/code/{type}
  - 路径参数：type ∈ {registry, login}
  - 请求体参数：email
  - 成功响应：{ code: 0, msg: "ok" }
  - 失败响应：{ code, msg }
  - curl 示例：
    - curl -X POST http://localhost:3000/auth/mail/code/registry -H "Content-Type: application/json" -d '{"email":"test@example.com"}'

章节来源
- [apps/server-express/src/routes/auth.ts](file://apps/server-express/src/routes/auth.ts#L1-L122)
- [apps/server-express/src/service/auth/index.ts](file://apps/server-express/src/service/auth/index.ts#L1-L107)
- [apps/server-express/src/service/auth/mail-verify.ts](file://apps/server-express/src/service/auth/mail-verify.ts#L1-L75)

### 数据模型概览
- Users：用户基本信息（id、username、email、is_active、profile_picture_url、bio、settings、created_at、updated_at）
- UsersIdentities：用户身份信息（id、user_id、provider、access_token、refresh_token、expires_at、salt、password_hash、created_at、updated_at）

章节来源
- [apps/server-express/db/prisma/schema.prisma](file://apps/server-express/db/prisma/schema.prisma#L1-L35)

### Swagger 文档
- Swagger 配置指向编译后的路由文件路径，确保在构建后访问 /api-docs 查看接口文档

章节来源
- [apps/server-express/src/plugin/swagger.ts](file://apps/server-express/src/plugin/swagger.ts#L1-L15)