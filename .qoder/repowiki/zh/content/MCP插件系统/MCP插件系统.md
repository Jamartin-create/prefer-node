# MCP插件系统

<cite>
**本文引用的文件**
- [packages/mcp-server-weather/src/index.ts](file://packages/mcp-server-weather/src/index.ts)
- [packages/mcp-server-weather/src/types.ts](file://packages/mcp-server-weather/src/types.ts)
- [packages/mcp-server-weather/src/utils.ts](file://packages/mcp-server-weather/src/utils.ts)
- [packages/mcp-server-weather/package.json](file://packages/mcp-server-weather/package.json)
- [packages/mcp-server-weather/README.md](file://packages/mcp-server-weather/README.md)
- [package.json](file://package.json)
- [pnpm-workspace.yaml](file://pnpm-workspace.yaml)
- [turbo.json](file://turbo.json)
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
本文件围绕 Model Context Protocol（MCP）插件系统进行深入说明，重点聚焦于 mcp-server-weather 天气服务插件。该插件通过 MCP 协议标准对外暴露可调用工具接口，使 AI 能够以标准化方式请求天气信息。文档将解释：
- 插件如何遵循 MCP 协议，注册工具并声明输入参数校验；
- index.ts 中工具注册逻辑与调用流程；
- types.ts 定义的数据模型；
- utils.ts 封装的外部 API 调用方法；
- 输入参数解析、错误处理与响应格式化过程；
- 在 monorepo 中的集成方式与与其他服务的交互模式；
- 作为独立可复用包的设计目标与最佳实践。

## 项目结构
该仓库采用 pnpm workspace + Turbo 的 monorepo 结构，mcp-server-weather 位于 packages 子目录下，作为独立可复用包发布与构建；根级 package.json 提供统一开发与构建脚本，turbo.json 配置任务依赖关系。

```mermaid
graph TB
subgraph "根工作区"
RootPkg["根 package.json<br/>统一脚本与依赖管理"]
Turbo["turbo.json<br/>任务依赖配置"]
Workspace["pnpm-workspace.yaml<br/>工作区声明"]
end
subgraph "包"
WeatherPkg["mcp-server-weather<br/>独立可复用包"]
WeatherSrcIndex["src/index.ts<br/>工具注册与启动"]
WeatherTypes["src/types.ts<br/>数据模型"]
WeatherUtils["src/utils.ts<br/>外部API封装"]
WeatherPkgJson["package.json<br/>构建与二进制入口"]
WeatherReadme["README.md<br/>使用说明"]
end
RootPkg --> Turbo
RootPkg --> Workspace
WeatherPkg --> WeatherSrcIndex
WeatherSrcIndex --> WeatherTypes
WeatherSrcIndex --> WeatherUtils
WeatherPkg --> WeatherPkgJson
WeatherPkg --> WeatherReadme
```

图表来源
- [package.json](file://package.json#L1-L26)
- [turbo.json](file://turbo.json#L1-L15)
- [pnpm-workspace.yaml](file://pnpm-workspace.yaml#L1-L4)
- [packages/mcp-server-weather/package.json](file://packages/mcp-server-weather/package.json#L1-L44)
- [packages/mcp-server-weather/src/index.ts](file://packages/mcp-server-weather/src/index.ts#L1-L214)
- [packages/mcp-server-weather/src/types.ts](file://packages/mcp-server-weather/src/types.ts#L1-L34)
- [packages/mcp-server-weather/src/utils.ts](file://packages/mcp-server-weather/src/utils.ts#L1-L37)
- [packages/mcp-server-weather/README.md](file://packages/mcp-server-weather/README.md#L1-L23)

章节来源
- [package.json](file://package.json#L1-L26)
- [turbo.json](file://turbo.json#L1-L15)
- [pnpm-workspace.yaml](file://pnpm-workspace.yaml#L1-L4)
- [packages/mcp-server-weather/package.json](file://packages/mcp-server-weather/package.json#L1-L44)

## 核心组件
- MCP 服务器与传输层：使用 @modelcontextprotocol/sdk 创建 McpServer，并通过 StdioServerTransport 建立进程间通信通道。
- 工具注册：通过 server.registerTool 注册三个工具：
  - get_alerts：按州两字母代码查询活跃天气预警；
  - get_forecast：按经纬度查询美国国家气象局（NWS）天气预报；
  - get_china_weather：占位工具，当前提示不支持中国地区。
- 数据模型：types.ts 定义 AlertsResponse、PointsResponse、ForecastResponse 及 ForecastPeriod 等接口，用于类型约束与 JSON 解析。
- 外部 API 封装：utils.ts 提供 makeNWSRequest 与 formatAlert，负责 HTTP 请求、错误处理与文本格式化。
- 构建与入口：package.json 使用 tsup 构建为 ESM 包，并通过 bin 字段导出可执行命令 weather。

章节来源
- [packages/mcp-server-weather/src/index.ts](file://packages/mcp-server-weather/src/index.ts#L1-L214)
- [packages/mcp-server-weather/src/types.ts](file://packages/mcp-server-weather/src/types.ts#L1-L34)
- [packages/mcp-server-weather/src/utils.ts](file://packages/mcp-server-weather/src/utils.ts#L1-L37)
- [packages/mcp-server-weather/package.json](file://packages/mcp-server-weather/package.json#L1-L44)

## 架构总览
MCP 插件通过 STDIO 与宿主客户端通信，宿主向插件发送工具调用请求，插件根据输入参数调用外部天气 API 并返回结构化内容。

```mermaid
sequenceDiagram
participant Host as "宿主客户端"
participant MCP as "MCP 服务器<br/>McPServer"
participant Transport as "STDIO 传输层"
participant Utils as "外部API封装<br/>makeNWSRequest/formatAlert"
participant NWS as "NWS 天气API"
Host->>MCP : "调用工具 : get_forecast/get_alerts"
MCP->>MCP : "解析输入参数<br/>校验与类型约束"
MCP->>Utils : "发起外部请求"
Utils->>NWS : "HTTP 请求"
NWS-->>Utils : "JSON 响应"
Utils-->>MCP : "结构化数据或错误"
MCP-->>Host : "返回文本内容"
```

图表来源
- [packages/mcp-server-weather/src/index.ts](file://packages/mcp-server-weather/src/index.ts#L1-L214)
- [packages/mcp-server-weather/src/utils.ts](file://packages/mcp-server-weather/src/utils.ts#L1-L37)

## 详细组件分析

### 工具注册与调用流程（index.ts）
- 服务器初始化：创建 McpServer 实例并设置名称与版本。
- 工具注册：
  - get_alerts：声明输入字段 state（长度为 2 的字符串），转换为大写后拼接 NWS 查询参数，调用 makeNWSRequest 获取 AlertsResponse，若无数据则返回失败提示；否则遍历 features，使用 formatAlert 格式化并返回文本内容。
  - get_forecast：先调用 NWS /points 接口获取网格点数据，提取 forecast URL；再请求该 URL 获取 ForecastResponse，遍历 periods 格式化输出；若任一步骤失败，返回对应错误文本。
  - get_china_weather：当前直接返回不支持提示。
- 启动流程：创建 StdioServerTransport 并连接，随后输出运行状态日志。

```mermaid
flowchart TD
Start(["进入工具函数"]) --> Parse["解析输入参数<br/>state/latitude/longitude"]
Parse --> Tool{"工具类型？"}
Tool --> |get_alerts| Alerts["构造URL并请求NWS Alerts"]
Alerts --> AlertsOK{"请求成功？"}
AlertsOK --> |否| ReturnFail1["返回失败提示"]
AlertsOK --> |是| HasFeatures{"存在features？"}
HasFeatures --> |否| ReturnNone1["返回无预警提示"]
HasFeatures --> |是| FormatAlerts["格式化预警列表"]
FormatAlerts --> ReturnOk1["返回文本内容"]
Tool --> |get_forecast| Points["请求NWS /points"]
Points --> PointsOK{"请求成功？"}
PointsOK --> |否| ReturnFail2["返回坐标不支持提示"]
PointsOK --> GetForecast["提取forecast URL并请求"]
GetForecast --> ForecastOK{"请求成功？"}
ForecastOK --> |否| ReturnFail3["返回获取预报失败提示"]
ForecastOK --> HasPeriods{"存在periods？"}
HasPeriods --> |否| ReturnNone2["返回无预报提示"]
HasPeriods --> |是| FormatForecast["格式化预报周期"]
FormatForecast --> ReturnOk2["返回文本内容"]
Tool --> |get_china_weather| ReturnNotSupport["返回不支持提示"]
```

图表来源
- [packages/mcp-server-weather/src/index.ts](file://packages/mcp-server-weather/src/index.ts#L1-L214)

章节来源
- [packages/mcp-server-weather/src/index.ts](file://packages/mcp-server-weather/src/index.ts#L1-L214)

### 数据模型（types.ts）
- AlertFeature：单个预警事件属性集合，包含 event、areaDesc、severity、status、headline 等字段。
- ForecastPeriod：单个预报周期属性，包含 name、temperature、temperatureUnit、windSpeed、windDirection、shortForecast 等。
- AlertsResponse：包含 features 数组的响应结构。
- PointsResponse：包含 properties.forecast 字段的响应结构。
- ForecastResponse：包含 properties.periods 数组的响应结构。

```mermaid
classDiagram
class AlertsResponse {
+features : AlertFeature[]
}
class AlertFeature {
+properties : AlertProperties
}
class AlertProperties {
+event? : string
+areaDesc? : string
+severity? : string
+status? : string
+headline? : string
}
class PointsResponse {
+properties : PointsProperties
}
class PointsProperties {
+forecast? : string
}
class ForecastResponse {
+properties : ForecastProperties
}
class ForecastProperties {
+periods : ForecastPeriod[]
}
class ForecastPeriod {
+name? : string
+temperature? : number
+temperatureUnit? : string
+windSpeed? : string
+windDirection? : string
+shortForecast? : string
}
AlertsResponse --> AlertFeature : "包含"
ForecastResponse --> ForecastPeriod : "包含"
PointsResponse --> PointsProperties : "包含"
AlertFeature --> AlertProperties : "包含"
ForecastResponse --> ForecastProperties : "包含"
```

图表来源
- [packages/mcp-server-weather/src/types.ts](file://packages/mcp-server-weather/src/types.ts#L1-L34)

章节来源
- [packages/mcp-server-weather/src/types.ts](file://packages/mcp-server-weather/src/types.ts#L1-L34)

### 外部 API 调用封装（utils.ts）
- NWS_API_BASE：NWS 基础地址常量。
- USER_AGENT：请求头 User-Agent 字符串。
- makeNWSRequest：封装 fetch 请求，设置 Accept 与 User-Agent，对非 OK 状态抛出错误并记录日志，最终返回 JSON 或 null。
- formatAlert：将 AlertFeature.properties 属性格式化为多行文本，便于工具返回。

```mermaid
flowchart TD
Call(["调用 makeNWSRequest(url)"]) --> SetHeaders["设置请求头<br/>Accept 与 User-Agent"]
SetHeaders --> Fetch["fetch(url)"]
Fetch --> Ok{"response.ok ?"}
Ok --> |否| ThrowErr["抛出HTTP错误并记录日志"]
ThrowErr --> ReturnNull["返回 null"]
Ok --> |是| Parse["解析JSON并返回"]
```

图表来源
- [packages/mcp-server-weather/src/utils.ts](file://packages/mcp-server-weather/src/utils.ts#L1-L37)

章节来源
- [packages/mcp-server-weather/src/utils.ts](file://packages/mcp-server-weather/src/utils.ts#L1-L37)

### 输入参数解析、错误处理与响应格式化
- 参数解析与校验：
  - 使用 mcp-zod（别名为 z）定义输入 schema，get_alerts 对 state 进行长度校验；get_forecast 对 latitude/longitude 进行范围校验。
  - 通过 server.registerTool 的第三个参数（工具实现函数）接收已解析的参数对象。
- 错误处理：
  - 外部请求失败时返回文本提示；
  - NWS 返回非 OK 状态时记录错误并返回 null；
  - 无数据或空数组时返回相应提示。
- 响应格式化：
  - get_alerts：将多个预警条目格式化为文本块；
  - get_forecast：将多个预报周期格式化为文本块；
  - 统一以 content 数组返回，元素类型为文本。

章节来源
- [packages/mcp-server-weather/src/index.ts](file://packages/mcp-server-weather/src/index.ts#L1-L214)
- [packages/mcp-server-weather/src/utils.ts](file://packages/mcp-server-weather/src/utils.ts#L1-L37)

### 在 monorepo 中的集成方式与交互模式
- 工作区与任务：
  - pnpm-workspace.yaml 声明 packages/* 与 apps/* 为工作区；
  - turbo.json 配置 build/dev 任务依赖，确保子包构建顺序；
  - 根 package.json 提供统一开发与构建脚本，可通过过滤器选择性启动应用。
- 插件打包与分发：
  - package.json 使用 tsup 构建 ESM 包，输出到 dist；
  - bin 字段导出可执行命令 weather，便于 CLI 调用；
  - README.md 提供安装与启动说明。
- 与宿主客户端交互：
  - 通过 STDIO 与宿主通信，无需额外网络端口；
  - 可在宿主侧以子进程方式启动该插件，或通过 MCP 客户端 SDK 集成。

章节来源
- [pnpm-workspace.yaml](file://pnpm-workspace.yaml#L1-L4)
- [turbo.json](file://turbo.json#L1-L15)
- [package.json](file://package.json#L1-L26)
- [packages/mcp-server-weather/package.json](file://packages/mcp-server-weather/package.json#L1-L44)
- [packages/mcp-server-weather/README.md](file://packages/mcp-server-weather/README.md#L1-L23)

## 依赖关系分析
- 运行时依赖：
  - @modelcontextprotocol/sdk：MCP 协议 SDK，提供 McpServer 与 StdioServerTransport；
  - mcp-zod：将 zod v3 类型系统适配为 MCP 使用的 z；
  - dotenv：环境变量加载（README 中提及）。
- 开发依赖：
  - tsup：ESM 打包工具；
  - typescript/ts-node-dev：TypeScript 编译与开发调试；
  - @types/node：Node 类型定义。
- 构建产物：
  - ESM 格式，入口为 dist/index.js，通过 bin 暴露命令 weather。

```mermaid
graph LR
SDK["@modelcontextprotocol/sdk"] --> Server["McPServer"]
Zod["mcp-zod"] --> Schema["输入Schema校验"]
Dotenv["dotenv"] --> Env["环境变量"]
Tsup["tsup"] --> Dist["dist/index.js"]
Types["typescript"] --> Build["编译与类型检查"]
Dev["ts-node-dev"] --> DevRun["开发调试"]
```

图表来源
- [packages/mcp-server-weather/package.json](file://packages/mcp-server-weather/package.json#L1-L44)

章节来源
- [packages/mcp-server-weather/package.json](file://packages/mcp-server-weather/package.json#L1-L44)

## 性能考虑
- 请求合并与缓存：当前实现未内置缓存策略，建议在工具层引入短期缓存（如基于经纬度与时间窗口）以减少重复请求。
- 并发控制：若宿主并发调用，需限制外部 API 的并发数，避免被限流。
- 日志与可观测性：保留错误日志与关键路径耗时统计，便于定位性能瓶颈。
- 输出格式：文本拼接在大数据量时可能产生较大字符串，建议按需分页或分段返回。

## 故障排查指南
- 启动失败：
  - 检查 STDIO 传输是否正确建立；
  - 查看控制台输出的运行状态与致命错误日志。
- 外部 API 失败：
  - 确认网络连通性与 NWS API 可用性；
  - 检查请求头与 User-Agent 是否符合要求；
  - 关注 HTTP 状态码与错误日志。
- 输入参数错误：
  - state 必须为两位字母且大写；
  - 纬度范围 -90~90，经度范围 -180~180；
  - 若工具返回“不支持”提示，请确认所选地区是否在 NWS 支持范围内。
- 构建问题：
  - 确认 tsup 配置与 Node 版本兼容；
  - 检查 ESM 导出与 bin 命令是否可用。

章节来源
- [packages/mcp-server-weather/src/index.ts](file://packages/mcp-server-weather/src/index.ts#L203-L214)
- [packages/mcp-server-weather/src/utils.ts](file://packages/mcp-server-weather/src/utils.ts#L1-L37)

## 结论
mcp-server-weather 插件以清晰的模块划分与严格的类型约束实现了 MCP 协议标准下的天气工具集。通过 STDIO 与宿主通信，插件将外部天气 API 的复杂性封装为简洁的输入输出接口，具备良好的可复用性与扩展性。建议后续增强缓存、并发控制与可观测性能力，以满足生产环境的稳定性与性能需求。

## 附录
- 使用步骤（参考 README）：
  - 安装依赖；
  - 在包根目录创建 .env 文件（WEATHER_API_KEY）；
  - 启动服务（开发模式）。
- 最佳实践：
  - 将工具注册逻辑集中于 index.ts，保持职责单一；
  - 使用 types.ts 明确数据契约，避免运行期类型错误；
  - 在 utils.ts 中统一处理网络请求与错误，便于测试与替换；
  - 通过 monorepo 的 workspace 与 turbo 任务管理，实现快速迭代与一致构建。

章节来源
- [packages/mcp-server-weather/README.md](file://packages/mcp-server-weather/README.md#L1-L23)