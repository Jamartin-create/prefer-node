# 任务API

<cite>
**本文引用的文件**
- [apps/server-express/src/routes/task.ts](file://apps/server-express/src/routes/task.ts)
- [apps/server-express/src/plugin/socket.io.ts](file://apps/server-express/src/plugin/socket.io.ts)
- [apps/server-express/src/plugin/redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts)
- [apps/server-express/src/index.ts](file://apps/server-express/src/index.ts)
- [apps/server-express/src/routes/index.ts](file://apps/server-express/src/routes/index.ts)
- [apps/server-express/src/plugin/passport.ts](file://apps/server-express/src/plugin/passport.ts)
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
本文件聚焦于任务相关API，特别是POST /v1/tasks/todo端点的功能与使用方式。该接口通过Express中间件链路完成用户会话校验，并在会话有效时与Socket.IO实时通信系统集成，借助Redis缓存查询目标用户的Socket连接列表，用于后续向指定用户推送任务事件。当前实现中，该端点仅完成会话校验、Socket服务可用性检查以及连接查找，尚未实际触发推送动作；但其设计已为后续扩展推送逻辑提供了清晰的集成点。

## 项目结构
后端采用Express框架，路由挂载在/v1/tasks下，Socket.IO在HTTP服务器启动时初始化，Redis作为Socket连接状态的共享缓存。认证流程由Passport中间件负责，结合express-session与JWT中间件共同保障会话有效性。

```mermaid
graph TB
subgraph "应用入口"
IDX["index.ts<br/>启动HTTP服务器/挂载路由/初始化Socket/连接Redis"]
end
subgraph "路由层"
ROUTES_IDX["routes/index.ts<br/>挂载 /v1/tasks 路由"]
TASK_ROUTE["routes/task.ts<br/>POST /v1/tasks/todo"]
end
subgraph "插件层"
PASSPORT["plugin/passport.ts<br/>序列化/反序列化用户"]
SOCKET_IO["plugin/socket.io.ts<br/>Socket.IO服务/连接注册/断开清理"]
REDIS["plugin/redisCache.ts<br/>Redis连接/读写封装"]
end
IDX --> ROUTES_IDX
ROUTES_IDX --> TASK_ROUTE
TASK_ROUTE --> SOCKET_IO
TASK_ROUTE --> REDIS
IDX --> SOCKET_IO
IDX --> REDIS
IDX --> PASSPORT
```

图表来源
- [apps/server-express/src/index.ts](file://apps/server-express/src/index.ts#L1-L80)
- [apps/server-express/src/routes/index.ts](file://apps/server-express/src/routes/index.ts#L1-L28)
- [apps/server-express/src/routes/task.ts](file://apps/server-express/src/routes/task.ts#L1-L28)
- [apps/server-express/src/plugin/socket.io.ts](file://apps/server-express/src/plugin/socket.io.ts#L1-L78)
- [apps/server-express/src/plugin/redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts#L1-L91)
- [apps/server-express/src/plugin/passport.ts](file://apps/server-express/src/plugin/passport.ts#L1-L35)

章节来源
- [apps/server-express/src/index.ts](file://apps/server-express/src/index.ts#L1-L80)
- [apps/server-express/src/routes/index.ts](file://apps/server-express/src/routes/index.ts#L1-L28)

## 核心组件
- 会话中间件链路
  - JWT中间件：对受保护路径进行签名校验，注入auth属性。
  - Session中间件：维护会话状态。
  - Passport中间件：序列化/反序列化用户，结合Redis缓存提升用户对象加载效率。
- Socket.IO服务
  - 在HTTP服务器上创建Socket.IO实例，监听连接、加入房间、断开等事件。
  - 使用Redis缓存维护“用户ID到Socket ID列表”的映射，以及“Socket ID到用户ID”的字典。
- Redis缓存
  - 提供连接生命周期管理、get/set/del操作与就绪状态检查。
- 任务路由
  - POST /v1/tasks/todo：基于会话校验与Socket服务可用性检查，查询目标用户连接并返回结果。

章节来源
- [apps/server-express/src/index.ts](file://apps/server-express/src/index.ts#L1-L80)
- [apps/server-express/src/plugin/passport.ts](file://apps/server-express/src/plugin/passport.ts#L1-L35)
- [apps/server-express/src/plugin/socket.io.ts](file://apps/server-express/src/plugin/socket.io.ts#L1-L78)
- [apps/server-express/src/plugin/redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts#L1-L91)
- [apps/server-express/src/routes/task.ts](file://apps/server-express/src/routes/task.ts#L1-L28)

## 架构总览
POST /v1/tasks/todo的调用流程如下：
- 客户端携带会话凭据访问 /v1/tasks/todo。
- Express中间件链完成JWT与Session校验，确保 req.user 存在且有效。
- 路由处理器获取Socket.IO实例并检查其可用性。
- 从Redis缓存读取用户到Socket ID的映射，定位目标用户连接。
- 返回响应（当前实现未执行实际推送）。

```mermaid
sequenceDiagram
participant C as "客户端"
participant E as "Express 应用(index.ts)"
participant R as "任务路由(task.ts)"
participant S as "Socket.IO(socket.io.ts)"
participant RC as "Redis 缓存(redisCache.ts)"
C->>E : "POST /v1/tasks/todo"
E->>E : "JWT/Session 校验<br/>注入 req.user"
E->>R : "进入 /v1/tasks/todo 路由"
R->>R : "检查 req.user 是否存在"
R->>S : "获取 Socket.IO 实例"
R->>RC : "读取 REDIS_LIST_KEY"
RC-->>R : "返回用户->Socket ID 列表"
R->>R : "根据 req.user.id 查找目标连接"
R-->>C : "返回响应(当前未推送)"
```

图表来源
- [apps/server-express/src/index.ts](file://apps/server-express/src/index.ts#L1-L80)
- [apps/server-express/src/routes/task.ts](file://apps/server-express/src/routes/task.ts#L1-L28)
- [apps/server-express/src/plugin/socket.io.ts](file://apps/server-express/src/plugin/socket.io.ts#L1-L78)
- [apps/server-express/src/plugin/redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts#L1-L91)

## 详细组件分析

### POST /v1/tasks/todo 接口
- 功能概述
  - 基于会话状态(req.user)进行权限校验，未登录返回401。
  - 检查Socket.IO服务是否可用，否则返回错误。
  - 通过Redis缓存获取用户Socket连接列表，定位目标用户连接是否存在。
  - 当前实现返回通用成功响应，未执行实际推送。
- 请求与响应
  - 方法：POST
  - 路径：/v1/tasks/todo
  - 认证：需要有效会话（req.user存在）
  - 成功响应：包含业务码与消息字段
  - 失败响应：
    - 401：会话已过期
    - 400：Socket服务异常 或 未找到目标连接
- 关键行为
  - 依赖会话中间件链路确保用户身份有效。
  - 依赖Socket.IO服务实例与Redis缓存维持连接状态。
  - 依赖用户ID到Socket ID映射进行目标定位。

章节来源
- [apps/server-express/src/routes/task.ts](file://apps/server-express/src/routes/task.ts#L1-L28)

### Socket.IO 集成与Redis缓存
- 连接注册与断开
  - 客户端通过Socket.IO加入房间时，服务端将Socket ID与用户ID双向映射写入Redis。
  - 断开时移除对应Socket ID，若用户无剩余连接则删除该用户条目。
- 缓存键设计
  - REDIS_LIST_KEY：用户ID到Socket ID列表的映射。
  - REDIS_DICT_KEY：Socket ID到用户ID的字典。
- 数据结构
  - 用户ID映射：{ [userId]: { user, socket_ids: [sid...] } }
  - Socket ID映射：{ [sid]: userId }

```mermaid
flowchart TD
Start(["客户端加入房间"]) --> Load["从Redis读取映射"]
Load --> UpdateDict["更新 Socket ID -> 用户ID 字典"]
UpdateDict --> UpdateList{"用户ID已有连接?"}
UpdateList --> |是| Append["追加Socket ID到列表"]
UpdateList --> |否| NewEntry["创建新用户条目(含socket_ids)"]
Append --> Save["写回Redis映射"]
NewEntry --> Save
Save --> End(["完成"])
```

图表来源
- [apps/server-express/src/plugin/socket.io.ts](file://apps/server-express/src/plugin/socket.io.ts#L1-L78)
- [apps/server-express/src/plugin/redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts#L1-L91)

章节来源
- [apps/server-express/src/plugin/socket.io.ts](file://apps/server-express/src/plugin/socket.io.ts#L1-L78)

### 会话中间件链路
- 中间件顺序与职责
  - JWT中间件：校验签名，注入auth属性。
  - Session中间件：维护会话。
  - Passport中间件：序列化/反序列化用户，结合Redis缓存提升用户对象加载效率。
- 会话状态与权限
  - 任务路由通过req.user判断用户是否已登录，未登录返回401。

章节来源
- [apps/server-express/src/index.ts](file://apps/server-express/src/index.ts#L1-L80)
- [apps/server-express/src/plugin/passport.ts](file://apps/server-express/src/plugin/passport.ts#L1-L35)

## 依赖关系分析
- 组件耦合
  - 任务路由依赖Socket.IO服务实例与Redis缓存。
  - Socket.IO服务依赖Redis缓存以维护跨进程/跨实例的连接状态。
  - 应用入口负责初始化HTTP服务器、挂载路由、启动Socket.IO与连接Redis。
- 外部依赖
  - Redis：提供连接状态共享与持久化。
  - Socket.IO：提供实时通信能力。
  - Passport/Session/JWT：提供会话与权限控制。

```mermaid
graph LR
TASK["routes/task.ts"] --> IO["plugin/socket.io.ts"]
TASK --> RC["plugin/redisCache.ts"]
IO --> RC
IDX["index.ts"] --> IO
IDX --> RC
IDX --> PASS["plugin/passport.ts"]
ROUTES["routes/index.ts"] --> TASK
```

图表来源
- [apps/server-express/src/routes/task.ts](file://apps/server-express/src/routes/task.ts#L1-L28)
- [apps/server-express/src/plugin/socket.io.ts](file://apps/server-express/src/plugin/socket.io.ts#L1-L78)
- [apps/server-express/src/plugin/redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts#L1-L91)
- [apps/server-express/src/index.ts](file://apps/server-express/src/index.ts#L1-L80)
- [apps/server-express/src/routes/index.ts](file://apps/server-express/src/routes/index.ts#L1-L28)
- [apps/server-express/src/plugin/passport.ts](file://apps/server-express/src/plugin/passport.ts#L1-L35)

章节来源
- [apps/server-express/src/index.ts](file://apps/server-express/src/index.ts#L1-L80)
- [apps/server-express/src/routes/index.ts](file://apps/server-express/src/routes/index.ts#L1-L28)

## 性能考量
- Redis连接与可用性
  - Redis连接状态通过就绪标志位维护，不可用时跳过读写操作并记录日志。
  - 建议在高并发场景下复用连接池与合理设置TTL。
- Socket连接查找
  - 通过Redis一次性读取映射，时间复杂度近似O(1)。
  - 若用户多端登录，需考虑向多个Socket ID广播或选择策略。
- 中间件链路
  - JWT与Session校验在请求早期完成，避免重复校验。
  - Passport的用户缓存可减少数据库访问。

章节来源
- [apps/server-express/src/plugin/redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts#L1-L91)
- [apps/server-express/src/plugin/socket.io.ts](file://apps/server-express/src/plugin/socket.io.ts#L1-L78)

## 故障排查指南
- 会话未登录
  - 现象：返回401。
  - 排查：确认客户端携带正确的Cookie/JWT；检查JWT中间件配置与签名密钥。
- Socket服务异常
  - 现象：返回400。
  - 排查：确认应用已调用挂载Socket.IO；检查服务端日志中Socket.IO初始化是否成功。
- 未找到目标连接
  - 现象：返回400。
  - 排查：确认客户端已通过Socket.IO加入房间并完成注册；检查Redis中两个键的状态。
- Redis连接问题
  - 现象：缓存读写被跳过或报错。
  - 排查：检查环境变量与连接URL；查看Redis客户端日志；确认Redis服务可用。
- 调试建议
  - 检查Redis缓存中的连接状态
    - 键名：ws:sockets（用户ID到Socket ID列表）、ws:sockets:dict（Socket ID到用户ID字典）
    - 操作：使用Redis客户端命令查看键值，确认用户ID映射与Socket ID列表是否正确
  - 观察服务端日志
    - Socket.IO连接/断开事件日志
    - Passport用户缓存命中/缺失日志
    - Redis客户端错误/就绪状态日志

章节来源
- [apps/server-express/src/routes/task.ts](file://apps/server-express/src/routes/task.ts#L1-L28)
- [apps/server-express/src/plugin/socket.io.ts](file://apps/server-express/src/plugin/socket.io.ts#L1-L78)
- [apps/server-express/src/plugin/redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts#L1-L91)
- [apps/server-express/src/plugin/passport.ts](file://apps/server-express/src/plugin/passport.ts#L1-L35)

## 结论
POST /v1/tasks/todo当前实现了会话校验、Socket服务可用性检查与目标连接查找，为后续任务事件推送提供了基础。通过Redis共享连接状态与Socket.IO事件机制，系统具备良好的扩展性。建议在保持现有安全与一致性前提下，逐步完善推送逻辑与错误处理，同时加强监控与日志以便快速定位问题。

## 附录
- API定义
  - 方法：POST
  - 路径：/v1/tasks/todo
  - 认证：需要有效会话（req.user存在）
  - 成功响应：业务码与消息字段
  - 失败响应：401（会话已过期）、400（Socket服务异常/未找到目标连接）
- 典型应用场景
  - 任务分配通知：管理员或系统向特定用户推送新任务事件
  - 实时提醒：任务状态变更、截止时间临近等
- 前置条件
  - 已建立WebSocket连接并完成加入房间注册
  - Redis服务可用且连接已建立
  - 会话有效（req.user存在）