# API路由

<cite>
**本文引用的文件**
- [apps/server-express/src/index.ts](file://apps/server-express/src/index.ts)
- [apps/server-express/src/routes/index.ts](file://apps/server-express/src/routes/index.ts)
- [apps/server-express/src/routes/auth.ts](file://apps/server-express/src/routes/auth.ts)
- [apps/server-express/src/routes/task.ts](file://apps/server-express/src/routes/task.ts)
- [apps/server-express/src/service/auth/index.ts](file://apps/server-express/src/service/auth/index.ts)
- [apps/server-express/src/service/auth/stragety-pwd.ts](file://apps/server-express/src/service/auth/stragety-pwd.ts)
- [apps/server-express/src/service/auth/mail-verify.ts](file://apps/server-express/src/service/auth/mail-verify.ts)
- [apps/server-express/src/utils/common.ts](file://apps/server-express/src/utils/common.ts)
- [apps/server-express/src/utils/exceptions.ts](file://apps/server-express/src/utils/exceptions.ts)
- [apps/server-express/src/plugin/passport.ts](file://apps/server-express/src/plugin/passport.ts)
- [apps/server-express/src/plugin/redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts)
- [apps/server-express/src/plugin/socket.io.ts](file://apps/server-express/src/plugin/socket.io.ts)
- [apps/server-express/src/plugin/swagger.ts](file://apps/server-express/src/plugin/swagger.ts)
- [apps/server-express/src/plugin/logger.ts](file://apps/server-express/src/plugin/logger.ts)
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
本文件系统性地文档化 server-express 应用的 API 路由结构与设计模式，重点覆盖：
- 路由注册机制：通过 routes/index.ts 聚合子路由并挂载到主应用。
- /auth 与 /tasks 两大路由模块的职责划分与请求处理逻辑。
- RESTful 接口设计规范：URL 命名、HTTP 方法使用、请求参数校验、响应格式统一（code/msg/data 结构）。
- 中间件权限控制与数据验证：基于 express-jwt 的鉴权、Passport 登录策略、Redis 缓存与日志。
- 自定义新 API 路由最佳实践：错误处理传递、日志记录、与服务层解耦。

## 项目结构
server-express 的路由采用“按模块分层”的组织方式：
- 应用入口负责中间件装配、全局异常捕获与路由挂载。
- routes/index.ts 负责聚合子路由，并暴露版本化前缀。
- 各业务模块（如 auth、task）在各自文件内定义路由与控制器逻辑。
- 服务层（service）封装业务逻辑，路由层仅做参数透传与结果包装。
- 插件层（passport、redis、socket.io、swagger、logger）提供横切能力。

```mermaid
graph TB
A["应用入口<br/>index.ts"] --> B["路由聚合<br/>routes/index.ts"]
B --> C["认证路由<br/>routes/auth.ts"]
B --> D["任务路由<br/>routes/task.ts"]
C --> E["认证服务<br/>service/auth/index.ts"]
E --> F["本地策略<br/>service/auth/stragety-pwd.ts"]
E --> G["邮件验证码<br/>service/auth/mail-verify.ts"]
E --> H["通用工具<br/>utils/common.ts"]
D --> I["Socket.IO 集成<br/>plugin/socket.io.ts"]
A --> J["全局异常处理<br/>utils/exceptions.ts"]
A --> K["Passport 中间件<br/>plugin/passport.ts"]
A --> L["Redis 缓存<br/>plugin/redisCache.ts"]
A --> M["Swagger 文档<br/>plugin/swagger.ts"]
A --> N["日志插件<br/>plugin/logger.ts"]
```

图表来源
- [apps/server-express/src/index.ts](file://apps/server-express/src/index.ts#L1-L80)
- [apps/server-express/src/routes/index.ts](file://apps/server-express/src/routes/index.ts#L1-L28)
- [apps/server-express/src/routes/auth.ts](file://apps/server-express/src/routes/auth.ts#L1-L122)
- [apps/server-express/src/routes/task.ts](file://apps/server-express/src/routes/task.ts#L1-L29)
- [apps/server-express/src/service/auth/index.ts](file://apps/server-express/src/service/auth/index.ts#L1-L107)
- [apps/server-express/src/service/auth/stragety-pwd.ts](file://apps/server-express/src/service/auth/stragety-pwd.ts#L1-L44)
- [apps/server-express/src/service/auth/mail-verify.ts](file://apps/server-express/src/service/auth/mail-verify.ts#L1-L75)
- [apps/server-express/src/utils/common.ts](file://apps/server-express/src/utils/common.ts#L1-L59)
- [apps/server-express/src/utils/exceptions.ts](file://apps/server-express/src/utils/exceptions.ts#L1-L53)
- [apps/server-express/src/plugin/passport.ts](file://apps/server-express/src/plugin/passport.ts#L1-L35)
- [apps/server-express/src/plugin/redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts#L1-L91)
- [apps/server-express/src/plugin/socket.io.ts](file://apps/server-express/src/plugin/socket.io.ts#L1-L78)
- [apps/server-express/src/plugin/swagger.ts](file://apps/server-express/src/plugin/swagger.ts#L1-L15)
- [apps/server-express/src/plugin/logger.ts](file://apps/server-express/src/plugin/logger.ts#L1-L45)

章节来源
- [apps/server-express/src/index.ts](file://apps/server-express/src/index.ts#L1-L80)
- [apps/server-express/src/routes/index.ts](file://apps/server-express/src/routes/index.ts#L1-L28)

## 核心组件
- 路由聚合器：在 routes/index.ts 中通过 express.Router 聚合 /v1/auth 与 /v1/tasks 子路由，并提供 /v1/hello 与 /sapi 文档访问入口。
- 认证路由：实现登录（支持密码与邮箱验证码）、注册、发送验证码等接口，统一响应格式。
- 任务路由：基于已登录会话与 Socket.IO 连接状态进行任务相关操作。
- 中间件体系：express-jwt 实现 JWT 鉴权（白名单路径除外）、速率限制、Helmet 安全头、CORS、Session、Passport 初始化与序列化。
- 服务层：封装登录策略、注册流程、验证码发送与校验、PBKDF2 加密、JWT 签发与校验。
- 插件层：Redis 缓存、Socket.IO、Swagger 文档生成、日志记录。

章节来源
- [apps/server-express/src/routes/index.ts](file://apps/server-express/src/routes/index.ts#L1-L28)
- [apps/server-express/src/routes/auth.ts](file://apps/server-express/src/routes/auth.ts#L1-L122)
- [apps/server-express/src/routes/task.ts](file://apps/server-express/src/routes/task.ts#L1-L29)
- [apps/server-express/src/index.ts](file://apps/server-express/src/index.ts#L1-L80)
- [apps/server-express/src/service/auth/index.ts](file://apps/server-express/src/service/auth/index.ts#L1-L107)
- [apps/server-express/src/utils/common.ts](file://apps/server-express/src/utils/common.ts#L1-L59)
- [apps/server-express/src/utils/exceptions.ts](file://apps/server-express/src/utils/exceptions.ts#L1-L53)
- [apps/server-express/src/plugin/passport.ts](file://apps/server-express/src/plugin/passport.ts#L1-L35)
- [apps/server-express/src/plugin/redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts#L1-L91)
- [apps/server-express/src/plugin/socket.io.ts](file://apps/server-express/src/plugin/socket.io.ts#L1-L78)
- [apps/server-express/src/plugin/swagger.ts](file://apps/server-express/src/plugin/swagger.ts#L1-L15)
- [apps/server-express/src/plugin/logger.ts](file://apps/server-express/src/plugin/logger.ts#L1-L45)

## 架构总览
下图展示了从客户端请求到服务端处理的关键流转，以及各中间件与插件的作用位置。

```mermaid
sequenceDiagram
participant Client as "客户端"
participant App as "Express 应用<br/>index.ts"
participant JWT as "express-jwt<br/>鉴权"
participant Limiter as "速率限制"
participant Passport as "Passport<br/>会话"
participant Routes as "路由聚合<br/>routes/index.ts"
participant Auth as "认证路由<br/>routes/auth.ts"
participant Task as "任务路由<br/>routes/task.ts"
participant Svc as "认证服务<br/>service/auth/index.ts"
participant Redis as "Redis 缓存<br/>plugin/redisCache.ts"
participant Logger as "日志<br/>plugin/logger.ts"
Client->>App : 发送 HTTP 请求
App->>JWT : 校验 JWT白名单除外
App->>Limiter : 限流检查
App->>Passport : 初始化与会话处理
App->>Routes : 挂载子路由
Routes->>Auth : 匹配 /v1/auth/*
Routes->>Task : 匹配 /v1/tasks/*
Auth->>Svc : 登录/注册/验证码调用
Svc->>Redis : 读写验证码/会话缓存
Svc->>Logger : 记录认证日志
Task->>Redis : 查询 Socket 连接映射
Task->>Logger : 记录连接状态
App-->>Client : 统一响应 {code,msg,data}
```

图表来源
- [apps/server-express/src/index.ts](file://apps/server-express/src/index.ts#L1-L80)
- [apps/server-express/src/routes/index.ts](file://apps/server-express/src/routes/index.ts#L1-L28)
- [apps/server-express/src/routes/auth.ts](file://apps/server-express/src/routes/auth.ts#L1-L122)
- [apps/server-express/src/routes/task.ts](file://apps/server-express/src/routes/task.ts#L1-L29)
- [apps/server-express/src/service/auth/index.ts](file://apps/server-express/src/service/auth/index.ts#L1-L107)
- [apps/server-express/src/plugin/redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts#L1-L91)
- [apps/server-express/src/plugin/logger.ts](file://apps/server-express/src/plugin/logger.ts#L1-L45)

## 详细组件分析

### 路由注册机制与版本化前缀
- 路由聚合：routes/index.ts 使用 express.Router 创建根路由，并通过 routes.use('/v1/auth', auth) 与 routes.use('/v1/tasks', tasks) 将子路由挂载至 /v1 前缀，便于未来扩展多版本 API。
- 文档入口：/sapi/:password 作为 Swagger 文档访问入口，内部包含简单口令校验与中间件链路，确保文档安全访问。
- 版本化好处：便于平滑演进，避免破坏性变更；白名单路径在应用入口处配置，避免对 /v1/auth 与 /sapi 开放 JWT 校验。

章节来源
- [apps/server-express/src/routes/index.ts](file://apps/server-express/src/routes/index.ts#L1-L28)
- [apps/server-express/src/index.ts](file://apps/server-express/src/index.ts#L1-L80)

### /auth 路由模块：登录、注册与验证码
- 登录接口
  - 支持两种登录类型：密码登录与邮箱验证码登录。
  - 密码登录：调用服务层 signin，内部使用 Passport 本地策略与 PBKDF2 验证，成功后签发 JWT 并返回用户信息与令牌。
  - 邮箱验证码登录：先校验验证码，再查询用户并签发 JWT。
- 注册接口
  - 参数校验：要求 email、password、code。
  - 验证码校验：调用 mail-verify 的 verifyCode。
  - 数据持久化：使用事务创建用户与身份信息，PBKDF2 生成盐与哈希。
- 验证码发送
  - 限流：同一邮箱同类型验证码发送间隔不得少于 55 秒。
  - 缓存：验证码与发送时间戳保存在 Redis，有效期 5 分钟。
  - 邮件发送：通过插件 nodemailer 发送 HTML 邮件。
- 响应格式
  - 统一使用 { code, msg, data } 结构，0 表示成功，非 0 表示错误码与消息。

```mermaid
sequenceDiagram
participant Client as "客户端"
participant Auth as "路由<br/>routes/auth.ts"
participant Svc as "服务层<br/>service/auth/index.ts"
participant Strat as "本地策略<br/>service/auth/stragety-pwd.ts"
participant Mail as "验证码<br/>service/auth/mail-verify.ts"
participant Redis as "Redis 缓存"
participant JWT as "JWT 工具<br/>utils/common.ts"
Client->>Auth : POST /v1/auth/login/password
Auth->>Svc : signin(req,res,next)
Svc->>Strat : Passport 本地策略验证
Strat->>Redis : 读取用户与盐值
Strat-->>Svc : 返回用户或错误
Svc->>JWT : 签发 token
Svc-->>Auth : {code,msg,data : {user,auth}}
Auth-->>Client : 统一响应
Client->>Auth : POST /v1/auth/login/email
Auth->>Mail : verifyCode(email,code)
Mail->>Redis : 读取验证码
Mail-->>Auth : 校验结果
Auth->>Svc : 查询用户并签发 token
Auth-->>Client : 统一响应
Client->>Auth : POST /v1/auth/signup
Auth->>Svc : singup({email,password,code})
Svc->>Mail : verifyCode(email,'registry',code)
Svc->>Redis : 写入验证码缓存
Svc->>Svc : PBKDF2 加密
Svc-->>Auth : 成功
Auth-->>Client : 统一响应
```

图表来源
- [apps/server-express/src/routes/auth.ts](file://apps/server-express/src/routes/auth.ts#L1-L122)
- [apps/server-express/src/service/auth/index.ts](file://apps/server-express/src/service/auth/index.ts#L1-L107)
- [apps/server-express/src/service/auth/stragety-pwd.ts](file://apps/server-express/src/service/auth/stragety-pwd.ts#L1-L44)
- [apps/server-express/src/service/auth/mail-verify.ts](file://apps/server-express/src/service/auth/mail-verify.ts#L1-L75)
- [apps/server-express/src/utils/common.ts](file://apps/server-express/src/utils/common.ts#L1-L59)

章节来源
- [apps/server-express/src/routes/auth.ts](file://apps/server-express/src/routes/auth.ts#L1-L122)
- [apps/server-express/src/service/auth/index.ts](file://apps/server-express/src/service/auth/index.ts#L1-L107)
- [apps/server-express/src/service/auth/stragety-pwd.ts](file://apps/server-express/src/service/auth/stragety-pwd.ts#L1-L44)
- [apps/server-express/src/service/auth/mail-verify.ts](file://apps/server-express/src/service/auth/mail-verify.ts#L1-L75)
- [apps/server-express/src/utils/common.ts](file://apps/server-express/src/utils/common.ts#L1-L59)

### /tasks 路由模块：基于会话与 Socket.IO 的任务接口
- 会话校验：路由层通过 req.user 判断是否已登录（由 Passport 会话中间件注入）。
- Socket.IO 集成：通过插件获取 IO 实例与 Redis 缓存中的连接映射，定位目标用户连接。
- 响应格式：统一返回 { code, msg, data }，错误码覆盖会话过期、服务异常、未找到连接等场景。

```mermaid
flowchart TD
Start(["进入 /v1/tasks/todo"]) --> CheckUser["检查 req.user 是否存在"]
CheckUser --> HasUser{"已登录？"}
HasUser --> |否| Resp401["返回 {code:401,msg:'会话已过期'}"]
HasUser --> |是| GetIO["获取 Socket.IO 实例"]
GetIO --> IOReady{"IO 实例可用？"}
IOReady --> |否| Resp400a["返回 {code:400,msg:'socket 服务异常'}"]
IOReady --> |是| LoadSockets["从 Redis 读取连接映射"]
LoadSockets --> HasSock{"找到目标连接？"}
HasSock --> |否| Resp400b["返回 {code:400,msg:'未找到目标连接'}"]
HasSock --> |是| RespOK["返回 {code:0,msg:'ok'}"]
Resp401 --> End(["结束"])
Resp400a --> End
Resp400b --> End
RespOK --> End
```

图表来源
- [apps/server-express/src/routes/task.ts](file://apps/server-express/src/routes/task.ts#L1-L29)
- [apps/server-express/src/plugin/socket.io.ts](file://apps/server-express/src/plugin/socket.io.ts#L1-L78)
- [apps/server-express/src/plugin/redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts#L1-L91)

章节来源
- [apps/server-express/src/routes/task.ts](file://apps/server-express/src/routes/task.ts#L1-L29)
- [apps/server-express/src/plugin/socket.io.ts](file://apps/server-express/src/plugin/socket.io.ts#L1-L78)
- [apps/server-express/src/plugin/redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts#L1-L91)

### 中间件与权限控制
- JWT 鉴权：express-jwt 在应用入口启用，白名单排除 /v1/auth/* 与 /sapi/*，并开放特定路径。
- 会话与 Passport：初始化 session、passport.initialize 与 passport.session，用户登录后在 req.user 注入用户信息。
- 速率限制：express-rate-limit 对所有请求进行限流，超限时统一返回 { code: 429, msg }。
- 安全与跨域：Helmet 设置安全头，CORS 允许跨域请求。
- 全局异常处理：catchException 捕获异常，区分 UnauthorizedError 与其他错误，统一输出 { code, msg }，并记录日志。

章节来源
- [apps/server-express/src/index.ts](file://apps/server-express/src/index.ts#L1-L80)
- [apps/server-express/src/utils/exceptions.ts](file://apps/server-express/src/utils/exceptions.ts#L1-L53)
- [apps/server-express/src/plugin/passport.ts](file://apps/server-express/src/plugin/passport.ts#L1-L35)

### 服务层与工具层
- 认证服务
  - signin：使用 Passport 本地策略完成登录，成功后签发 JWT。
  - sigininByEmail：校验验证码后签发 JWT。
  - singup：参数校验、验证码校验、PBKDF2 加密、Prisma 事务写库。
- 本地策略
  - 通过 Prisma 查询用户与其身份信息，PBKDF2 校验密码，成功则回调用户对象。
- 验证码服务
  - sendVerifyCode：限流、Redis 缓存、邮件发送。
  - verifyCode：校验验证码并清理缓存。
- 通用工具
  - getResponse：统一响应格式。
  - pbkdf2：PBKDF2 加密。
  - jwtSign/jwtVerify：JWT 签发与校验。
  - uuid：生成唯一标识。

章节来源
- [apps/server-express/src/service/auth/index.ts](file://apps/server-express/src/service/auth/index.ts#L1-L107)
- [apps/server-express/src/service/auth/stragety-pwd.ts](file://apps/server-express/src/service/auth/stragety-pwd.ts#L1-L44)
- [apps/server-express/src/service/auth/mail-verify.ts](file://apps/server-express/src/service/auth/mail-verify.ts#L1-L75)
- [apps/server-express/src/utils/common.ts](file://apps/server-express/src/utils/common.ts#L1-L59)

### 插件层
- Redis 缓存：连接状态管理、set/get/del 封装，异常与不可用状态处理。
- Socket.IO：建立连接、维护用户到 Socket 的映射，断开清理。
- Swagger：扫描路由文件生成 OpenAPI 文档。
- 日志：Winston 日志器，分别输出通用日志与认证日志。

章节来源
- [apps/server-express/src/plugin/redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts#L1-L91)
- [apps/server-express/src/plugin/socket.io.ts](file://apps/server-express/src/plugin/socket.io.ts#L1-L78)
- [apps/server-express/src/plugin/swagger.ts](file://apps/server-express/src/plugin/swagger.ts#L1-L15)
- [apps/server-express/src/plugin/logger.ts](file://apps/server-express/src/plugin/logger.ts#L1-L45)

## 依赖关系分析
- 路由层依赖服务层与插件层，不直接操作数据库或网络资源。
- 服务层依赖 Prisma、Redis、Passport、JWT 工具与日志插件。
- 中间件层贯穿应用，提供鉴权、限流、会话、安全头与全局异常处理。
- 插件层提供横切能力，降低耦合度。

```mermaid
graph LR
Routes["routes/*"] --> Service["service/auth/*"]
Routes --> Plugin["plugin/*"]
Service --> Utils["utils/common.ts"]
Service --> Plugin
App["index.ts"] --> Routes
App --> Middleware["中间件：JWT/RateLimit/Passport"]
App --> Exceptions["utils/exceptions.ts"]
```

图表来源
- [apps/server-express/src/index.ts](file://apps/server-express/src/index.ts#L1-L80)
- [apps/server-express/src/routes/index.ts](file://apps/server-express/src/routes/index.ts#L1-L28)
- [apps/server-express/src/routes/auth.ts](file://apps/server-express/src/routes/auth.ts#L1-L122)
- [apps/server-express/src/routes/task.ts](file://apps/server-express/src/routes/task.ts#L1-L29)
- [apps/server-express/src/service/auth/index.ts](file://apps/server-express/src/service/auth/index.ts#L1-L107)
- [apps/server-express/src/utils/common.ts](file://apps/server-express/src/utils/common.ts#L1-L59)
- [apps/server-express/src/utils/exceptions.ts](file://apps/server-express/src/utils/exceptions.ts#L1-L53)
- [apps/server-express/src/plugin/passport.ts](file://apps/server-express/src/plugin/passport.ts#L1-L35)
- [apps/server-express/src/plugin/redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts#L1-L91)
- [apps/server-express/src/plugin/socket.io.ts](file://apps/server-express/src/plugin/socket.io.ts#L1-L78)
- [apps/server-express/src/plugin/swagger.ts](file://apps/server-express/src/plugin/swagger.ts#L1-L15)
- [apps/server-express/src/plugin/logger.ts](file://apps/server-express/src/plugin/logger.ts#L1-L45)

## 性能考量
- 限流策略：每分钟最多 100 次请求，超限统一返回 429，避免恶意刷量。
- Redis 缓存：验证码与会话缓存减少数据库与邮件发送压力，同时具备连接状态监控与错误降级。
- Passport 缓存：deserializeUser 优先从 Redis 读取用户信息，降低数据库访问频率。
- Socket.IO：通过 Redis 维护连接映射，避免遍历全量连接，提升查找效率。
- JWT 签发：使用 PBKDF2 与安全盐值，避免弱加密；Token 失效时间可控。

章节来源
- [apps/server-express/src/index.ts](file://apps/server-express/src/index.ts#L1-L80)
- [apps/server-express/src/plugin/redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts#L1-L91)
- [apps/server-express/src/plugin/passport.ts](file://apps/server-express/src/plugin/passport.ts#L1-L35)
- [apps/server-express/src/plugin/socket.io.ts](file://apps/server-express/src/plugin/socket.io.ts#L1-L78)
- [apps/server-express/src/utils/common.ts](file://apps/server-express/src/utils/common.ts#L1-L59)

## 故障排查指南
- 登录失败
  - 检查用户名是否存在与身份记录是否完整。
  - 核对密码与盐值是否匹配（PBKDF2）。
  - 查看认证日志与 Redis 缓存状态。
- 验证码问题
  - 确认发送间隔是否小于 55 秒。
  - 检查 Redis 中验证码键是否存在且未过期。
  - 核对邮件发送插件是否正常。
- 会话与权限
  - 确认 JWT 是否正确携带与签名有效。
  - 检查 express-jwt 白名单配置是否覆盖目标路径。
  - 确认 Passport 会话中间件已初始化并能正确反序列化用户。
- Socket 连接
  - 检查 Socket.IO 是否启动与实例是否可用。
  - 核对 Redis 中连接映射是否包含目标用户。
- 全局异常
  - 查看 catchException 输出与日志文件，定位具体错误来源。

章节来源
- [apps/server-express/src/utils/exceptions.ts](file://apps/server-express/src/utils/exceptions.ts#L1-L53)
- [apps/server-express/src/plugin/logger.ts](file://apps/server-express/src/plugin/logger.ts#L1-L45)
- [apps/server-express/src/plugin/redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts#L1-L91)
- [apps/server-express/src/plugin/socket.io.ts](file://apps/server-express/src/plugin/socket.io.ts#L1-L78)
- [apps/server-express/src/service/auth/stragety-pwd.ts](file://apps/server-express/src/service/auth/stragety-pwd.ts#L1-L44)
- [apps/server-express/src/service/auth/mail-verify.ts](file://apps/server-express/src/service/auth/mail-verify.ts#L1-L75)

## 结论
该应用以模块化路由为核心，配合中间件与插件层实现鉴权、限流、缓存与日志等横切能力，服务层专注于业务逻辑与数据一致性。统一的响应格式与严格的参数校验提升了接口稳定性与可维护性。建议在新增路由时遵循现有模式：路由层只做参数透传与结果包装，服务层承担业务规则，插件层提供基础设施，异常处理与日志贯穿始终。

## 附录

### RESTful 设计规范要点
- URL 命名
  - 使用名词复数形式表达资源集合，如 /v1/tasks。
  - 使用路径参数标识资源标识符，如 /v1/auth/login/:type。
- HTTP 方法
  - GET：查询列表或单个资源。
  - POST：创建资源或触发动作。
  - PUT/PATCH：更新资源。
  - DELETE：删除资源。
- 请求参数校验
  - 明确必填字段与类型约束，服务层集中校验并抛出可识别的错误。
- 响应格式统一
  - 成功：{ code: 0, msg: "ok", data: ... }
  - 失败：{ code: 非0错误码, msg: "错误信息" }

章节来源
- [apps/server-express/src/routes/auth.ts](file://apps/server-express/src/routes/auth.ts#L1-L122)
- [apps/server-express/src/routes/task.ts](file://apps/server-express/src/routes/task.ts#L1-L29)
- [apps/server-express/src/utils/common.ts](file://apps/server-express/src/utils/common.ts#L1-L59)

### 自定义新 API 路由最佳实践
- 路由层
  - 仅做参数透传与结果包装，不直接访问数据库或网络资源。
  - 使用统一响应格式，错误通过 next(e) 交由全局异常处理。
- 服务层
  - 聚合业务规则与数据一致性，必要时使用事务。
  - 与缓存与日志解耦，避免在服务层直接处理网络细节。
- 中间件
  - 鉴权：根据业务需要选择 JWT 或会话。
  - 限流：对敏感接口开启更严格限制。
  - 安全：启用 Helmet、CORS、Cookie 安全选项。
- 错误处理
  - 使用统一的 CustomError 与 catchException，区分权限与业务错误。
  - 记录关键日志，便于追踪与审计。
- 文档
  - 为新接口补充 Swagger 注释，保持文档与实现一致。

章节来源
- [apps/server-express/src/index.ts](file://apps/server-express/src/index.ts#L1-L80)
- [apps/server-express/src/utils/exceptions.ts](file://apps/server-express/src/utils/exceptions.ts#L1-L53)
- [apps/server-express/src/plugin/swagger.ts](file://apps/server-express/src/plugin/swagger.ts#L1-L15)