# 用户模型 (User)

<cite>
**本文档中引用的文件**  
- [schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma)
- [2025-10-14T02-49-16.048Z.sql](file://apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-49-16.048Z.sql)
- [2025-10-14T02-59-29.894Z.sql](file://apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-59-29.894Z.sql)
- [index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts)
- [AuthContext.tsx](file://apps/server-express-better-auth/web/src/contexts/AuthContext.tsx)
</cite>

## 目录
1. [简介](#简介)
2. [核心数据模型](#核心数据模型)
3. [表结构与字段说明](#表结构与字段说明)
4. [关联关系与级联删除机制](#关联关系与级联删除机制)
5. [主键与数据类型设计](#主键与数据类型设计)
6. [用户名注册与用户信息管理](#用户名注册与用户信息管理)
7. [Prisma 查询示例](#prisma-查询示例)
8. [数据完整性约束](#数据完整性约束)
9. [社交登录与多账户绑定](#社交登录与多账户绑定)

## 简介
用户模型（User）是模块化认证架构中的核心实体，作为用户元数据的唯一来源，承载着系统中所有用户的身份信息。该模型不仅支持传统的邮箱密码注册，还通过插件机制扩展了用户名注册功能，并实现了与会话、账户和验证记录的紧密关联。本文档将深入分析其数据结构、设计原理及在BetterAuth架构中的关键作用。

## 核心数据模型

```mermaid
erDiagram
USER {
varchar(36) id PK
text name
varchar(255) email UK
boolean emailVerified
text image
timestamp createdAt
timestamp updatedAt
varchar(255) username UK
text displayUsername
}
SESSION {
varchar(36) id PK
timestamp expiresAt
varchar(255) token UK
timestamp createdAt
timestamp updatedAt
text ipAddress
text userAgent
varchar(36) userId FK
}
ACCOUNT {
varchar(36) id PK
text accountId
text providerId
varchar(36) userId FK
text accessToken
text refreshToken
text idToken
timestamp accessTokenExpiresAt
timestamp refreshTokenExpiresAt
text scope
text password
timestamp createdAt
timestamp updatedAt
}
VERIFICATION {
varchar(36) id PK
text identifier
text value
timestamp expiresAt
timestamp createdAt
timestamp updatedAt
}
USER ||--o{ SESSION : "拥有"
USER ||--o{ ACCOUNT : "拥有"
```

**图示来源**  
- [schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L10-L72)
- [2025-10-14T02-49-16.048Z.sql](file://apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-49-16.048Z.sql#L1-L7)

## 表结构与字段说明

用户模型包含以下核心字段：

| 字段名 | 类型 | 是否可空 | 说明 |
|--------|------|----------|------|
| id | String (VARCHAR(36)) | 否 | 主键，适配UUID格式 |
| name | String (TEXT) | 否 | 用户名称，使用TEXT类型支持长文本 |
| email | String (VARCHAR(255)) | 否 | 用户邮箱，唯一索引 |
| emailVerified | Boolean | 否 | 邮箱验证状态，默认false |
| image | String? (TEXT) | 是 | 用户头像URL |
| createdAt | DateTime | 否 | 创建时间，默认当前时间 |
| updatedAt | DateTime | 否 | 更新时间，自动更新 |
| username | String? (VARCHAR(255)) | 是 | 用户名，唯一索引 |
| displayUsername | String? (TEXT) | 是 | 显示用户名，支持长文本 |

**节来源**  
- [schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L10-L26)

## 关联关系与级联删除机制

用户模型通过外键约束与Session、Account和Verification表建立关联，并采用级联删除（Cascade）策略确保数据一致性：

- **用户 → 会话**：一个用户可拥有多个会话，当用户被删除时，其所有会话自动删除
- **用户 → 账户**：一个用户可绑定多个第三方账户（如GitHub、Google），当用户被删除时，所有绑定账户自动删除

这种设计保证了用户数据的完整性，避免了孤儿记录的产生。

```mermaid
erDiagram
USER ||--o{ SESSION : "onDelete: Cascade"
USER ||--o{ ACCOUNT : "onDelete: Cascade"
```

**图示来源**  
- [schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L37-L48)

## 主键与数据类型设计

### VARCHAR(36) 主键设计
用户表采用 `VARCHAR(36)` 作为主键类型，专门适配UUID（Universally Unique Identifier）格式。UUID具有全局唯一性，避免了分布式系统中的ID冲突问题，同时无需依赖数据库自增机制，提升了系统的可扩展性。

### TEXT 类型优势
对于 `name` 和 `image` 等可能包含较长内容的字段，使用 `TEXT` 类型而非 `VARCHAR`，其优势包括：
- 支持更长的字符串（通常可达65,535字符）
- 避免因长度限制导致的数据截断
- 更适合存储用户自定义的长名称或头像URL

**节来源**  
- [schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L10-L15)
- [2025-10-14T02-49-16.048Z.sql](file://apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-49-16.048Z.sql#L1)

## 用户名注册与用户信息管理

通过BetterAuth的 `username` 插件，系统支持用户名注册功能。该插件在用户模型中添加了 `username` 和 `displayUsername` 字段，并确保用户名的唯一性。

```typescript
import { betterAuth } from 'better-auth';
import { username } from 'better-auth/plugins';

export const auth = betterAuth({
    plugins: [
        username(),
    ],
    // ... 其他配置
});
```

此设计实现了用户信息的统一管理，无论是通过邮箱还是用户名登录，最终都指向同一个用户实体，确保了身份的一致性。

**节来源**  
- [index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L23-L25)

## Prisma 查询示例

以下示例展示如何使用Prisma Client查询用户及其关联的会话和账户信息：

```typescript
const userWithRelations = await prisma.user.findUnique({
    where: { id: 'user-id-123' },
    include: {
        sessions: true,
        accounts: true
    }
});
```

该查询将返回指定用户的所有信息，包括其活跃会话和绑定的第三方账户，便于实现登录历史查看、账户绑定管理等功能。

**节来源**  
- [AuthContext.tsx](file://apps/server-express-better-auth/web/src/contexts/AuthContext.tsx#L71-L88)

## 数据完整性约束

用户模型通过以下机制确保数据完整性：

- **唯一性索引**：`email` 和 `username` 字段均设置唯一约束，防止重复注册
- **非空约束**：关键字段如 `id`、`name`、`email` 等不允许为空
- **默认值**：`emailVerified` 默认为 `false`，`createdAt` 和 `updatedAt` 自动填充

这些约束通过Prisma Schema和数据库迁移文件共同定义，确保了数据的一致性和可靠性。

**节来源**  
- [schema.prisma](file://apps/server-express-better-auth/db/prisma/schema.prisma#L23-L24)
- [2025-10-14T02-49-16.048Z.sql](file://apps/server-express-better-auth/better-auth_migrations/2025-10-14T02-49-16.048Z.sql#L1)

## 社交登录与多账户绑定

在社交登录场景下，多个第三方账户（如GitHub、Google）可以绑定到同一个用户ID。这通过 `Account` 表中的 `userId` 外键实现：

- 用户首次使用GitHub登录时，系统创建新用户并绑定GitHub账户
- 后续使用Google登录时，若邮箱匹配，可选择绑定到同一用户
- 用户可在账户设置页面管理所有绑定的第三方账户

该设计支持灵活的身份认证策略，同时保持用户数据的统一视图。

**节来源**  
- [index.ts](file://apps/server-express-better-auth/src/plugin/better-auth/index.ts#L7-L11)
- [AuthContext.tsx](file://apps/server-express-better-auth/web/src/contexts/AuthContext.tsx#L145-L166)