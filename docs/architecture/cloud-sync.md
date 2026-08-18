# Cloud sync

## Runtime boundary

Studio 采用 BFF 持有 CloudBase 权限的同步方式：

```text
browser -> Nuxt server API -> authenticated Studio user -> CloudBase NoSQL
```

- 浏览器只持有 Studio 的 HttpOnly 会话，不直接访问业务集合。
- 浏览器 API 读取服务端会话并对写请求执行精确 Origin 校验；规划 API 也可接受独立、固定用户且 allowlist 约束的 scoped bearer token。
- BFF 从会话注入 `ownerUid`，客户端不能提交或覆盖它。
- 所有查询和更新同时匹配 `ownerUid` 与业务 ID。
- `CLOUDBASE_APIKEY` 只存在于 EdgeOne 服务端运行环境。
- 本地可以使用 Nitro 内存存储；生产构建会拒绝 `memory` driver。

## Production resources

CloudBase environment: `yunlefun-8g7ybcxc7345c490`

| Collection | Purpose | Permission |
| --- | --- | --- |
| `studio_projects` | 项目身份、规范链接与一对多 Campaign 关联 | `ADMINONLY` |
| `studio_campaigns` | Campaign 元数据、阶段、目标平台与当前指针 | `ADMINONLY` |
| `studio_campaign_drafts` | 每个 Campaign 当前唯一的可变 Markdown/平台草稿 | `ADMINONLY` |
| `studio_campaign_archives` | 不可变归档索引、审批状态与执行授权依据 | `ADMINONLY` |
| `studio_campaign_archive_tombstones` | 已清理归档的最小身份、版本、状态与 manifest hash | `ADMINONLY` |
| `studio_archive_execution_leases` | 单交付物、30 分钟、一次性执行授权 | `ADMINONLY` |
| `studio_receipts` | 创建、推进、skill、发布与反馈审计回执 | `ADMINONLY` |
| `studio_series` | 长期内容专栏、默认平台与栏目定位 | `ADMINONLY` |

Indexes:

| Collection | Index | Fields |
| --- | --- | --- |
| `studio_projects` | `owner_project_unique` | `ownerUid ASC, id ASC` (unique) |
| `studio_projects` | `owner_updated_at` | `ownerUid ASC, updatedAt DESC` |
| `studio_campaigns` | `owner_campaign_unique` | `ownerUid ASC, id ASC` (unique) |
| `studio_campaigns` | `owner_updated_at` | `ownerUid ASC, updatedAt DESC` |
| `studio_campaign_drafts` | `owner_campaign_unique` | `ownerUid ASC, campaignId ASC` (unique) |
| `studio_campaign_archives` | `owner_archive_unique` | `ownerUid ASC, archiveId ASC` (unique) |
| `studio_campaign_archives` | `owner_campaign_version_unique` | `ownerUid ASC, campaignId ASC, archiveVersion ASC` (unique) |
| `studio_campaign_archives` | `owner_campaign_created_at` | `ownerUid ASC, campaignId ASC, createdAt DESC` |
| `studio_campaign_archives` | `owner_campaign_input_status` | `ownerUid ASC, campaignId ASC, inputHash ASC, status ASC` |
| `studio_campaign_archive_tombstones` | `owner_archive_unique` | `ownerUid ASC, archiveId ASC` (unique) |
| `studio_campaign_archive_tombstones` | `owner_campaign_deleted_at` | `ownerUid ASC, campaignId ASC, deletedAt DESC` |
| `studio_archive_execution_leases` | `owner_lease_unique` | `ownerUid ASC, leaseId ASC` (unique) |
| `studio_archive_execution_leases` | `owner_campaign_status_expiry` | `ownerUid ASC, campaignId ASC, status ASC, expiresAt ASC` |
| `studio_receipts` | `owner_receipt_unique` | `ownerUid ASC, id ASC` (unique) |
| `studio_receipts` | `owner_campaign_created_at` | `ownerUid ASC, campaignId ASC, createdAt DESC` |
| `studio_receipts` | `owner_invocation_unique` | `ownerUid ASC, invocationId ASC` (unique, partial: string `invocationId` only) |
| `studio_receipts` | `owner_series_created_at` | `ownerUid ASC, seriesId ASC, createdAt DESC` |
| `studio_series` | `owner_series_unique` | `ownerUid ASC, id ASC` (unique) |
| `studio_series` | `owner_updated_at` | `ownerUid ASC, updatedAt DESC` |

The collection rules intentionally remain `ADMINONLY`. They are not a row-level filter; user isolation lives in the authenticated BFF query and is covered by repository tests.

## Environment variables

```dotenv
NUXT_STUDIO_CLOUDBASE_ENV_ID=yunlefun-8g7ybcxc7345c490
NUXT_STUDIO_STORAGE_DRIVER=cloudbase
NUXT_STUDIO_AUTOMATION_TOKEN=<server-only random token, at least 32 characters>
NUXT_STUDIO_AUTOMATION_USER_ID=<allowlisted owner UID>
CLOUDBASE_APIKEY=<server-only API key>
```

Do not prefix either server credential with `NUXT_PUBLIC_` and do not add Drive/COS credentials. The automation token only authenticates `/api/planning`, candidate creation, and Campaign planning transitions; it cannot approve or publish. Studio stores only stable Drive asset references; media access remains authorized by Drive.

### Local read-only production preview

Developers with the existing server-side CloudBase credential can render production-owned data through the local Nuxt BFF without exposing that credential to the browser. Start the development server with:

```dotenv
NUXT_STUDIO_DEV_AUTH=true
NUXT_STUDIO_DEV_USER_ID=<allowlisted production owner UID>
NUXT_STUDIO_STORAGE_DRIVER=cloudbase
NUXT_STUDIO_READ_ONLY=true
```

Then open `/api/session/dev-login` on a loopback origin before visiting the desired page. The configured development user must also appear in `NUXT_STUDIO_ALLOWED_USER_IDS`. Read-only mode rejects non-read API methods except session establishment, preventing the local UI from mutating production Campaign state.

## Concurrency and receipts

Project, Campaign and series documents contain a monotonic `revision`. Campaign updates match `ownerUid + id + expectedRevision`, then increment the revision. A stale browser or Skill receives HTTP 409 and must refresh instead of overwriting a newer edit.

Ordinary draft saves replace the current draft without a receipt. Approval, execution, publication, URL, failure and indeterminate outcomes remain consequential evidence; archive and lease documents are their authoritative state.

## Campaign archive cutover

The one-time cutover is deliberately two-phase. Both phases require
`CLOUDBASE_APIKEY`, `NUXT_STUDIO_CLOUDBASE_ENV_ID` and
`STUDIO_MIGRATION_OWNER_UID` in the operator environment. The migration command
loads a root `.env.local` first and then uses `apps/web/.env` as a fallback;
both files are ignored by Git. Keep migration-only values such as the owner UID
in `.env.local` and avoid duplicating the server API key when it already exists
in `apps/web/.env`.

1. Provision `studio_campaign_drafts` and `studio_campaign_archives` with
   `ADMINONLY` rules and the indexes above.
2. Run `pnpm migrate:campaign-archives`. It writes a complete local backup of
   every affected Campaign, existing draft and receipt under the ignored `.studio/backups/`
   directory, then prints a snapshot-bound confirmation token.
3. Review the backup and summary. Apply the exact snapshot with
   `pnpm migrate:campaign-archives -- --apply --backup <path> --confirmation <token>`.

Apply mode aborts if live Campaign, draft or receipt input drifted after preview. It
writes current drafts, removes legacy embedded working-copy fields and then deletes only
`campaign_updated`, `notification` and `publication_pack_prepared` receipts. Approval,
publication, failure and URL receipts remain durable. This cutover has been applied; its
full backup is retained for 30 days.
