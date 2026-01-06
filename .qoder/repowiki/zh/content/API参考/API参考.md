# API参考

<cite>
**本文引用的文件**
- [apps/server-express/src/index.ts](file://apps/server-express/src/index.ts)
- [apps/server-express/src/routes/index.ts](file://apps/server-express/src/routes/index.ts)
- [apps/server-express/src/routes/auth.ts](file://apps/server-express/src/routes/auth.ts)
- [apps/server-express/src/routes/task.ts](file://apps/server-express/src/routes/task.ts)
- [apps/server-express/src/service/auth/index.ts](file://apps/server-express/src/service/auth/index.ts)
- [apps/server-express/src/utils/common.ts](file://apps/server-express/src/utils/common.ts)
- [apps/server-express/src/utils/exceptions.ts](file://apps/server-express/src/utils/exceptions.ts)
- [apps/server-express/src/plugin/swagger.ts](file://apps/server-express/src/plugin/swagger.ts)
- [apps/server-express/package.json](file://apps/server-express/package.json)
- [apps/server-express-better-auth/src/index.ts](file://apps/server-express-better-auth/src/index.ts)
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts)
- [apps/server-express-better-auth/package.json](file://apps/server-express-better-auth/package.json)
</cite>

## 目录
1. [简介](#简介)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [详细组件分析](#详细组件分析)
6. [依赖关系分析](#依赖关系分析)
7. [性能与安全特性](#性能与安全特性)
8. [故障排查指南](#故障排查指南)
9. [结论](#结论)
10. [附录：接口清单与示例](#附录接口清单与示例)

## 简介
本文件为 prefer-node 项目中 server-express 应用的完整 API 参考，覆盖以下公开 RESTful 接口：
- 认证相关：/v1/auth/login/{type}（密码或邮箱验证码登录）、/v1/auth/signup（注册）、/v1/auth/mail/code/{type}（发送验证码）
- 任务相关：/v1/tasks/todo（受 JWT 保护的任务接口）
- 文档相关：通过 /sapi/:password/swagger-ui 访问交互式 OpenAPI 文档

同时说明：
- JWT 认证中间件如何保护接口
- BetterAuth 提供的标准认证 API 路径与行为
- Swagger 插件配置与访问方式
- 错误码、频率限制策略与典型请求/响应示例

## 项目结构
server-express 的路由挂载与中间件配置如下：
- 中间件顺序：JWT 中间件（except 认证与文档路径）→ 全局速率限制 → 安全头与跨域 → JSON/表单解析 → Cookie/Session → Passport 初始化与持久化 → 路由挂载 → 全局异常捕获
- 路由前缀：
  - /v1/auth：认证相关
  - /v1/tasks：任务相关
  - /sapi/:password：Swagger UI 文档入口（需密码）

```mermaid
graph TB
Client["客户端"] --> JWT["JWT 中间件<br/>except: /v1/auth/**, /sapi/**"]
JWT --> Limiter["速率限制中间件<br/>1分钟100次"]
Limiter --> Helmet["安全头(Helmet)"]
Helmet --> CORS["跨域(CORS)"]
CORS --> Body["Body 解析(JSON/URL编码)"]
Body --> Cookie["Cookie 解析"]
Cookie --> Session["Session 初始化/持久化"]
Session --> Passport["Passport 初始化/会话"]
Passport --> Routes["路由挂载<br/>/v1/auth, /v1/tasks"]
Routes --> Catch["全局异常捕获"]
```

图表来源
- [apps/server-express/src/index.ts](file://apps/server-express/src/index.ts#L1-L79)
- [apps/server-express/src/routes/index.ts](file://apps/server-express/src/routes/index.ts#L1-L27)

章节来源
- [apps/server-express/src/index.ts](file://apps/server-express/src/index.ts#L1-L79)
- [apps/server-express/src/routes/index.ts](file://apps/server-express/src/routes/index.ts#L1-L27)

## 核心组件
- JWT 中间件：使用 HS256 算法，secret 来自环境变量，except 认证与文档路径；未通过校验时返回 401
- 速率限制：每分钟最多 100 次请求，超过触发 429 并返回统一错误结构
- 全局异常捕获：对 UnauthorizedError 特判返回 401；其他错误按统一结构返回
- Swagger 文档：通过 swagger-jsdoc 与 swagger-ui-express 集成，访问 /sapi/:password/swagger-ui

章节来源
- [apps/server-express/src/index.ts](file://apps/server-express/src/index.ts#L1-L79)
- [apps/server-express/src/utils/exceptions.ts](file://apps/server-express/src/utils/exceptions.ts#L1-L53)
- [apps/server-express/src/plugin/swagger.ts](file://apps/server-express/src/plugin/swagger.ts#L1-L15)
- [apps/server-express/src/routes/index.ts](file://apps/server-express/src/routes/index.ts#L1-L27)

## 架构总览
下图展示认证与任务接口的调用流程，以及 JWT 与 Passport 的协作关系。

```mermaid
sequenceDiagram
participant C as "客户端"
participant S as "Express 应用"
participant R as "路由层"
participant A as "认证服务"
participant U as "通用工具"
participant DB as "数据库/Prisma"
C->>S : 请求 /v1/auth/login/password
S->>S : JWT 中间件校验(非认证路径放行)
S->>R : 匹配 /v1/auth/*
R->>A : 调用本地策略登录
A->>DB : 查询用户与凭据
DB-->>A : 用户信息
A->>U : 生成 JWT
U-->>A : 返回 token
A-->>R : 返回 {user, auth.token}
R-->>C : 200 成功响应
```

图表来源
- [apps/server-express/src/routes/auth.ts](file://apps/server-express/src/routes/auth.ts#L1-L122)
- [apps/server-express/src/service/auth/index.ts](file://apps/server-express/src/service/auth/index.ts#L1-L107)
- [apps/server-express/src/utils/common.ts](file://apps/server-express/src/utils/common.ts#L1-L59)
- [apps/server-express/src/index.ts](file://apps/server-express/src/index.ts#L1-L79)

## 详细组件分析

### 认证接口

- 登录接口
  - 方法与路径：POST /v1/auth/login/{type}
  - 参数：路径参数 type ∈ {password, email}
  - 请求头：Content-Type: application/json
  - 请求体（JSON Schema）：
    - password 类型：email(string, format=email)、password(string)
    - email 类型：email(string, format=email)、code(string)
  - 响应：成功返回 {code: 0, msg: "ok", data: {user, auth.token}}；失败返回统一错误结构
  - 行为说明：
    - password：使用 Passport 本地策略登录，成功后签发 JWT
    - email：验证验证码后根据邮箱查找用户并签发 JWT
  - 频率限制：受全局速率限制影响
  - 认证保护：该路径被 except，不强制 JWT；但后续受 JWT 中间件保护的接口需要携带 JWT

- 注册接口
  - 方法与路径：POST /v1/auth/signup
  - 请求头：Content-Type: application/json
  - 请求体（JSON Schema）：username(string)、password(string)、email(string, format=email)、code(string)
  - 响应：成功返回 {code: 0, msg: "ok"}；失败返回统一错误结构
  - 行为说明：校验验证码后，使用 PBKDF2 加盐存储密码，并建立用户与身份关联

- 发送验证码接口
  - 方法与路径：POST /v1/auth/mail/code/{type}
  - 参数：路径参数 type（用途标识）
  - 请求头：Content-Type: application/json
  - 请求体（JSON Schema）：email(string, format=email)
  - 响应：成功返回 {code: 0, msg: "ok"}；失败返回统一错误结构

章节来源
- [apps/server-express/src/routes/auth.ts](file://apps/server-express/src/routes/auth.ts#L1-L122)
- [apps/server-express/src/service/auth/index.ts](file://apps/server-express/src/service/auth/index.ts#L1-L107)
- [apps/server-express/src/utils/common.ts](file://apps/server-express/src/utils/common.ts#L1-L59)

### 任务接口

- 任务接口
  - 方法与路径：POST /v1/tasks/todo
  - 请求头：Content-Type: application/json
  - 认证要求：需要携带 JWT（由 express-jwt 中间件校验）
  - 请求体：无固定结构（当前实现仅进行鉴权与连接检查）
  - 响应：
    - 未登录：{code: 401, msg: "会话已过期"}
    - Socket 服务异常：{code: 400, msg: "socket 服务异常"}
    - 未找到目标连接：{code: 400, msg: "未找到目标连接"}
    - 成功：{code: 0, msg: "ok"}

```mermaid
flowchart TD
Start(["进入 /v1/tasks/todo"]) --> CheckAuth["检查 req.user 是否存在"]
CheckAuth --> |否| Resp401["返回 {code: 401, msg: '会话已过期'}"]
CheckAuth --> |是| GetIO["获取 Socket 实例"]
GetIO --> HasIO{"是否存在 IO 实例？"}
HasIO --> |否| Resp400a["返回 {code: 400, msg: 'socket 服务异常'}"]
HasIO --> |是| GetSock["从缓存获取用户对应的 socket 连接"]
GetSock --> Found{"是否找到连接？"}
Found --> |否| Resp400b["返回 {code: 400, msg: '未找到目标连接'}"]
Found --> |是| RespOK["返回 {code: 0, msg: 'ok'}"]
```

图表来源
- [apps/server-express/src/routes/task.ts](file://apps/server-express/src/routes/task.ts#L1-L29)

章节来源
- [apps/server-express/src/routes/task.ts](file://apps/server-express/src/routes/task.ts#L1-L29)

### Swagger 文档

- 配置与访问
  - 配置：通过 swagger-jsdoc 读取注释定义 OpenAPI 规范
  - 访问：/sapi/:password/swagger-ui
  - 密码：路径参数 password 必须等于 lilmartin 才能进入文档页
  - 文档路径：/sapi/lilmartin/swagger-ui

```mermaid
sequenceDiagram
participant C as "浏览器"
participant R as "路由层"
participant SW as "swagger-ui-express"
participant SD as "swagger-jsdoc"
C->>R : GET /sapi/lilmartin/swagger-ui
R->>R : 校验密码参数
R->>SW : 传递 swagger 配置
SW->>SD : 读取注释生成 OpenAPI
SD-->>SW : 返回规范
SW-->>C : 渲染交互式文档
```

图表来源
- [apps/server-express/src/routes/index.ts](file://apps/server-express/src/routes/index.ts#L1-L27)
- [apps/server-express/src/plugin/swagger.ts](file://apps/server-express/src/plugin/swagger.ts#L1-L15)

章节来源
- [apps/server-express/src/routes/index.ts](file://apps/server-express/src/routes/index.ts#L1-L27)
- [apps/server-express/src/plugin/swagger.ts](file://apps/server-express/src/plugin/swagger.ts#L1-L15)

### BetterAuth 标准化认证 API（server-express-better-auth）

- 服务器启动与路由
  - 使用 toNodeHandler 将 BetterAuth 适配为原生 Express 处理器
  - 所有 /api/auth/* 请求交由 BetterAuth 处理
  - 启动日志打印了认证端点位置，便于定位

- 标准化路径
  - /api/auth/*：BetterAuth 提供的标准化认证端点集合（登录、登出、会话、注册、密码重置等）
  - 该路径由 BetterAuth 统一管理，遵循其 OpenAPI 插件输出的规范

- 插件与配置要点
  - plugins: username(), openAPI()
  - 数据库适配：prismaAdapter(prisma, { provider: 'mysql' })
  - 社交登录：GitHub、Google（需配置客户端 ID/Secret）
  - 信任域名：localhost:5173（前端开发环境）

```mermaid
graph TB
subgraph "BetterAuth 服务"
BA["BetterAuth 实例"]
OA["OpenAPI 插件"]
PR["Prisma 适配器"]
end
subgraph "Express 应用"
EH["toNodeHandler(auth)"]
RH["/api/auth/* 路由"]
end
EH --> RH
RH --> BA
BA --> OA
BA --> PR
```

图表来源
- [apps/server-express-better-auth/src/index.ts](file://apps/server-express-better-auth/src/index.ts#L1-L70)
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L1-L43)

章节来源
- [apps/server-express-better-auth/src/index.ts](file://apps/server-express-better-auth/src/index.ts#L1-L70)
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L1-L43)

## 依赖关系分析

```mermaid
graph LR
A["apps/server-express/src/index.ts"] --> B["apps/server-express/src/routes/index.ts"]
B --> C["apps/server-express/src/routes/auth.ts"]
B --> D["apps/server-express/src/routes/task.ts"]
C --> E["apps/server-express/src/service/auth/index.ts"]
E --> F["apps/server-express/src/utils/common.ts"]
A --> G["apps/server-express/src/utils/exceptions.ts"]
B --> H["apps/server-express/src/plugin/swagger.ts"]
A -.-> I["apps/server-express/package.json"]
J["apps/server-express-better-auth/src/index.ts"] --> K["apps/server-express-better-auth/src/plugin/better-auth/index.ts"]
J -.-> L["apps/server-express-better-auth/package.json"]
```

图表来源
- [apps/server-express/src/index.ts](file://apps/server-express/src/index.ts#L1-L79)
- [apps/server-express/src/routes/index.ts](file://apps/server-express/src/routes/index.ts#L1-L27)
- [apps/server-express/src/routes/auth.ts](file://apps/server-express/src/routes/auth.ts#L1-L122)
- [apps/server-express/src/routes/task.ts](file://apps/server-express/src/routes/task.ts#L1-L29)
- [apps/server-express/src/service/auth/index.ts](file://apps/server-express/src/service/auth/index.ts#L1-L107)
- [apps/server-express/src/utils/common.ts](file://apps/server-express/src/utils/common.ts#L1-L59)
- [apps/server-express/src/utils/exceptions.ts](file://apps/server-express/src/utils/exceptions.ts#L1-L53)
- [apps/server-express/src/plugin/swagger.ts](file://apps/server-express/src/plugin/swagger.ts#L1-L15)
- [apps/server-express/package.json](file://apps/server-express/package.json#L1-L60)
- [apps/server-express-better-auth/src/index.ts](file://apps/server-express-better-auth/src/index.ts#L1-L70)
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L1-L43)
- [apps/server-express-better-auth/package.json](file://apps/server-express-better-auth/package.json#L1-L62)

章节来源
- [apps/server-express/src/index.ts](file://apps/server-express/src/index.ts#L1-L79)
- [apps/server-express/src/routes/index.ts](file://apps/server-express/src/routes/index.ts#L1-L27)
- [apps/server-express/src/routes/auth.ts](file://apps/server-express/src/routes/auth.ts#L1-L122)
- [apps/server-express/src/routes/task.ts](file://apps/server-express/src/routes/task.ts#L1-L29)
- [apps/server-express/src/service/auth/index.ts](file://apps/server-express/src/service/auth/index.ts#L1-L107)
- [apps/server-express/src/utils/common.ts](file://apps/server-express/src/utils/common.ts#L1-L59)
- [apps/server-express/src/utils/exceptions.ts](file://apps/server-express/src/utils/exceptions.ts#L1-L53)
- [apps/server-express/src/plugin/swagger.ts](file://apps/server-express/src/plugin/swagger.ts#L1-L15)
- [apps/server-express/package.json](file://apps/server-express/package.json#L1-L60)
- [apps/server-express-better-auth/src/index.ts](file://apps/server-express-better-auth/src/index.ts#L1-L70)
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L1-L43)
- [apps/server-express-better-auth/package.json](file://apps/server-express-better-auth/package.json#L1-L62)

## 性能与安全特性
- 速率限制：每分钟最多 100 次请求，超过触发 429，统一返回 {code: 429, msg: "..."}，并记录警告日志
- 安全头与跨域：Helmet 默认启用；CORS 放宽允许常见方法与头部
- 会话与 Cookie：使用 express-session 与 cookie-parser；Passport 初始化与持久化
- JWT：HS256 算法，secret 与过期时间来自环境变量；except 认证与文档路径
- 日志：全局异常捕获记录错误与请求路径

章节来源
- [apps/server-express/src/index.ts](file://apps/server-express/src/index.ts#L1-L79)
- [apps/server-express/src/utils/exceptions.ts](file://apps/server-express/src/utils/exceptions.ts#L1-L53)

## 故障排查指南
- 401 未授权
  - 可能原因：JWT 缺失或过期；或会话失效
  - 处理建议：重新登录获取 token；确认 Authorization 头正确
- 429 请求过多
  - 可能原因：超出每分钟 100 次限制
  - 处理建议：降低请求频率或增加窗口/阈值（需调整中间件配置）
- 400 参数错误/业务错误
  - 可能原因：验证码错误、用户不存在、Socket 服务异常、未找到目标连接
  - 处理建议：检查请求体字段与验证码有效性；确认 Socket 连接状态
- 全局异常
  - 统一返回结构：{code, msg}；可在日志中查看具体错误信息

章节来源
- [apps/server-express/src/utils/exceptions.ts](file://apps/server-express/src/utils/exceptions.ts#L1-L53)
- [apps/server-express/src/routes/auth.ts](file://apps/server-express/src/routes/auth.ts#L1-L122)
- [apps/server-express/src/routes/task.ts](file://apps/server-express/src/routes/task.ts#L1-L29)

## 结论
本参考文档梳理了 server-express 的认证与任务接口、JWT 保护策略、Swagger 文档接入方式，以及 BetterAuth 的标准化认证 API。开发者可据此快速集成登录、注册、任务接口，并通过 /sapi/lilmartin/swagger-ui 查看交互式文档。若需切换到 BetterAuth 的标准认证体系，可直接使用 /api/auth/* 路径并遵循其 OpenAPI 规范。

## 附录：接口清单与示例

- 认证接口
  - POST /v1/auth/login/{type}
    - 请求体（password）：{ email, password }
    - 请求体（email）：{ email, code }
    - 成功响应：{ code: 0, msg: "ok", data: { user, auth.token } }
    - 失败响应：{ code: 400/401, msg: "..." }

  - POST /v1/auth/signup
    - 请求体：{ username, password, email, code }
    - 成功响应：{ code: 0, msg: "ok" }
    - 失败响应：{ code: 400/..., msg: "..." }

  - POST /v1/auth/mail/code/{type}
    - 请求体：{ email }
    - 成功响应：{ code: 0, msg: "ok" }
    - 失败响应：{ code: 400/..., msg: "..." }

- 任务接口
  - POST /v1/tasks/todo
    - 请求头：Authorization: Bearer <token>
    - 成功响应：{ code: 0, msg: "ok" }
    - 失败响应：{ code: 401/400, msg: "..." }

- Swagger 文档
  - 访问：/sapi/lilmartin/swagger-ui
  - 说明：基于 swagger-jsdoc 注释生成，支持交互式调试

章节来源
- [apps/server-express/src/routes/auth.ts](file://apps/server-express/src/routes/auth.ts#L1-L122)
- [apps/server-express/src/routes/task.ts](file://apps/server-express/src/routes/task.ts#L1-L29)
- [apps/server-express/src/routes/index.ts](file://apps/server-express/src/routes/index.ts#L1-L27)
- [apps/server-express/src/plugin/swagger.ts](file://apps/server-express/src/plugin/swagger.ts#L1-L15)