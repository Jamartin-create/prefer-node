# 验证模型 (Verification)

<cite>
**本文档中引用的文件**  
- [schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma)
- [mail-verify.ts](file://apps/server-express/src/service/auth/mail-verify.ts)
- [auth.ts](file://apps/server-express/src/routes/auth.ts)
- [index.ts](file://apps/server-express/src/service/auth/index.ts)
- [2025-10-14T02-49-16.048Z.sql](file://apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-49-16.048Z.sql)
- [prisma.ts](file://apps/server-express-better-auth/src/plugin/prisma.ts)
</cite>

## 目录
1. [简介](#简介)
2. [数据模型结构](#数据模型结构)
3. [核心字段详解](#核心字段详解)
4. [验证模型的独立性与复用性](#验证模型的独立性与复用性)
5. [安全流程中的应用](#安全流程中的应用)
6. [Prisma 操作示例](#prisma-操作示例)
7. [系统配置与流程集成](#系统配置与流程集成)
8. [安全与用户体验的平衡](#安全与用户体验的平衡)

## 简介
验证模型（Verification）是系统中用于支持邮箱验证、密码重置等安全流程的核心数据结构。该模型通过临时存储验证凭证，确保用户操作的安全性和时效性，同时避免对核心用户表进行频繁修改。本文档详细说明该模型的设计原理、字段用途、应用场景及其实现方式。

## 数据模型结构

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

**图表来源**  
- [schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L62-L71)
- [2025-10-14T02-49-16.048Z.sql](file://apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-49-16.048Z.sql#L7)

## 核心字段详解

### identifier 字段
`identifier` 字段用于存储验证操作的目标标识符，通常是用户的邮箱地址。它作为验证记录的逻辑键，用于关联特定用户和验证请求。

**字段用途**：在注册或登录时，系统通过 `identifier` 匹配用户并发送验证码。

**来源**  
- [mail-verify.ts](file://apps/server-express/src/service/auth/mail-verify.ts#L14-L15)
- [auth.ts](file://apps/server-express/src/routes/auth.ts#L115)

### value 字段
`value` 字段存储实际的验证值，如验证码或令牌（token）。该值在验证过程中用于比对用户输入。

**字段用途**：在用户提交验证码时，系统查询 `value` 进行匹配验证。

**来源**  
- [schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L65)

### expiresAt 字段
`expiresAt` 字段定义验证记录的有效截止时间，确保凭证具有时效性，防止长期有效带来的安全风险。

**字段用途**：系统在验证时检查当前时间是否早于 `expiresAt`，过期则拒绝验证。

**来源**  
- [schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L66)

### createdAt 和 updatedAt 字段
这两个时间戳字段记录验证请求的创建和更新时间，在监控请求频率、防止滥用（如频繁发送验证码）方面具有重要作用。

**字段用途**：通过分析 `createdAt` 可识别异常高频请求，实施限流策略。

**来源**  
- [schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L67-L68)

## 验证模型的独立性与复用性

验证模型采用独立设计，不与用户表（User）直接耦合，使其可灵活应用于多种场景，如邮箱验证、密码重置、二次认证等，而无需修改核心用户结构。

**设计优势**：
- **解耦**：用户表保持简洁，验证逻辑外置
- **可扩展**：新增验证类型无需数据库迁移
- **安全性**：敏感凭证不存储在用户主表中

**来源**  
- [schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L62-L71)

## 安全流程中的应用

### 用户注册流程
1. 用户提交邮箱和密码
2. 系统检查邮箱是否已存在
3. 生成6位随机验证码并存储至 `Verification` 表
4. 发送含验证码的邮件
5. 用户输入验证码后，系统比对 `value` 并检查 `expiresAt`

### 密码重置流程
1. 用户请求重置密码
2. 系统生成唯一token并设置过期时间
3. 存储至 `Verification` 表，`identifier` 为用户邮箱
4. 发送重置链接（含token）
5. 用户点击链接后，系统验证token有效性并允许修改密码

```mermaid
flowchart TD
A[用户请求验证] --> B{验证类型}
B --> |注册| C[生成验证码]
B --> |密码重置| D[生成Token]
C --> E[存储至Verification表]
D --> E
E --> F[发送邮件]
F --> G[用户输入凭证]
G --> H[系统验证value和expiresAt]
H --> I{验证成功?}
I --> |是| J[执行后续操作]
I --> |否| K[拒绝请求]
```

**来源**  
- [mail-verify.ts](file://apps/server-express/src/service/auth/mail-verify.ts#L14-L74)
- [auth.ts](file://apps/server-express/src/routes/auth.ts#L113-L116)

## Prisma 操作示例

### 创建验证记录
```ts
await prisma.verification.create({
  data: {
    id: generateId(),
    identifier: email,
    value: code,
    expiresAt: new Date(Date.now() + 5 * 60 * 1000), // 5分钟后过期
    createdAt: new Date(),
    updatedAt: new Date()
  }
});
```

### 查询验证记录
```ts
const verification = await prisma.verification.findFirst({
  where: {
    identifier: email,
    value: code,
    expiresAt: { gte: new Date() }
  }
});
```

### 删除过期记录（清理任务）
```ts
await prisma.verification.deleteMany({
  where: {
    expiresAt: { lt: new Date() }
  }
});
```

**来源**  
- [index.ts](file://apps/server-express/src/service/auth/index.ts)
- [prisma.ts](file://apps/server-express-better-auth/src/plugin/prisma.ts)

## 系统配置与流程集成

系统通过环境变量和插件配置控制验证行为，如邮件服务配置、验证码有效期等。当用户注册或请求密码重置时，系统调用 `sendVerifyCode` 方法生成记录并触发邮件发送。

**配置示例**：
```ts
// 邮件配置
process.env.PROJECT_NAME
// 验证码有效期：5分钟
```

**来源**  
- [mail-verify.ts](file://apps/server-express/src/service/auth/mail-verify.ts#L41-L42)
- [auth.ts](file://apps/server-express/src/routes/auth.ts#L115)

## 安全与用户体验的平衡

验证模型在安全性和用户体验之间实现了良好平衡：
- **安全性**：通过 `expiresAt` 限制凭证有效期，防止重放攻击
- **用户体验**：验证码5分钟内有效，给予用户合理操作时间
- **防滥用**：Redis缓存限制60秒内重复发送，防止恶意刷邮件
- **灵活性**：统一模型支持多场景，降低维护成本

**来源**  
- [mail-verify.ts](file://apps/server-express/src/service/auth/mail-verify.ts#L31-L33)
- [schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L66)