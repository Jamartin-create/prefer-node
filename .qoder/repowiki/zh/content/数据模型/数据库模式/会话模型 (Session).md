# 会话模型 (Session)

<cite>
**本文引用的文件**
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma)
- [apps/server-express-better-auth/db/prisma/migrations/20251014032921_add_auth_models/migration.sql](file://apps/server-express-better-auth/db/prisma/migrations/20251014032921_add_auth_models/migration.sql)
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts)
- [apps/server-express-better-auth/src/index.ts](file://apps/server-express-better-auth/src/index.ts)
- [apps/server-express-better-auth/web/src/contexts/AuthContext.tsx](file://apps/server-express-better-auth/web/src/contexts/AuthContext.tsx)
- [apps/server-express-better-auth/web/src/pages/LoginPage.tsx](file://apps/server-express-better-auth/web/src/pages/LoginPage.tsx)
- [apps/server-express/src/plugin/redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts)
</cite>

## 目录
1. [引言](#引言)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [详细组件分析](#详细组件分析)
6. [依赖分析](#依赖分析)
7. [性能考虑](#性能考虑)
8. [故障排查指南](#故障排查指南)
9. [结论](#结论)
10. [附录](#附录)

## 引言
本文件围绕会话模型（Session）进行深度技术文档梳理，重点聚焦以下方面：
- Session 表结构设计与字段语义（id、token、expiresAt、ipAddress、userAgent、userId）
- 唯一性约束（@@unique(token)）对会话冲突的防护机制
- 与 User 模型的级联删除关系（onDelete: Cascade）对数据一致性的保障
- 登录安全监控与异常行为检测中 ip 地址与 user agent 的存储意义
- 结合 Redis 缓存插件的“数据库+缓存”双重存储策略
- 提供会话创建、验证与销毁的实际调用路径与流程图，帮助读者快速定位实现位置

## 项目结构
本仓库采用多包工作区布局，认证相关能力集中在 better-auth 子项目中。会话模型定义位于 Prisma Schema 与迁移脚本中，并通过 better-auth 的适配器与 Express 服务对外暴露认证接口。

```mermaid
graph TB
subgraph "后端服务"
A["Express 应用<br/>apps/server-express-better-auth/src/index.ts"]
B["Better Auth 配置<br/>apps/server-express-better-auth/src/plugin/better-auth/index.ts"]
C["Prisma Schema<br/>apps/server-express-better-auth/db/prisma/schema.prisma"]
D["MySQL 迁移<br/>apps/server-express-better-auth/db/prisma/migrations/.../add_auth_models/migration.sql"]
end
subgraph "前端应用"
E["AuthContext<br/>apps/server-express-better-auth/web/src/contexts/AuthContext.tsx"]
F["LoginPage<br/>apps/server-express-better-auth/web/src/pages/LoginPage.tsx"]
end
subgraph "缓存"
G["Redis 缓存插件<br/>apps/server-express/src/plugin/redisCache.ts"]
end
A --> B
B --> C
C --> D
E --> A
F --> E
A -. 可选: 缓存读写 .-> G
```

图表来源
- [apps/server-express-better-auth/src/index.ts](file://apps/server-express-better-auth/src/index.ts#L1-L70)
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L1-L43)
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L28-L41)
- [apps/server-express-better-auth/db/prisma/migrations/20251014032921_add_auth_models/migration.sql](file://apps/server-express-better-auth/db/prisma/migrations/20251014032921_add_auth_models/migration.sql#L18-L31)
- [apps/server-express-better-auth/web/src/contexts/AuthContext.tsx](file://apps/server-express-better-auth/web/src/contexts/AuthContext.tsx#L53-L120)
- [apps/server-express-better-auth/web/src/pages/LoginPage.tsx](file://apps/server-express-better-auth/web/src/pages/LoginPage.tsx#L1-L125)
- [apps/server-express/src/plugin/redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts#L1-L91)

章节来源
- [apps/server-express-better-auth/src/index.ts](file://apps/server-express-better-auth/src/index.ts#L1-L70)
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L1-L43)
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L28-L41)
- [apps/server-express-better-auth/db/prisma/migrations/20251014032921_add_auth_models/migration.sql](file://apps/server-express-better-auth/db/prisma/migrations/20251014032921_add_auth_models/migration.sql#L18-L31)
- [apps/server-express-better-auth/web/src/contexts/AuthContext.tsx](file://apps/server-express-better-auth/web/src/contexts/AuthContext.tsx#L53-L120)
- [apps/server-express-better-auth/web/src/pages/LoginPage.tsx](file://apps/server-express-better-auth/web/src/pages/LoginPage.tsx#L1-L125)
- [apps/server-express/src/plugin/redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts#L1-L91)

## 核心组件
- 会话模型（Session）
  - 关键字段：id、expiresAt、token、ipAddress、userAgent、userId
  - 唯一性约束：token 唯一（@@unique(token)）
  - 外键关系：userId 关联 User，onDelete: Cascade
- 用户模型（User）
  - 与 Session 一对多关系（sessions）
- Redis 缓存插件
  - 提供 setCache/getCache/deleteCache 封装，支持 TTL 与可用性检查
- Better Auth 服务
  - 通过 prisma 适配器与 MySQL 集成，提供 /api/auth/* 接口

章节来源
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L28-L41)
- [apps/server-express-better-auth/db/prisma/migrations/20251014032921_add_auth_models/migration.sql](file://apps/server-express-better-auth/db/prisma/migrations/20251014032921_add_auth_models/migration.sql#L18-L31)
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L1-L43)
- [apps/server-express/src/plugin/redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts#L1-L91)

## 架构总览
会话生命周期涉及“创建—验证—失效/销毁”三个阶段。后端通过 better-auth 暴露认证接口，Prisma Schema 定义会话表结构，Redis 插件用于缓存会话状态以提升查询性能与容错能力。

```mermaid
sequenceDiagram
participant FE as "前端应用<br/>AuthContext.tsx"
participant API as "后端服务<br/>/api/auth/*"
participant BA as "Better Auth<br/>index.ts"
participant PRISMA as "Prisma Schema<br/>schema.prisma"
participant MYSQL as "MySQL"
participant REDIS as "Redis 缓存<br/>redisCache.ts"
FE->>API : "POST /api/auth/sign-in/email"
API->>BA : "转发请求"
BA->>PRISMA : "校验凭据并创建会话记录"
PRISMA->>MYSQL : "INSERT session"
BA-->>FE : "返回会话与用户信息"
FE->>API : "GET /api/auth/get-session"
API->>BA : "转发请求"
BA->>PRISMA : "查询有效会话"
alt "启用缓存"
PRISMA->>REDIS : "读取/写入缓存"
end
PRISMA->>MYSQL : "查询会话"
MYSQL-->>PRISMA : "返回会话"
PRISMA-->>BA : "返回会话"
BA-->>FE : "返回用户信息"
FE->>API : "POST /api/auth/sign-out"
API->>BA : "转发请求"
BA->>PRISMA : "删除会话记录"
PRISMA->>MYSQL : "DELETE session"
BA-->>FE : "返回成功"
```

图表来源
- [apps/server-express-better-auth/src/index.ts](file://apps/server-express-better-auth/src/index.ts#L1-L70)
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L1-L43)
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L28-L41)
- [apps/server-express-better-auth/web/src/contexts/AuthContext.tsx](file://apps/server-express-better-auth/web/src/contexts/AuthContext.tsx#L53-L120)
- [apps/server-express/src/plugin/redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts#L1-L91)

## 详细组件分析

### Session 表结构与字段职责
- id
  - 会话主键，字符串类型，作为数据库记录标识
- token
  - 会话令牌，唯一性约束（@@unique(token)），用于鉴权与会话识别
- expiresAt
  - 会话过期时间，用于判断会话是否仍处于有效期内
- ipAddress
  - 登录时客户端 IP，用于安全审计与异常行为检测
- userAgent
  - 登录时客户端 UA，辅助识别设备/浏览器特征
- userId
  - 关联 User 的外键，onDelete: Cascade 保证用户删除时级联清理会话

```mermaid
erDiagram
USER {
string id PK
string email
string username
datetime createdAt
datetime updatedAt
}
SESSION {
string id PK
datetime expiresAt
string token UK
string ipAddress
string userAgent
string userId FK
datetime createdAt
datetime updatedAt
}
USER ||--o{ SESSION : "拥有多个会话"
```

图表来源
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L10-L26)
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L28-L41)
- [apps/server-express-better-auth/db/prisma/migrations/20251014032921_add_auth_models/migration.sql](file://apps/server-express-better-auth/db/prisma/migrations/20251014032921_add_auth_models/migration.sql#L18-L31)

章节来源
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L28-L41)
- [apps/server-express-better-auth/db/prisma/migrations/20251014032921_add_auth_models/migration.sql](file://apps/server-express-better-auth/db/prisma/migrations/20251014032921_add_auth_models/migration.sql#L18-L31)

### 唯一性约束与会话冲突防护
- token 唯一性约束确保同一时刻不会出现重复的会话令牌，避免并发场景下的会话覆盖或冲突
- 当尝试插入重复 token 时，数据库层将拒绝该操作，从而阻止会话冲突
- 建议在业务层捕获唯一性冲突异常并返回明确的错误码，便于前端与日志系统定位问题

章节来源
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L39-L40)
- [apps/server-express-better-auth/db/prisma/migrations/20251014032921_add_auth_models/migration.sql](file://apps/server-express-better-auth/db/prisma/migrations/20251014032921_add_auth_models/migration.sql#L29-L30)

### 与 User 模型的级联删除关系
- 关系定义：Session.userId -> User.id，onDelete: Cascade
- 影响：当用户被删除时，其所有会话记录将被自动清理，避免悬挂会话导致的数据不一致
- 适用场景：用户注销、账户合并或批量清理等

章节来源
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L36-L38)
- [apps/server-express-better-auth/db/prisma/migrations/20251014032921_add_auth_models/migration.sql](file://apps/server-express-better-auth/db/prisma/migrations/20251014032921_add_auth_models/migration.sql#L65-L66)

### 登录安全监控与异常行为检测
- ip 地址与 user agent 的存储可用于：
  - 登录来源追踪与审计
  - 异常登录检测（如短时间内跨地域登录、UA 变化）
  - 风险评分与二次验证触发
- 建议在会话创建时记录并持久化，同时在会话验证阶段对比关键字段变化，触发风控策略

章节来源
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L34-L35)
- [apps/server-express-better-auth/src/index.ts](file://apps/server-express-better-auth/src/index.ts#L47-L55)

### 会话生命周期流程（创建—验证—销毁）

#### 创建会话（登录）
- 前端调用登录接口，后端通过 better-auth 处理
- better-auth 使用 prisma 适配器创建会话记录，写入数据库
- 返回会话与用户信息给前端

```mermaid
sequenceDiagram
participant FE as "前端 LoginPage.tsx"
participant API as "后端 /api/auth/*"
participant BA as "Better Auth"
participant PRISMA as "Prisma Schema"
participant MYSQL as "MySQL"
FE->>API : "POST /api/auth/sign-in/email"
API->>BA : "转发请求"
BA->>PRISMA : "创建会话记录"
PRISMA->>MYSQL : "INSERT session"
MYSQL-->>PRISMA : "返回成功"
PRISMA-->>BA : "返回会话"
BA-->>FE : "返回会话与用户"
```

图表来源
- [apps/server-express-better-auth/web/src/pages/LoginPage.tsx](file://apps/server-express-better-auth/web/src/pages/LoginPage.tsx#L1-L125)
- [apps/server-express-better-auth/src/index.ts](file://apps/server-express-better-auth/src/index.ts#L1-L70)
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L1-L43)
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L28-L41)

#### 验证会话（获取当前会话）
- 前端定期或在路由加载时调用获取会话接口
- 后端查询数据库中有效的会话记录，必要时结合缓存加速
- 返回当前用户信息，若无有效会话则返回空或未登录状态

```mermaid
sequenceDiagram
participant FE as "前端 AuthContext.tsx"
participant API as "后端 /api/auth/*"
participant BA as "Better Auth"
participant PRISMA as "Prisma Schema"
participant MYSQL as "MySQL"
participant REDIS as "Redis 缓存"
FE->>API : "GET /api/auth/get-session"
API->>BA : "转发请求"
BA->>PRISMA : "查询有效会话"
alt "启用缓存"
PRISMA->>REDIS : "读取缓存"
REDIS-->>PRISMA : "命中/未命中"
end
PRISMA->>MYSQL : "查询会话"
MYSQL-->>PRISMA : "返回会话"
PRISMA-->>BA : "返回会话"
BA-->>FE : "返回用户信息"
```

图表来源
- [apps/server-express-better-auth/web/src/contexts/AuthContext.tsx](file://apps/server-express-better-auth/web/src/contexts/AuthContext.tsx#L53-L120)
- [apps/server-express-better-auth/src/index.ts](file://apps/server-express-better-auth/src/index.ts#L1-L70)
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L1-L43)
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L28-L41)
- [apps/server-express/src/plugin/redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts#L1-L91)

#### 销毁会话（登出）
- 前端调用登出接口
- 后端删除对应会话记录，清理缓存
- 返回成功响应，前端清除本地用户状态

```mermaid
sequenceDiagram
participant FE as "前端 AuthContext.tsx"
participant API as "后端 /api/auth/*"
participant BA as "Better Auth"
participant PRISMA as "Prisma Schema"
participant MYSQL as "MySQL"
participant REDIS as "Redis 缓存"
FE->>API : "POST /api/auth/sign-out"
API->>BA : "转发请求"
BA->>PRISMA : "删除会话记录"
PRISMA->>MYSQL : "DELETE session"
PRISMA->>REDIS : "删除缓存"
MYSQL-->>PRISMA : "返回成功"
PRISMA-->>BA : "返回成功"
BA-->>FE : "返回成功"
```

图表来源
- [apps/server-express-better-auth/web/src/contexts/AuthContext.tsx](file://apps/server-express-better-auth/web/src/contexts/AuthContext.tsx#L294-L300)
- [apps/server-express-better-auth/src/index.ts](file://apps/server-express-better-auth/src/index.ts#L1-L70)
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L1-L43)
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L28-L41)
- [apps/server-express/src/plugin/redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts#L72-L85)

### 数据流与算法要点
- 会话创建：校验凭据 -> 生成 token -> 写入数据库（唯一性约束）-> 返回会话
- 会话验证：根据 token 查询会话 -> 判断 expiresAt 是否过期 -> 返回用户信息
- 会话销毁：删除会话记录 -> 清理缓存 -> 返回成功

```mermaid
flowchart TD
Start(["进入会话流程"]) --> CreateOrValidate{"操作类型？"}
CreateOrValidate --> |创建| Create["校验凭据并生成会话"]
CreateOrValidate --> |验证| Validate["按 token 查询并校验有效期"]
CreateOrValidate --> |销毁| Destroy["删除会话记录并清理缓存"]
Create --> UniqueCheck["唯一性约束校验"]
UniqueCheck --> |冲突| Conflict["返回错误并终止"]
UniqueCheck --> |通过| Persist["写入数据库"]
Persist --> ReturnCreate["返回会话"]
Validate --> Expired{"是否过期？"}
Expired --> |是| ReturnExpired["返回未登录/过期"]
Expired --> |否| ReturnValid["返回用户信息"]
Destroy --> Purge["删除记录并清理缓存"]
Purge --> ReturnDestroy["返回成功"]
ReturnCreate --> End(["结束"])
ReturnValid --> End
ReturnExpired --> End
ReturnDestroy --> End
Conflict --> End
```

图表来源
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L28-L41)
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L1-L43)
- [apps/server-express/src/plugin/redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts#L1-L91)

## 依赖分析
- 会话模型依赖 Prisma Schema 与 MySQL 迁移脚本定义表结构
- better-auth 通过 prisma 适配器与数据库交互，提供认证接口
- 前端通过 AuthContext 发起认证请求，实现会话创建、验证与销毁
- Redis 缓存插件为会话状态提供可选的高性能读写路径

```mermaid
graph LR
FE["前端 AuthContext.tsx"] --> API["/api/auth/*"]
API --> BA["Better Auth"]
BA --> PRISMA["Prisma Schema"]
PRISMA --> MYSQL["MySQL"]
BA --> REDIS["Redis 缓存"]
```

图表来源
- [apps/server-express-better-auth/web/src/contexts/AuthContext.tsx](file://apps/server-express-better-auth/web/src/contexts/AuthContext.tsx#L53-L120)
- [apps/server-express-better-auth/src/index.ts](file://apps/server-express-better-auth/src/index.ts#L1-L70)
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L1-L43)
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L28-L41)
- [apps/server-express/src/plugin/redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts#L1-L91)

章节来源
- [apps/server-express-better-auth/src/index.ts](file://apps/server-express-better-auth/src/index.ts#L1-L70)
- [apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L1-L43)
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L28-L41)
- [apps/server-express/src/plugin/redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts#L1-L91)

## 性能考虑
- 唯一性约束（token）在高并发下可能引发唯一性冲突，建议：
  - 生成 token 时加入随机后缀或时间戳片段，降低碰撞概率
  - 对唯一性冲突进行幂等处理，避免重复插入
- Redis 缓存：
  - 读取会话时优先命中缓存，减少数据库压力
  - 设置合理 TTL，避免缓存陈旧
  - 对 Redis 不可用时降级为直连数据库，保证服务可用性
- 数据库层面：
  - 为 token 建立唯一索引，确保查询效率
  - 为 expiresAt 建立索引，加速过期会话清理

章节来源
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L39-L40)
- [apps/server-express-better-auth/db/prisma/migrations/20251014032921_add_auth_models/migration.sql](file://apps/server-express-better-auth/db/prisma/migrations/20251014032921_add_auth_models/migration.sql#L29-L30)
- [apps/server-express/src/plugin/redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts#L1-L91)

## 故障排查指南
- 登录后无法获取会话
  - 检查 /api/auth/get-session 是否正确转发至 better-auth
  - 确认 Redis 连接状态与可用性
  - 核对 expiresAt 是否已过期
- 唯一性冲突
  - token 重复导致插入失败，检查 token 生成策略与幂等性
- 级联删除异常
  - 用户删除后会话未清理，检查 onDelete: Cascade 配置与外键约束
- 登录来源异常
  - 检查 trust proxy 配置，确保获取真实客户端 IP

章节来源
- [apps/server-express-better-auth/src/index.ts](file://apps/server-express-better-auth/src/index.ts#L47-L55)
- [apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L36-L38)
- [apps/server-express-better-auth/db/prisma/migrations/20251014032921_add_auth_models/migration.sql](file://apps/server-express-better-auth/db/prisma/migrations/20251014032921_add_auth_models/migration.sql#L65-L66)
- [apps/server-express/src/plugin/redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts#L1-L91)

## 结论
- Session 表通过 id、token、expiresAt、ipAddress、userAgent、userId 等字段完整覆盖会话生命周期的关键要素
- token 唯一性约束有效防止会话冲突；onDelete: Cascade 保障用户删除后的数据一致性
- ip 地址与 user agent 的存储为登录安全监控与异常行为检测提供基础数据
- 结合 Redis 缓存可显著提升会话查询性能与系统可用性
- 前端通过 AuthContext 与后端 better-auth 协作，形成清晰的会话创建—验证—销毁闭环

## 附录
- 实际调用路径参考
  - 登录：/api/auth/sign-in/email
  - 注册：/api/auth/sign-up
  - 获取会话：/api/auth/get-session
  - 登出：/api/auth/sign-out
- 代码示例路径（不直接展示代码内容）
  - 会话模型定义：[apps/server-express-better-auth/db/prisma/schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L28-L41)
  - MySQL 迁移（唯一索引与外键）：[apps/server-express-better-auth/db/prisma/migrations/20251014032921_add_auth_models/migration.sql](file://apps/server-express-better-auth/db/prisma/migrations/20251014032921_add_auth_models/migration.sql#L29-L31)
  - better-auth 配置与适配器：[apps/server-express-better-auth/src/plugin/better-auth/index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L1-L43)
  - Express 服务与认证路由挂载：[apps/server-express-better-auth/src/index.ts](file://apps/server-express-better-auth/src/index.ts#L1-L70)
  - 前端登录与会话检查：[apps/server-express-better-auth/web/src/pages/LoginPage.tsx](file://apps/server-express-better-auth/web/src/pages/LoginPage.tsx#L1-L125)、[apps/server-express-better-auth/web/src/contexts/AuthContext.tsx](file://apps/server-express-better-auth/web/src/contexts/AuthContext.tsx#L53-L120)
  - Redis 缓存封装：[apps/server-express/src/plugin/redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts#L1-L91)