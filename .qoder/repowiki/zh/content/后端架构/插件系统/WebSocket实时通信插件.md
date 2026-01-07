# WebSocket实时通信插件

<cite>
**本文引用的文件**
- [apps/server-express/src/plugin/socket.io.ts](file://apps/server-express/src/plugin/socket.io.ts)
- [apps/server-express/src/index.ts](file://apps/server-express/src/index.ts)
- [apps/server-express/src/plugin/redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts)
- [apps/server-express/src/routes/task.ts](file://apps/server-express/src/routes/task.ts)
- [apps/server-express/src/plugin/logger.ts](file://apps/server-express/src/plugin/logger.ts)
</cite>

## 目录
1. [简介](#简介)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [详细组件分析](#详细组件分析)
6. [依赖分析](#依赖分析)
7. [性能考虑](#性能考虑)
8. [故障排查指南](#故障排查指南)
9. [结论](#结论)
10. [附录](#附录)

## 简介
本文件系统性地文档化基于 Socket.IO 的实时通信插件集成方式，涵盖以下要点：
- mountSocket 函数如何将 HTTP 服务器与 Socket.IO 服务绑定
- connection 事件的处理流程，以及 join/disconnect/error 事件的监听逻辑
- 用户会话与 Socket ID 的映射关系（通过 REDIS_LIST_KEY 和 REDIS_DICT_KEY 在 Redis 中持久化）
- 如何利用 Redis 缓存插件实现跨节点会话共享
- getIo 函数的单例模式设计目的
- 客户端连接示例、消息广播模式的设计扩展建议
- 针对连接泄漏、状态不同步等常见问题的预防措施

## 项目结构
该插件位于 Express 应用中，与 HTTP 服务器、会话中间件、Redis 缓存协同工作。关键集成点如下：
- 应用启动时创建 HTTP 服务器并挂载路由与中间件
- 启动 Redis 连接后，调用 mountSocket 将 Socket.IO 绑定到 HTTP 服务器
- 业务路由通过 getIo 获取 Socket.IO 实例，结合 Redis 存储进行广播或定向推送

```mermaid
graph TB
A["应用入口<br/>index.ts"] --> B["HTTP 服务器<br/>http.createServer"]
A --> C["挂载路由与中间件"]
A --> D["连接 Redis<br/>redisCache.ts"]
A --> E["绑定 Socket.IO<br/>socket.io.ts"]
F["业务路由<br/>task.ts"] --> G["获取 Socket.IO 单例<br/>getIo()"]
G --> H["读取 Redis 映射<br/>REDIS_LIST_KEY/REDIS_DICT_KEY"]
```

图表来源
- [apps/server-express/src/index.ts](file://apps/server-express/src/index.ts#L1-L80)
- [apps/server-express/src/plugin/socket.io.ts](file://apps/server-express/src/plugin/socket.io.ts#L1-L78)
- [apps/server-express/src/plugin/redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts#L1-L91)
- [apps/server-express/src/routes/task.ts](file://apps/server-express/src/routes/task.ts#L1-L28)

章节来源
- [apps/server-express/src/index.ts](file://apps/server-express/src/index.ts#L1-L80)

## 核心组件
- Socket.IO 插件：负责与 HTTP 服务器绑定、监听连接与事件、维护用户与 Socket ID 的映射关系，并持久化到 Redis
- Redis 缓存插件：提供 Redis 连接、set/get/del 封装及连接状态检测
- 应用入口：创建 HTTP 服务器、初始化中间件、连接 Redis、绑定 Socket.IO
- 业务路由：通过 getIo 获取 Socket.IO 实例，结合 Redis 数据进行广播或定向推送

章节来源
- [apps/server-express/src/plugin/socket.io.ts](file://apps/server-express/src/plugin/socket.io.ts#L1-L78)
- [apps/server-express/src/plugin/redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts#L1-L91)
- [apps/server-express/src/index.ts](file://apps/server-express/src/index.ts#L1-L80)
- [apps/server-express/src/routes/task.ts](file://apps/server-express/src/routes/task.ts#L1-L28)

## 架构总览
Socket.IO 与 Redis 的协作架构如下：
- HTTP 层：Express 提供 REST 接口与会话认证
- Socket.IO 层：监听连接、加入房间、断开清理、错误日志
- Redis 层：持久化用户到 Socket ID 列表、Socket ID 到用户 ID 的字典映射
- 业务层：通过 getIo 与 Redis 协作，实现广播或定向推送

```mermaid
graph TB
subgraph "HTTP 层"
R["REST 路由<br/>task.ts"]
S["会话中间件<br/>express-session/passport"]
end
subgraph "Socket.IO 层"
IO["Socket.IO 服务<br/>socket.io.ts"]
EV["事件监听<br/>connection/join/disconnect/error"]
end
subgraph "Redis 层"
K1["键: ws:sockets<br/>用户ID -> Socket ID 列表"]
K2["键: ws:sockets:dict<br/>Socket ID -> 用户ID"]
end
subgraph "应用入口"
M["mountSocket(server)<br/>index.ts"]
RC["connectRedis()<br/>redisCache.ts"]
end
R --> IO
S --> IO
M --> IO
RC --> IO
IO --> K1
IO --> K2
```

图表来源
- [apps/server-express/src/plugin/socket.io.ts](file://apps/server-express/src/plugin/socket.io.ts#L1-L78)
- [apps/server-express/src/plugin/redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts#L1-L91)
- [apps/server-express/src/index.ts](file://apps/server-express/src/index.ts#L1-L80)
- [apps/server-express/src/routes/task.ts](file://apps/server-express/src/routes/task.ts#L1-L28)

## 详细组件分析

### Socket.IO 插件：mountSocket 与事件处理
- 绑定 HTTP 服务器：通过 mountSocket(server) 创建 Socket.IO 服务实例并绑定到传入的 HTTP 服务器
- 连接生命周期：
  - connection：建立连接后注册 join/disconnect/error 事件
  - join：当客户端发送包含用户信息的 join 事件时，将用户与当前 Socket ID 建立映射，并写入 Redis
  - disconnect：当连接断开时，根据字典映射定位用户，从用户列表中移除该 Socket ID，并在列表为空时删除该用户项
  - error：记录错误日志
- 映射关系：
  - REDIS_LIST_KEY：用户 ID -> { user, socket_ids[] }，用于按用户查找所有活跃 Socket ID
  - REDIS_DICT_KEY：Socket ID -> 用户 ID，用于按 Socket ID 快速反查用户

```mermaid
sequenceDiagram
participant Client as "客户端"
participant Server as "HTTP 服务器"
participant IO as "Socket.IO 服务"
participant Redis as "Redis"
Client->>Server : "发起 HTTP 请求"
Server->>IO : "Socket.IO 服务已绑定"
Client->>IO : "connection 事件"
IO->>IO : "注册 join/disconnect/error 监听器"
Client->>IO : "join { user }"
IO->>Redis : "读取 REDIS_LIST_KEY/REDIS_DICT_KEY"
IO->>Redis : "写入用户与 Socket ID 映射"
IO-->>Client : "确认连接"
Client->>IO : "disconnect"
IO->>Redis : "读取映射"
IO->>Redis : "从用户列表移除该 Socket ID"
IO-->>Client : "断开完成"
Client->>IO : "error"
IO-->>Client : "记录错误日志"
```

图表来源
- [apps/server-express/src/plugin/socket.io.ts](file://apps/server-express/src/plugin/socket.io.ts#L1-L78)
- [apps/server-express/src/plugin/redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts#L1-L91)

章节来源
- [apps/server-express/src/plugin/socket.io.ts](file://apps/server-express/src/plugin/socket.io.ts#L1-L78)

### getIo 单例模式设计
- 设计目的：确保在整个应用生命周期内仅存在一个 Socket.IO 实例，避免重复创建导致资源浪费与状态不一致
- 使用方式：业务路由通过 getIo() 获取实例，若尚未绑定则返回空值，便于上层进行容错处理
- 与 mountSocket 的配合：mountSocket(server) 在首次调用时创建实例；后续 getIo() 返回同一实例

```mermaid
flowchart TD
Start(["调用 getIo()"]) --> Check{"是否存在实例？"}
Check --> |否| ReturnNull["返回 null"]
Check --> |是| ReturnInstance["返回实例"]
```

图表来源
- [apps/server-express/src/plugin/socket.io.ts](file://apps/server-express/src/plugin/socket.io.ts#L74-L78)

章节来源
- [apps/server-express/src/plugin/socket.io.ts](file://apps/server-express/src/plugin/socket.io.ts#L74-L78)

### Redis 缓存插件：连接与读写封装
- 连接管理：connectRedis() 建立 Redis 客户端连接，监听 error/ready/end 事件，维护 isReady 状态
- 读写封装：getCache/setCache/deleteCache 对 Redis 操作进行封装，自动 JSON 序列化/反序列化，并在连接不可用时进行降级处理（返回 null 或跳过操作）
- TTL 设置：默认缓存过期时间为 1 小时，可根据业务需求调整

```mermaid
flowchart TD
A["调用 setCache(key,value)"] --> Ready{"Redis 是否可用？"}
Ready --> |否| Warn["记录警告并跳过写入"]
Ready --> |是| Serialize["JSON 序列化"]
Serialize --> Set["执行 SET EX"]
Set --> Done["完成"]
B["调用 getCache(key)"] --> Ready2{"Redis 是否可用？"}
Ready2 --> |否| Null["返回 null"]
Ready2 --> |是| Get["执行 GET"]
Get --> Parse{"是否命中？"}
Parse --> |否| Null
Parse --> |是| Unmarshal["JSON 反序列化"]
Unmarshal --> Return["返回数据"]
```

图表来源
- [apps/server-express/src/plugin/redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts#L1-L91)

章节来源
- [apps/server-express/src/plugin/redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts#L1-L91)

### 应用入口：HTTP 服务器与 Socket.IO 绑定
- 创建 HTTP 服务器并挂载中间件（会话、速率限制、CORS、Helmet 等）
- 初始化 Redis 连接
- 调用 mountSocket(server) 将 Socket.IO 绑定到 HTTP 服务器
- 启动监听端口

```mermaid
sequenceDiagram
participant Boot as "应用启动"
participant HTTP as "HTTP 服务器"
participant Redis as "Redis"
participant IO as "Socket.IO"
Boot->>HTTP : "createServer(app)"
Boot->>Redis : "connectRedis()"
Boot->>IO : "mountSocket(HTTP)"
Boot->>HTTP : "listen(PORT)"
```

图表来源
- [apps/server-express/src/index.ts](file://apps/server-express/src/index.ts#L1-L80)

章节来源
- [apps/server-express/src/index.ts](file://apps/server-express/src/index.ts#L1-L80)

### 业务路由：通过 getIo 与 Redis 协作
- 示例：任务路由通过 getIo() 获取 Socket.IO 实例，再从 Redis 读取用户到 Socket ID 的映射，从而判断目标连接是否存在
- 扩展思路：可在业务层基于用户 ID 或 Socket ID 列表向客户端推送消息

章节来源
- [apps/server-express/src/routes/task.ts](file://apps/server-express/src/routes/task.ts#L1-L28)

## 依赖分析
- 组件耦合
  - socket.io.ts 依赖 redisCache.ts 的 getCache/setCache
  - index.ts 依赖 socket.io.ts 的 mountSocket 与 redisCache.ts 的 connectRedis
  - routes/task.ts 依赖 socket.io.ts 的 getIo 与 redisCache.ts 的 getCache
- 外部依赖
  - Socket.IO 服务端库
  - Redis 客户端库
  - Express 与会话中间件

```mermaid
graph LR
Index["index.ts"] --> Mount["socket.io.ts: mountSocket"]
Index --> Redis["redisCache.ts: connectRedis"]
Task["routes/task.ts"] --> GetIo["socket.io.ts: getIo"]
Task --> GetCache["redisCache.ts: getCache"]
Mount --> Redis
```

图表来源
- [apps/server-express/src/index.ts](file://apps/server-express/src/index.ts#L1-L80)
- [apps/server-express/src/plugin/socket.io.ts](file://apps/server-express/src/plugin/socket.io.ts#L1-L78)
- [apps/server-express/src/plugin/redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts#L1-L91)
- [apps/server-express/src/routes/task.ts](file://apps/server-express/src/routes/task.ts#L1-L28)

章节来源
- [apps/server-express/src/index.ts](file://apps/server-express/src/index.ts#L1-L80)
- [apps/server-express/src/plugin/socket.io.ts](file://apps/server-express/src/plugin/socket.io.ts#L1-L78)
- [apps/server-express/src/plugin/redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts#L1-L91)
- [apps/server-express/src/routes/task.ts](file://apps/server-express/src/routes/task.ts#L1-L28)

## 性能考虑
- Redis 写入频率控制：join/disconnect 事件频繁发生，建议在业务层合并写入或引入批量更新策略，减少 Redis 写放大
- TTL 与内存占用：默认 1 小时过期，需根据业务在线时长与并发量评估内存占用，必要时动态调整
- 广播规模：按用户维度广播时，先从 Redis 读取 socket_ids 列表，再逐个推送，注意网络带宽与 CPU 开销
- 连接池与超时：合理设置 Redis 客户端超时与重试策略，避免阻塞请求线程

## 故障排查指南
- 连接泄漏
  - 现象：用户在线列表持续增长，Redis 中用户项不被清理
  - 排查：确认 disconnect 事件是否触发，检查字典映射是否正确移除；确保客户端断开时能触发 disconnect
  - 预防：在业务层增加定时清理任务，定期扫描并清理僵尸连接
- 状态不同步
  - 现象：用户 ID 与 Socket ID 映射不一致
  - 排查：检查 join 与 disconnect 的写入顺序，确保原子性；必要时引入事务或锁机制
- Redis 不可用
  - 现象：写入失败、读取为空
  - 排查：检查 Redis 连接状态 isReady；查看日志中的错误事件
  - 预防：在 setCache/getCache 中进行降级处理，保证主流程不受影响
- 错误日志
  - 使用统一的日志模块记录连接、断开与错误事件，便于定位问题

章节来源
- [apps/server-express/src/plugin/socket.io.ts](file://apps/server-express/src/plugin/socket.io.ts#L1-L78)
- [apps/server-express/src/plugin/redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts#L1-L91)
- [apps/server-express/src/plugin/logger.ts](file://apps/server-express/src/plugin/logger.ts#L1-L45)

## 结论
该 Socket.IO 插件通过 mountSocket 将 HTTP 服务器与 Socket.IO 服务绑定，借助 Redis 实现用户与 Socket ID 的双向映射，支持跨节点会话共享。getIo 单例模式确保实例唯一性，业务路由通过 getIo 与 Redis 协作实现广播与定向推送。为提升稳定性与性能，建议优化写入频率、加强状态一致性校验，并完善错误日志与降级策略。

## 附录

### 客户端连接示例（步骤说明）
- 步骤 1：在客户端页面加载完成后，使用 Socket.IO 客户端库连接到后端服务
- 步骤 2：登录成功后，向服务端发送 join 事件，携带用户标识（如用户 ID、用户名等）
- 步骤 3：服务端收到 join 事件后，将用户与当前 Socket ID 建立映射并写入 Redis
- 步骤 4：当需要向该用户推送消息时，服务端读取 Redis 中的 socket_ids 列表并进行广播或定向推送
- 步骤 5：客户端断开连接时，服务端自动清理映射并记录日志

章节来源
- [apps/server-express/src/plugin/socket.io.ts](file://apps/server-express/src/plugin/socket.io.ts#L1-L78)

### 消息广播模式设计扩展建议
- 按用户广播：读取用户对应的 socket_ids 列表，逐个推送
- 按房间广播：在 join 时将 socket 加入房间，使用房间名进行广播
- 分布式广播：在多节点部署时，通过 Redis 发布/订阅或队列实现跨节点消息分发
- 优先级与去重：对高频消息进行去重与限流，避免风暴效应

### 关键配置与常量
- REDIS_LIST_KEY：用户 ID -> { user, socket_ids[] }
- REDIS_DICT_KEY：Socket ID -> 用户 ID
- 默认缓存过期时间：1 小时

章节来源
- [apps/server-express/src/plugin/socket.io.ts](file://apps/server-express/src/plugin/socket.io.ts#L1-L78)
- [apps/server-express/src/plugin/redisCache.ts](file://apps/server-express/src/plugin/redisCache.ts#L1-L91)