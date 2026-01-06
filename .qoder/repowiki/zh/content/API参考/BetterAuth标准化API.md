# BetterAuth标准化API

<cite>
**本文引用的文件**
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts)
- [apps/server-express-better-auth/src/index.ts](file://apps/server-express-better-auth/src/index.ts)
- [apps/server-express-better-auth/web/src/contexts/AuthContext.tsx](file://apps/server-express-better-auth/web/src/contexts/AuthContext.tsx)
- [apps/server-express-better-auth/web/src/pages/LoginPage.tsx](file://apps/server-express-better-auth/web/src/pages/LoginPage.tsx)
- [apps/server-express-better-auth/web/src/pages/RegisterPage.tsx](file://apps/server-express-better-auth/web/src/pages/RegisterPage.tsx)
- [apps/server-express-better-auth/web/src/pages/AccountLinkingPage.tsx](file://apps/server-express-better-auth/web/src/pages/AccountLinkingPage.tsx)
- [apps/server-express-better-auth/web/src/pages/ChangePasswordPage.tsx](file://apps/server-express-better-auth/web/src/pages/ChangePasswordPage.tsx)
- [apps/server-express-better-auth/web/src/App.tsx](file://apps/server-express-better-auth/web/src/App.tsx)
- [apps/server-express-better-auth/README.md](file://apps/server-express-better-auth/README.md)
- [apps/server-express-better-auth/web/README.md](file://apps/server-express-better-auth/web/README.md)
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
本文件面向使用 BetterAuth 的开发者，系统性梳理基于 BetterAuth 的标准化认证 API，重点说明由 openAPI 插件生成的 RESTful 接口集合、用户名/密码登录与社交登录（GitHub/Google）的交互方式、会话管理、emailAndPassword 配置对注册与登录行为的影响（如 autoSignIn、sendVerificationEmail）、accountLinking 机制如何支持多身份关联，以及受信任的源（trustedOrigins）对跨域安全的作用。同时提供与前端 React 应用中 AuthContext 的对接实践，帮助开发者快速完成前后端集成。

## 项目结构
BetterAuth 的后端服务通过 Express 暴露统一的 /api/auth/* 接口；前端 React 应用通过 AuthContext 封装 HTTP 请求并与后端交互。openAPI 插件启用后，BetterAuth 会自动生成 API 文档与接口路径，便于调试与联调。

```mermaid
graph TB
FE["前端 React 应用<br/>AuthContext.tsx"] --> BE["Express 服务器<br/>index.ts"]
BE --> BA["BetterAuth 实例<br/>plugin/better-auth/index.ts"]
BA --> OA["OpenAPI 插件<br/>自动生成接口路径"]
BA --> DB["数据库适配器<br/>Prisma Adapter"]
FE --> |HTTP 请求| OA
```

图表来源
- [apps/server-express-better-auth/src/index.ts](file://apps/server-express-better-auth/src/index.ts#L1-L70)
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L1-L43)

章节来源
- [apps/server-express-better-auth/src/index.ts](file://apps/server-express-better-auth/src/index.ts#L1-L70)
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L1-L43)
- [apps/server-express-better-auth/web/README.md](file://apps/server-express-better-auth/web/README.md#L72-L110)

## 核心组件
- BetterAuth 实例与插件配置：定义社交登录提供商、启用 openAPI 与 username 插件、配置 emailAndPassword 行为、设置受信任源与数据库适配器。
- Express 中间层：将 BetterAuth 的 Node 处理器挂载到 /api/auth/*，并配置 CORS、信任代理等安全中间件。
- 前端 AuthContext：封装登录、注册、社交登录、会话检查、账号绑定/解绑、修改密码、更新用户信息、获取登录历史等 API 调用，并与 React Router 路由守卫配合。

章节来源
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L1-L43)
- [apps/server-express-better-auth/src/index.ts](file://apps/server-express-better-auth/src/index.ts#L1-L70)
- [apps/server-express-better-auth/web/src/contexts/AuthContext.tsx](file://apps/server-express-better-auth/web/src/contexts/AuthContext.tsx#L1-L326)

## 架构总览
下面的时序图展示了从浏览器到 BetterAuth 的典型交互流程（以用户名/密码登录为例），包括请求转发、CORS、会话建立与响应返回。

```mermaid
sequenceDiagram
participant Browser as "浏览器"
participant Express as "Express 服务器"
participant Handler as "BetterAuth Node 处理器"
participant Plugin as "OpenAPI 插件"
participant DB as "数据库适配器"
Browser->>Express : "POST /api/auth/sign-in/email"
Express->>Handler : "toNodeHandler(auth)"
Handler->>Plugin : "解析路由与参数"
Plugin->>DB : "校验凭据/查询用户"
DB-->>Plugin : "返回用户信息/错误"
Plugin-->>Handler : "生成会话/令牌"
Handler-->>Express : "返回响应"
Express-->>Browser : "Set-Cookie + JSON 响应"
```

图表来源
- [apps/server-express-better-auth/src/index.ts](file://apps/server-express-better-auth/src/index.ts#L1-L70)
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L1-L43)
- [apps/server-express-better-auth/web/src/contexts/AuthContext.tsx](file://apps/server-express-better-auth/web/src/contexts/AuthContext.tsx#L93-L110)

## 详细组件分析

### BetterAuth 配置与插件
- 社交登录提供商：启用 GitHub（含 clientId、clientSecret、enabled），Google（含 clientId、clientSecret）。
- 插件：username() 用于用户名/密码登录；openAPI() 自动生成 API 文档与接口路径。
- emailAndPassword：启用邮箱/密码登录；允许注册；注册时自动登录；不发送验证邮件。
- 数据库：Prisma 适配器，MySQL。
- 受信任源：允许前端开发域名 localhost:5173。

章节来源
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L1-L43)

### Express 服务器与 CORS
- 将 BetterAuth 的 Node 处理器挂载到 /api/auth/*，统一拦截并记录请求日志。
- 配置 CORS：允许任意来源、常用方法与头部，暴露 set-cookie。
- 信任代理：设置 trust proxy 以获取真实客户端 IP。
- 启动时对 auth.api.getSession 进行一次校验，确保配置有效。

章节来源
- [apps/server-express-better-auth/src/index.ts](file://apps/server-express-better-auth/src/index.ts#L1-L70)

### 前端 AuthContext 与 API 对接
- 登录：POST /api/auth/sign-in/email，携带用户名（作为 email 字段）与密码，使用 credentials: include。
- 注册：POST /api/auth/sign-up/email，携带 name、email、password、image、callbackURL、rememberMe。
- 社交登录：POST /api/auth/sign-in/social，携带 provider（github/google）与 callbackURL；若返回 redirect=true，前端重定向至授权 URL。
- 会话检查：GET /api/auth/get-session，用于初始化时判断登录状态。
- 账号绑定：POST /api/auth/link-social，发起第三方账号绑定授权；POST /api/auth/list-accounts 获取已绑定列表；POST /api/auth/unlink-account 解绑指定 providerId。
- 密码管理：POST /api/auth/change-password，支持撤销其他会话。
- 用户信息：POST /api/auth/update-user 更新姓名/邮箱/头像；GET /api/auth/get-login-history 获取登录历史。
- 登出：POST /api/auth/sign-out 清理会话。

章节来源
- [apps/server-express-better-auth/web/src/contexts/AuthContext.tsx](file://apps/server-express-better-auth/web/src/contexts/AuthContext.tsx#L69-L320)

### 登录与注册页面
- LoginPage：提交用户名/密码进行登录，成功后跳转首页。
- RegisterPage：提交注册表单，校验密码一致性与长度，成功后跳转首页。

章节来源
- [apps/server-express-better-auth/web/src/pages/LoginPage.tsx](file://apps/server-express-better-auth/web/src/pages/LoginPage.tsx#L1-L125)
- [apps/server-express-better-auth/web/src/pages/RegisterPage.tsx](file://apps/server-express-better-auth/web/src/pages/RegisterPage.tsx#L1-L154)

### 账号绑定与解绑页面
- AccountLinkingPage：展示已绑定的第三方账号，支持发起绑定（重定向到提供商授权）与解绑。
- ChangePasswordPage：修改密码，要求新旧密码一致且长度满足要求。

章节来源
- [apps/server-express-better-auth/web/src/pages/AccountLinkingPage.tsx](file://apps/server-express-better-auth/web/src/pages/AccountLinkingPage.tsx#L1-L127)
- [apps/server-express-better-auth/web/src/pages/ChangePasswordPage.tsx](file://apps/server-express-better-auth/web/src/pages/ChangePasswordPage.tsx#L1-L131)

### 路由保护与应用入口
- App.tsx：配置路由与 ProtectedRoute 包裹受保护页面；在 AuthProvider 下提供认证上下文。

章节来源
- [apps/server-express-better-auth/web/src/App.tsx](file://apps/server-express-better-auth/web/src/App.tsx#L1-L75)

### OpenAPI 插件生成的接口路径
- 由 openAPI 插件生成的标准路径前缀为 /api/auth/*，覆盖登录、注册、会话、社交登录、账号绑定/解绑、密码变更、用户信息更新、登录历史等。
- 前端通过 AuthContext 统一调用上述路径，确保与后端一致。

章节来源
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L23-L26)
- [apps/server-express-better-auth/web/README.md](file://apps/server-express-better-auth/web/README.md#L72-L110)

### emailAndPassword 配置对注册与登录行为的影响
- enabled：启用邮箱/密码登录。
- disableSignUp：允许注册（false）。
- sendVerificationEmail：注册时不发送验证邮件。
- signUp.autoSignIn：注册成功后自动登录。
- signUp.sendVerificationEmail：注册流程中不发送验证邮件。

章节来源
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L27-L35)

### accountLinking 机制与多身份关联
- account.accountLinking.allowDifferentEmails：允许不同邮箱关联同一用户，支持多身份合并。
- 前端通过 link-social、list-accounts、unlink-account 等接口实现绑定/解绑与状态查询。
- AccountLinkingPage 展示绑定状态并支持一键绑定/解绑。

章节来源
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L7-L11)
- [apps/server-express-better-auth/web/src/pages/AccountLinkingPage.tsx](file://apps/server-express-better-auth/web/src/pages/AccountLinkingPage.tsx#L1-L127)
- [apps/server-express-better-auth/web/src/contexts/AuthContext.tsx](file://apps/server-express-better-auth/web/src/contexts/AuthContext.tsx#L186-L215)

### 受信任的源（trustedOrigins）与跨域安全
- trustedOrigins：允许来自 http://localhost:5173 的跨域请求，避免 CSRF 与跨域问题。
- Express CORS 配置允许任意来源，但 BetterAuth 的受信任源策略会进一步约束跨域行为，确保仅允许白名单来源。

章节来源
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L40-L42)
- [apps/server-express-better-auth/src/index.ts](file://apps/server-express-better-auth/src/index.ts#L39-L44)

### 前端 React 应用与 AuthContext 集成要点
- 使用 fetch 调用 /api/auth/*，统一设置 Content-Type 与 credentials: include。
- 在应用入口 App.tsx 中通过 ProtectedRoute 保护受保护页面。
- 在 LoginPage/ RegisterPage 中调用 AuthContext 提供的 login/register 方法，处理错误与跳转。
- 在 AccountLinkingPage/ChangePasswordPage 中调用 linkAccount/unlinkAccount/changePassword 等方法，完成多身份与密码管理。

章节来源
- [apps/server-express-better-auth/web/src/App.tsx](file://apps/server-express-better-auth/web/src/App.tsx#L1-L75)
- [apps/server-express-better-auth/web/src/pages/LoginPage.tsx](file://apps/server-express-better-auth/web/src/pages/LoginPage.tsx#L1-L125)
- [apps/server-express-better-auth/web/src/pages/RegisterPage.tsx](file://apps/server-express-better-auth/web/src/pages/RegisterPage.tsx#L1-L154)
- [apps/server-express-better-auth/web/src/pages/AccountLinkingPage.tsx](file://apps/server-express-better-auth/web/src/pages/AccountLinkingPage.tsx#L1-L127)
- [apps/server-express-better-auth/web/src/pages/ChangePasswordPage.tsx](file://apps/server-express-better-auth/web/src/pages/ChangePasswordPage.tsx#L1-L131)
- [apps/server-express-better-auth/web/src/contexts/AuthContext.tsx](file://apps/server-express-better-auth/web/src/contexts/AuthContext.tsx#L1-L326)

## 依赖关系分析
- 后端依赖：Express、better-auth、better-auth/plugins（username、openAPI）、better-auth/adapters/prisma、Prisma 客户端。
- 前端依赖：React、React Router、shadcn/ui、@tanstack/react-query、Fetch API。
- 关键耦合点：Express 将 toNodeHandler(auth) 挂载到 /api/auth/*；AuthContext 与该路径一一对应；trustedOrigins 与 CORS 配置共同保障跨域安全。

```mermaid
graph LR
Express["Express 服务器"] --> Handler["toNodeHandler(auth)"]
Handler --> OpenAPI["OpenAPI 插件"]
OpenAPI --> Routes["/api/auth/* 路由"]
Routes --> Frontend["AuthContext 前端调用"]
Frontend --> Routes
```

图表来源
- [apps/server-express-better-auth/src/index.ts](file://apps/server-express-better-auth/src/index.ts#L1-L70)
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L23-L26)
- [apps/server-express-better-auth/web/src/contexts/AuthContext.tsx](file://apps/server-express-better-auth/web/src/contexts/AuthContext.tsx#L69-L320)

章节来源
- [apps/server-express-better-auth/src/index.ts](file://apps/server-express-better-auth/src/index.ts#L1-L70)
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L1-L43)
- [apps/server-express-better-auth/web/src/contexts/AuthContext.tsx](file://apps/server-express-better-auth/web/src/contexts/AuthContext.tsx#L1-L326)

## 性能考虑
- 使用 Express trust proxy 获取真实 IP，有助于审计与风控。
- CORS 允许任意来源，建议在生产环境限制 origin 并结合 BetterAuth 的 trustedOrigins 严格控制。
- 前端使用 fetch 与 credentials: include，减少额外 Cookie 管理复杂度。
- openAPI 插件自动生成接口文档，便于定位性能瓶颈与接口异常。

[本节为通用建议，无需特定文件引用]

## 故障排查指南
- 启动时配置校验：启动脚本会调用 auth.api.getSession 进行配置有效性检查，若失败可在控制台看到错误日志。
- CORS 与跨域：确认 trustedOrigins 与前端开发域名一致；生产环境建议收紧 CORS。
- 社交登录重定向：link-social 返回 redirect=true 时，前端需根据 data.url 执行重定向；若无重定向或回调异常，检查回调 URL 与提供商配置。
- 会话状态：checkSession 失败时前端会清空用户状态；确认 cookies 是否被正确携带（credentials: include）。
- 错误处理：前端各接口均捕获非 2xx 响应并抛出错误，结合 toast 提示用户。

章节来源
- [apps/server-express-better-auth/src/index.ts](file://apps/server-express-better-auth/src/index.ts#L1-L70)
- [apps/server-express-better-auth/web/src/contexts/AuthContext.tsx](file://apps/server-express-better-auth/web/src/contexts/AuthContext.tsx#L69-L320)

## 结论
BetterAuth 通过 openAPI 插件提供了标准化、可文档化的 RESTful 认证接口，结合 Express 中间层与 Prisma 数据库适配器，能够快速搭建安全、可扩展的认证体系。emailAndPassword 配置灵活地控制注册与登录行为；accountLinking 支持多身份关联；trustedOrigins 与 CORS 共同保障跨域安全。前端通过 AuthContext 将这些接口无缝集成到 React 应用中，实现登录、注册、会话管理、社交登录、账号绑定与密码管理等完整能力。

[本节为总结性内容，无需特定文件引用]

## 附录

### 标准化 RESTful 接口清单（由 openAPI 插件生成）
- 登录
  - POST /api/auth/sign-in/email
- 注册
  - POST /api/auth/sign-up/email
- 会话
  - GET /api/auth/get-session
  - POST /api/auth/sign-out
- 社交登录
  - POST /api/auth/sign-in/social
- 账号绑定/解绑
  - POST /api/auth/link-social
  - POST /api/auth/list-accounts
  - POST /api/auth/unlink-account
- 密码管理
  - POST /api/auth/change-password
- 用户信息
  - POST /api/auth/update-user
- 登录历史
  - GET /api/auth/get-login-history

章节来源
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L23-L26)
- [apps/server-express-better-auth/web/src/contexts/AuthContext.tsx](file://apps/server-express-better-auth/web/src/contexts/AuthContext.tsx#L69-L320)
- [apps/server-express-better-auth/web/README.md](file://apps/server-express-better-auth/web/README.md#L72-L110)