# 基础UI组件

<cite>
**本文引用的文件**
- [button.tsx](file://apps/server-express-better-auth/web/src/components/ui/button.tsx)
- [input.tsx](file://apps/server-express-better-auth/web/src/components/ui/input.tsx)
- [label.tsx](file://apps/server-express-better-auth/web/src/components/ui/label.tsx)
- [card.tsx](file://apps/server-express-better-auth/web/src/components/ui/card.tsx)
- [badge.tsx](file://apps/server-express-better-auth/web/src/components/ui/badge.tsx)
- [LoginPage.tsx](file://apps/server-express-better-auth/web/src/pages/LoginPage.tsx)
- [RegisterPage.tsx](file://apps/server-express-better-auth/web/src/pages/RegisterPage.tsx)
- [utils.ts](file://apps/server-express-better-auth/web/src/lib/utils.ts)
- [tailwind.config.js](file://apps/server-express-better-auth/web/tailwind.config.js)
- [index.css](file://apps/server-express-better-auth/web/src/index.css)
- [toast.tsx](file://apps/server-express-better-auth/web/src/components/ui/toast.tsx)
- [toaster.tsx](file://apps/server-express-better-auth/web/src/components/ui/toaster.tsx)
- [use-toast.ts](file://apps/server-express-better-auth/web/src/components/ui/use-toast.ts)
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
本文件围绕基于 Shadcn UI 和 Radix UI 的基础 UI 组件体系进行深入解析，重点覆盖以下方面：
- button.tsx 如何通过 class-variance-authority（cva）实现多状态样式变体（如 default、destructive、outline），并结合 Tailwind CSS 的响应式类名支持移动端适配。
- input.tsx 与 label.tsx 的无障碍关联机制，确保屏幕阅读器正确识别表单控件。
- card.tsx 的组件分解设计，包括 CardHeader、CardContent、CardFooter 等子组件的布局职责划分。
- badge.tsx 的语义化变体（如 secondary、destructive）在用户界面中的视觉传达作用。
- 各组件的 TypeScript 接口定义说明，展示如何通过扩展 HTMLAttributes 实现灵活的 props 继承。
- 结合 LoginPage 和 RegisterPage 中的实际用例，演示组件组合方式与样式覆盖技巧。

## 项目结构
该仓库采用多包工作区结构，UI 组件位于 Web 应用的组件库目录下，页面组件位于 pages 目录。Tailwind CSS 通过主题变量与插件实现暗色模式、圆角、动画等通用样式；cn 工具函数负责合并与去重类名，确保样式优先级与可维护性。

```mermaid
graph TB
subgraph "Web 应用"
subgraph "组件库"
BTN["button.tsx"]
INP["input.tsx"]
LAB["label.tsx"]
CARD["card.tsx"]
BADGE["badge.tsx"]
TOAST["toast.tsx"]
TOASTER["toaster.tsx"]
USE_TOAST["use-toast.ts"]
end
subgraph "页面"
LOGIN["LoginPage.tsx"]
REGISTER["RegisterPage.tsx"]
end
UTILS["utils.ts"]
TCFG["tailwind.config.js"]
CSS["index.css"]
end
LOGIN --> BTN
LOGIN --> INP
LOGIN --> LAB
LOGIN --> CARD
LOGIN --> TOASTER
REGISTER --> BTN
REGISTER --> INP
REGISTER --> LAB
REGISTER --> CARD
REGISTER --> TOASTER
BTN --> UTILS
INP --> UTILS
LAB --> UTILS
CARD --> UTILS
BADGE --> UTILS
TOAST --> UTILS
TOASTER --> USE_TOAST
TCFG --> CSS
```

图表来源
- [button.tsx](file://apps/server-express-better-auth/web/src/components/ui/button.tsx#L1-L55)
- [input.tsx](file://apps/server-express-better-auth/web/src/components/ui/input.tsx#L1-L25)
- [label.tsx](file://apps/server-express-better-auth/web/src/components/ui/label.tsx#L1-L24)
- [card.tsx](file://apps/server-express-better-auth/web/src/components/ui/card.tsx#L1-L71)
- [badge.tsx](file://apps/server-express-better-auth/web/src/components/ui/badge.tsx#L1-L36)
- [LoginPage.tsx](file://apps/server-express-better-auth/web/src/pages/LoginPage.tsx#L1-L125)
- [RegisterPage.tsx](file://apps/server-express-better-auth/web/src/pages/RegisterPage.tsx#L1-L154)
- [utils.ts](file://apps/server-express-better-auth/web/src/lib/utils.ts#L1-L6)
- [tailwind.config.js](file://apps/server-express-better-auth/web/tailwind.config.js#L1-L77)
- [index.css](file://apps/server-express-better-auth/web/src/index.css#L1-L76)
- [toast.tsx](file://apps/server-express-better-auth/web/src/components/ui/toast.tsx#L1-L127)
- [toaster.tsx](file://apps/server-express-better-auth/web/src/components/ui/toaster.tsx#L1-L34)
- [use-toast.ts](file://apps/server-express-better-auth/web/src/components/ui/use-toast.ts#L1-L189)

章节来源
- [tailwind.config.js](file://apps/server-express-better-auth/web/tailwind.config.js#L1-L77)
- [index.css](file://apps/server-express-better-auth/web/src/index.css#L1-L76)
- [utils.ts](file://apps/server-express-better-auth/web/src/lib/utils.ts#L1-L6)

## 核心组件
本节概述四个关键组件的设计要点与实现模式：
- 按钮 Button：通过 cva 定义变体与尺寸，结合 cn 合并类名，支持 asChild 渲染为非按钮元素，便于语义化与无障碍。
- 输入 Input：继承原生 input 属性，统一边框、内边距、焦点态与禁用态样式，便于表单一致性。
- 标签 Label：基于 Radix UI 的 Label Primitive，配合 peer 选择器与禁用态类名，实现与表单控件的无障碍关联。
- 卡片 Card：拆分为 Card、CardHeader、CardTitle、CardDescription、CardContent、CardFooter，明确布局职责，便于组合与扩展。
- 徽章 Badge：通过 cva 提供语义化变体（default、secondary、destructive、outline），用于状态提示与信息分组。

章节来源
- [button.tsx](file://apps/server-express-better-auth/web/src/components/ui/button.tsx#L1-L55)
- [input.tsx](file://apps/server-express-better-auth/web/src/components/ui/input.tsx#L1-L25)
- [label.tsx](file://apps/server-express-better-auth/web/src/components/ui/label.tsx#L1-L24)
- [card.tsx](file://apps/server-express-better-auth/web/src/components/ui/card.tsx#L1-L71)
- [badge.tsx](file://apps/server-express-better-auth/web/src/components/ui/badge.tsx#L1-L36)

## 架构总览
组件体系遵循“原子化 + 变体 + 组合”的设计原则：
- 原子化：通过 Tailwind 类名实现基础样式，cn 工具保证类名合并与去重。
- 变体：cva 定义变体与默认值，组件内部根据传入参数动态生成样式。
- 组合：页面通过多个 UI 组件组合成完整的表单与卡片布局，同时利用 Radix UI 的无障碍能力与动画插件增强交互体验。

```mermaid
graph TB
subgraph "样式系统"
THEME["Tailwind 主题<br/>colors、borderRadius、keyframes"]
UTILS["cn 合并工具"]
end
subgraph "组件层"
BTN["Button"]
INP["Input"]
LAB["Label"]
CARD["Card 系列"]
BADGE["Badge"]
TOAST["Toast 系列"]
end
THEME --> BTN
THEME --> INP
THEME --> LAB
THEME --> CARD
THEME --> BADGE
THEME --> TOAST
UTILS --> BTN
UTILS --> INP
UTILS --> LAB
UTILS --> CARD
UTILS --> BADGE
UTILS --> TOAST
```

图表来源
- [tailwind.config.js](file://apps/server-express-better-auth/web/tailwind.config.js#L1-L77)
- [utils.ts](file://apps/server-express-better-auth/web/src/lib/utils.ts#L1-L6)
- [button.tsx](file://apps/server-express-better-auth/web/src/components/ui/button.tsx#L1-L55)
- [input.tsx](file://apps/server-express-better-auth/web/src/components/ui/input.tsx#L1-L25)
- [label.tsx](file://apps/server-express-better-auth/web/src/components/ui/label.tsx#L1-L24)
- [card.tsx](file://apps/server-express-better-auth/web/src/components/ui/card.tsx#L1-L71)
- [badge.tsx](file://apps/server-express-better-auth/web/src/components/ui/badge.tsx#L1-L36)
- [toast.tsx](file://apps/server-express-better-auth/web/src/components/ui/toast.tsx#L1-L127)

## 详细组件分析

### Button 组件：多状态样式变体与响应式适配
- 设计要点
  - 使用 cva 定义 variant（default、destructive、outline、secondary、ghost、link）与 size（default、sm、lg、icon）两类变体，并设置默认值。
  - 通过 cn 合并基础类名与变体计算结果，确保 className 覆盖顺序合理。
  - 支持 asChild，当 asChild 为真时渲染为 span，便于在链接或自定义容器中复用按钮的样式与交互行为。
  - 继承 ButtonHTMLAttributes，保留原生按钮属性（如 type、disabled、aria-* 等），提升可访问性与兼容性。
- 响应式适配
  - 组件基础类名包含对 ring、focus-visible、disabled 等状态的处理，结合 Tailwind 配置与页面层面的 sm:、md: 等断点类名，可在页面中灵活控制不同屏幕下的尺寸与间距。
- TypeScript 接口
  - ButtonProps 扩展了 ButtonHTMLAttributes 与 VariantProps<typeof buttonVariants>，允许直接传入 variant、size 等变体参数以及原生按钮属性。

```mermaid
classDiagram
class ButtonProps {
+variant
+size
+asChild
+className
+...ButtonHTMLAttributes
}
class Button {
+displayName
+forwardRef
}
Button --> ButtonProps : "接收"
```

图表来源
- [button.tsx](file://apps/server-express-better-auth/web/src/components/ui/button.tsx#L1-L55)

章节来源
- [button.tsx](file://apps/server-express-better-auth/web/src/components/ui/button.tsx#L1-L55)
- [tailwind.config.js](file://apps/server-express-better-auth/web/tailwind.config.js#L1-L77)
- [utils.ts](file://apps/server-express-better-auth/web/src/lib/utils.ts#L1-L6)

### Input 组件：统一表单输入样式
- 设计要点
  - 继承 InputHTMLAttributes，保留 type、placeholder、required、disabled 等原生属性。
  - 统一的边框、背景、内边距、占位符颜色、聚焦环与禁用态样式，确保表单控件的一致性。
  - 通过 cn 合并传入的 className，支持在页面中覆盖样式。
- 无障碍关联
  - 在页面中与 Label 通过 htmlFor/id 关联，形成语义化表单结构，利于屏幕阅读器识别。

```mermaid
classDiagram
class InputProps {
+type
+className
+...InputHTMLAttributes
}
class Input {
+displayName
+forwardRef
}
Input --> InputProps : "接收"
```

图表来源
- [input.tsx](file://apps/server-express-better-auth/web/src/components/ui/input.tsx#L1-L25)

章节来源
- [input.tsx](file://apps/server-express-better-auth/web/src/components/ui/input.tsx#L1-L25)
- [LoginPage.tsx](file://apps/server-express-better-auth/web/src/pages/LoginPage.tsx#L1-L125)
- [RegisterPage.tsx](file://apps/server-express-better-auth/web/src/pages/RegisterPage.tsx#L1-L154)

### Label 组件：与表单控件的无障碍关联
- 设计要点
  - 基于 Radix UI 的 Label Primitive，使用 peer 选择器与禁用态类名，实现与表单控件的无障碍关联。
  - 通过 cva 定义基础样式，支持 variant 扩展（若需要）。
- 无障碍机制
  - 页面中通过 Label 的 htmlFor 与 Input 的 id 对应，使点击标签能聚焦到对应输入框，提升可访问性与可用性。

```mermaid
sequenceDiagram
participant U as "用户"
participant L as "Label"
participant I as "Input"
U->>L : 点击标签
L-->>I : 触发聚焦
U->>I : 输入内容
```

图表来源
- [label.tsx](file://apps/server-express-better-auth/web/src/components/ui/label.tsx#L1-L24)
- [LoginPage.tsx](file://apps/server-express-better-auth/web/src/pages/LoginPage.tsx#L1-L125)
- [RegisterPage.tsx](file://apps/server-express-better-auth/web/src/pages/RegisterPage.tsx#L1-L154)

章节来源
- [label.tsx](file://apps/server-express-better-auth/web/src/components/ui/label.tsx#L1-L24)
- [LoginPage.tsx](file://apps/server-express-better-auth/web/src/pages/LoginPage.tsx#L1-L125)
- [RegisterPage.tsx](file://apps/server-express-better-auth/web/src/pages/RegisterPage.tsx#L1-L154)

### Card 组件：卡片布局的职责划分
- 设计要点
  - Card：容器基础样式，承载阴影与边框。
  - CardHeader：标题区域上方留白与垂直间距，适合放置标题与描述。
  - CardTitle：标题文本样式，字号与字重明确。
  - CardDescription：辅助描述文本，颜色与字号更柔和。
  - CardContent：主体内容区域，顶部内边距为 0，避免重复留白。
  - CardFooter：底部操作区，常用于放置按钮或导航。
- 组合方式
  - 页面通过组合这些子组件，形成标准卡片布局，便于在登录与注册页中快速搭建一致的视觉结构。

```mermaid
classDiagram
class Card {
+displayName
+forwardRef
}
class CardHeader {
+displayName
+forwardRef
}
class CardTitle {
+displayName
+forwardRef
}
class CardDescription {
+displayName
+forwardRef
}
class CardContent {
+displayName
+forwardRef
}
class CardFooter {
+displayName
+forwardRef
}
Card <.. CardHeader
Card <.. CardTitle
Card <.. CardDescription
Card <.. CardContent
Card <.. CardFooter
```

图表来源
- [card.tsx](file://apps/server-express-better-auth/web/src/components/ui/card.tsx#L1-L71)

章节来源
- [card.tsx](file://apps/server-express-better-auth/web/src/components/ui/card.tsx#L1-L71)
- [LoginPage.tsx](file://apps/server-express-better-auth/web/src/pages/LoginPage.tsx#L1-L125)
- [RegisterPage.tsx](file://apps/server-express-better-auth/web/src/pages/RegisterPage.tsx#L1-L154)

### Badge 组件：语义化变体的视觉传达
- 设计要点
  - 通过 cva 定义 variant（default、secondary、destructive、outline），每种变体对应不同的边框、背景与前景色，用于传达状态或重要性。
  - 默认变体为 default，便于在无显式指定时保持一致的视觉风格。
- 视觉传达
  - 不同变体在界面中承担不同语义角色：secondary 强调次要信息，destructive 表示危险或错误，outline 用于弱化强调但保持可读性。

```mermaid
flowchart TD
Start(["Badge 渲染"]) --> Choose["选择变体"]
Choose --> Default["default<br/>边框透明<br/>主色背景"]
Choose --> Secondary["secondary<br/>边框透明<br/>次色背景"]
Choose --> Destructive["destructive<br/>边框透明<br/>破坏色背景"]
Choose --> Outline["outline<br/>前景色为主"]
Default --> End(["输出徽章"])
Secondary --> End
Destructive --> End
Outline --> End
```

图表来源
- [badge.tsx](file://apps/server-express-better-auth/web/src/components/ui/badge.tsx#L1-L36)

章节来源
- [badge.tsx](file://apps/server-express-better-auth/web/src/components/ui/badge.tsx#L1-L36)

### Toast 系统：通知与反馈
- 设计要点
  - ToastProvider、ToastViewport、Toast、ToastTitle、ToastDescription、ToastClose、ToastAction 组成通知系统，基于 Radix UI 的 Toast Primitive。
  - toastVariants 通过 cva 定义 default 与 destructive 两种变体，用于区分普通提示与错误提示。
  - use-toast 提供 toast 方法与状态管理，Toaster 负责渲染与挂载。
- 使用场景
  - 登录与注册页通过 useToast 发送成功/失败提示，destructive 变体用于错误状态，提升用户感知与可读性。

```mermaid
sequenceDiagram
participant P as "页面(Login/Register)"
participant UT as "use-toast"
participant T as "Toaster"
participant TP as "ToastProvider"
participant TS as "Toast"
P->>UT : 调用 toast({ title, description, variant })
UT-->>T : 更新状态并触发渲染
T->>TP : 包裹 Toast 列表
TP->>TS : 渲染 Toast
TS-->>P : 显示通知并自动移除
```

图表来源
- [LoginPage.tsx](file://apps/server-express-better-auth/web/src/pages/LoginPage.tsx#L1-L125)
- [RegisterPage.tsx](file://apps/server-express-better-auth/web/src/pages/RegisterPage.tsx#L1-L154)
- [use-toast.ts](file://apps/server-express-better-auth/web/src/components/ui/use-toast.ts#L1-L189)
- [toaster.tsx](file://apps/server-express-better-auth/web/src/components/ui/toaster.tsx#L1-L34)
- [toast.tsx](file://apps/server-express-better-auth/web/src/components/ui/toast.tsx#L1-L127)

章节来源
- [use-toast.ts](file://apps/server-express-better-auth/web/src/components/ui/use-toast.ts#L1-L189)
- [toaster.tsx](file://apps/server-express-better-auth/web/src/components/ui/toaster.tsx#L1-L34)
- [toast.tsx](file://apps/server-express-better-auth/web/src/components/ui/toast.tsx#L1-L127)
- [LoginPage.tsx](file://apps/server-express-better-auth/web/src/pages/LoginPage.tsx#L1-L125)
- [RegisterPage.tsx](file://apps/server-express-better-auth/web/src/pages/RegisterPage.tsx#L1-L154)

## 依赖关系分析
- 组件间依赖
  - 所有 UI 组件均依赖 utils.ts 的 cn 工具进行类名合并与去重，确保样式优先级稳定。
  - Button、Badge、Toast 等组件依赖 cva 定义变体；Label 依赖 Radix UI 的 Label Primitive。
  - 页面组件（LoginPage、RegisterPage）组合多个 UI 组件，形成完整的表单与卡片布局。
- 外部依赖
  - Tailwind CSS 通过主题变量与插件提供全局样式与动画；Radix UI 提供无障碍与动画能力。

```mermaid
graph LR
UTILS["utils.ts"] --> BTN["button.tsx"]
UTILS --> INP["input.tsx"]
UTILS --> LAB["label.tsx"]
UTILS --> CARD["card.tsx"]
UTILS --> BADGE["badge.tsx"]
UTILS --> TOAST["toast.tsx"]
TCFG["tailwind.config.js"] --> CSS["index.css"]
CSS --> BTN
CSS --> INP
CSS --> LAB
CSS --> CARD
CSS --> BADGE
CSS --> TOAST
LOGIN["LoginPage.tsx"] --> BTN
LOGIN --> INP
LOGIN --> LAB
LOGIN --> CARD
LOGIN --> TOASTER["toaster.tsx"]
REGISTER["RegisterPage.tsx"] --> BTN
REGISTER --> INP
REGISTER --> LAB
REGISTER --> CARD
REGISTER --> TOASTER
```

图表来源
- [utils.ts](file://apps/server-express-better-auth/web/src/lib/utils.ts#L1-L6)
- [tailwind.config.js](file://apps/server-express-better-auth/web/tailwind.config.js#L1-L77)
- [index.css](file://apps/server-express-better-auth/web/src/index.css#L1-L76)
- [button.tsx](file://apps/server-express-better-auth/web/src/components/ui/button.tsx#L1-L55)
- [input.tsx](file://apps/server-express-better-auth/web/src/components/ui/input.tsx#L1-L25)
- [label.tsx](file://apps/server-express-better-auth/web/src/components/ui/label.tsx#L1-L24)
- [card.tsx](file://apps/server-express-better-auth/web/src/components/ui/card.tsx#L1-L71)
- [badge.tsx](file://apps/server-express-better-auth/web/src/components/ui/badge.tsx#L1-L36)
- [toast.tsx](file://apps/server-express-better-auth/web/src/components/ui/toast.tsx#L1-L127)
- [toaster.tsx](file://apps/server-express-better-auth/web/src/components/ui/toaster.tsx#L1-L34)
- [LoginPage.tsx](file://apps/server-express-better-auth/web/src/pages/LoginPage.tsx#L1-L125)
- [RegisterPage.tsx](file://apps/server-express-better-auth/web/src/pages/RegisterPage.tsx#L1-L154)

章节来源
- [utils.ts](file://apps/server-express-better-auth/web/src/lib/utils.ts#L1-L6)
- [tailwind.config.js](file://apps/server-express-better-auth/web/tailwind.config.js#L1-L77)
- [index.css](file://apps/server-express-better-auth/web/src/index.css#L1-L76)
- [LoginPage.tsx](file://apps/server-express-better-auth/web/src/pages/LoginPage.tsx#L1-L125)
- [RegisterPage.tsx](file://apps/server-express-better-auth/web/src/pages/RegisterPage.tsx#L1-L154)

## 性能考量
- 类名合并与去重
  - 使用 cn 合并类名，避免重复与冲突，减少样式覆盖成本。
- 变体计算
  - cva 在运行时根据传入参数计算样式，建议在高频渲染场景中尽量减少不必要的 props 变化，降低重渲染开销。
- 动画与插件
  - Tailwind animate 插件与 Radix UI 动画配合，注意在移动端开启硬件加速动画时的性能影响，必要时可按需关闭或简化动画。
- 组件组合
  - 页面中通过组合多个 UI 组件，建议在父级容器上统一应用响应式类名，减少重复计算。

## 故障排查指南
- 表单控件未被屏幕阅读器识别
  - 检查是否为 Input 设置了 id，且 Label 的 htmlFor 与之匹配。
  - 确认禁用态与聚焦态样式未被覆盖导致可访问性问题。
- 按钮样式未生效或覆盖异常
  - 检查 className 传入顺序与优先级，确保 cn 正确合并。
  - 确认 variant 与 size 参数是否正确传递，避免默认值覆盖预期样式。
- 卡片布局错位
  - 检查 CardHeader、CardContent、CardFooter 的组合顺序与内边距设置，避免重复留白。
- Toast 无法显示或自动消失过快
  - 检查 use-toast 的状态更新逻辑与 Toaster 的挂载位置。
  - 确认 variant 是否为 destructive 以正确显示错误提示。

章节来源
- [label.tsx](file://apps/server-express-better-auth/web/src/components/ui/label.tsx#L1-L24)
- [input.tsx](file://apps/server-express-better-auth/web/src/components/ui/input.tsx#L1-L25)
- [button.tsx](file://apps/server-express-better-auth/web/src/components/ui/button.tsx#L1-L55)
- [card.tsx](file://apps/server-express-better-auth/web/src/components/ui/card.tsx#L1-L71)
- [use-toast.ts](file://apps/server-express-better-auth/web/src/components/ui/use-toast.ts#L1-L189)
- [toaster.tsx](file://apps/server-express-better-auth/web/src/components/ui/toaster.tsx#L1-L34)

## 结论
本组件体系通过 cva 变体、Radix UI 无障碍能力与 Tailwind CSS 主题系统，实现了高内聚、低耦合、可扩展的基础 UI 组件库。Button、Input、Label、Card、Badge 等组件在 LoginPage 与 RegisterPage 中得到良好组合，既满足功能需求，又兼顾可访问性与视觉一致性。通过 cn 工具与响应式类名，组件在桌面与移动端均能保持良好的用户体验。

## 附录
- TypeScript 接口继承模式
  - ButtonProps、InputProps、BadgeProps 等均通过扩展对应 HTML 元素的 HTMLAttributes 实现灵活的 props 继承，便于在页面中直接传入原生属性与样式覆盖。
- 样式覆盖技巧
  - 在页面中通过 className 覆盖组件样式时，建议使用 Tailwind 的响应式前缀（如 sm:、md:）与语义化断点，确保在不同设备上的表现一致。
- 实际用例参考
  - LoginPage 与 RegisterPage 展示了组件组合与样式覆盖的典型实践，可作为后续页面开发的模板。

章节来源
- [button.tsx](file://apps/server-express-better-auth/web/src/components/ui/button.tsx#L1-L55)
- [input.tsx](file://apps/server-express-better-auth/web/src/components/ui/input.tsx#L1-L25)
- [badge.tsx](file://apps/server-express-better-auth/web/src/components/ui/badge.tsx#L1-L36)
- [LoginPage.tsx](file://apps/server-express-better-auth/web/src/pages/LoginPage.tsx#L1-L125)
- [RegisterPage.tsx](file://apps/server-express-better-auth/web/src/pages/RegisterPage.tsx#L1-L154)