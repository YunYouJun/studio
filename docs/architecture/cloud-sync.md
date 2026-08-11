# Cloud sync

## Runtime boundary

Studio 采用 BFF 持有 CloudBase 权限的同步方式：

```text
browser -> Nuxt server API -> authenticated Studio user -> CloudBase NoSQL
```

- 浏览器只持有 Studio 的 HttpOnly 会话，不直接访问业务集合。
- 每个 API 先读取服务端会话；写请求还必须通过精确 Origin 校验。
- BFF 从会话注入 `ownerUid`，客户端不能提交或覆盖它。
- 所有查询和更新同时匹配 `ownerUid` 与业务 ID。
- `CLOUDBASE_APIKEY` 只存在于 EdgeOne 服务端运行环境。
- 本地可以使用 Nitro 内存存储；生产构建会拒绝 `memory` driver。

## Production resources

CloudBase environment: `yunlefun-8g7ybcxc7345c490`

| Collection | Purpose | Permission |
| --- | --- | --- |
| `studio_campaigns` | 内容项目、阶段、素材引用与平台发布状态 | `ADMINONLY` |
| `studio_receipts` | 创建、推进、skill、发布与反馈审计回执 | `ADMINONLY` |
| `studio_series` | 长期内容专栏、默认平台与栏目定位 | `ADMINONLY` |

Indexes:

| Collection | Index | Fields |
| --- | --- | --- |
| `studio_campaigns` | `owner_campaign_unique` | `ownerUid ASC, id ASC` (unique) |
| `studio_campaigns` | `owner_updated_at` | `ownerUid ASC, updatedAt DESC` |
| `studio_receipts` | `owner_receipt_unique` | `ownerUid ASC, id ASC` (unique) |
| `studio_receipts` | `owner_campaign_created_at` | `ownerUid ASC, campaignId ASC, createdAt DESC` |
| `studio_receipts` | `owner_series_created_at` | `ownerUid ASC, seriesId ASC, createdAt DESC` |
| `studio_series` | `owner_series_unique` | `ownerUid ASC, id ASC` (unique) |
| `studio_series` | `owner_updated_at` | `ownerUid ASC, updatedAt DESC` |

The collection rules intentionally remain `ADMINONLY`. They are not a row-level filter; user isolation lives in the authenticated BFF query and is covered by repository tests.

## Environment variables

```dotenv
NUXT_STUDIO_CLOUDBASE_ENV_ID=yunlefun-8g7ybcxc7345c490
NUXT_STUDIO_STORAGE_DRIVER=cloudbase
CLOUDBASE_APIKEY=<server-only API key>
```

Do not prefix the API key with `NUXT_PUBLIC_` and do not add Drive/COS credentials. Studio stores only stable Drive asset references; media access remains authorized by Drive.

## Concurrency and receipts

Campaign and series documents contain a monotonic `revision`. Campaign updates match `ownerUid + id + expectedRevision`, then increment the revision. A stale browser receives HTTP 409 and must refresh instead of overwriting a newer edit.

Every accepted mutation creates a separate receipt. Receipts are append-only from the UI's perspective and provide the audit stream used to improve the platform after each real campaign.
