# Cloud sync

## Runtime boundary

Studio 采用控制面与不可变工作区快照分离的存储方式（不再维护独立的 `studio-content` Git 仓库）：

```text
browser -> Nuxt server API -> authenticated Studio user -> CloudBase controls (`studio_campaigns`)
                                                        \-> CloudBase workspace snapshots (`studio_campaign_workspaces`)
```

- 浏览器只持有 Studio 的 HttpOnly 会话，不直接访问业务集合。
- 浏览器 API 读取服务端会话并对写请求执行精确 Origin 校验；规划 API 也可接受独立、固定用户且 allowlist 约束的 scoped bearer token。
- BFF 从会话注入 `ownerUid`，客户端不能提交或覆盖它。
- 所有查询和更新同时匹配 `ownerUid` 与业务 ID。
- `CLOUDBASE_APIKEY` 只存在于 EdgeOne 服务端运行环境。
- 本地可以使用 Nitro 内存/本地存储（`memory` driver，落盘于 `.studio/control/`）；生产构建会拒绝 `memory` driver。
- `studio_campaigns.contentRef` 固定到不可变快照版本（`commitSha` + `treeSha`，新写入 `provider: 'cloudbase'`，历史归档保留原 `'git'` 引用只读兼容）。审批与发布从固定快照或已批准归档读取。

## Production resources

CloudBase environment: `yunlefun-8g7ybcxc7345c490`

| Collection | Purpose | Permission |
| --- | --- | --- |
| `studio_projects` | 项目身份、规范链接与一对多 Campaign 关联 | `ADMINONLY` |
| `studio_campaigns` | Campaign 元数据、工作区快照指针、阶段、平台控制与发布结果 | `ADMINONLY` |
| `studio_campaign_workspaces` | Campaign 不可变工作区快照（采用稿、平台文案、handoff、资产清单） | `ADMINONLY` |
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
| `studio_campaign_workspaces` | `owner_campaign_sequence` | `ownerUid ASC, campaignId ASC, sequence DESC` (unique) |
| `studio_campaign_workspaces` | `owner_commit_unique` | `ownerUid ASC, commitSha ASC` (unique) |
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
NUXT_STUDIO_CONTENT_DRIVER=cloudbase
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
NUXT_STUDIO_CONTENT_DRIVER=cloudbase
NUXT_STUDIO_READ_ONLY=true
```

Then open `/api/session/dev-login` on a loopback origin before visiting the desired page. The configured development user must also appear in `NUXT_STUDIO_ALLOWED_USER_IDS`. Read-only mode rejects non-read API methods except session establishment, preventing the local UI from mutating production Campaign state.

## Concurrency and receipts

Project, Campaign and series documents contain a monotonic `revision`. Campaign updates match `ownerUid + id + expectedRevision`, then increment the revision. A stale browser or Skill receives HTTP 409 and must refresh instead of overwriting a newer edit.

Campaign 控制更新继续使用 `expectedRevision`。内容更新先校验父快照存在并向 `studio_campaign_workspaces` 追加一条不可变快照，再以 `ownerUid + id + expectedRevision` 条件更新 `studio_campaigns.contentRef` 指针；若控制面 CAS 失败，未引用的孤儿快照不会阻断后续基于当前已发布 `contentRef` 的编辑。普通 checkpoint 不生成审计回执；审批、执行、URL、失败与不确定结果仍由 archive、lease 与 receipt 记录。

## Workspace backfill from retired `studio-content`

对于历史仍指向 `contentRef.provider === 'git'` 的 `studio_campaigns` 记录，可使用 [git-to-cloudbase-workspaces.ts](../../scripts/migrations/git-to-cloudbase-workspaces.ts)（需配置 `CLOUDBASE_APIKEY`、`NUXT_STUDIO_CLOUDBASE_ENV_ID` 与 `STUDIO_MIGRATION_OWNER_UID`）在冻结写入后将固定 commit 的工作区快照回填至 `studio_campaign_workspaces` 并更新指针（保留 `studio_campaign_archives` 原 `contentRef` 只读兼容）：

```bash
# Dry-run & backup to .studio/backups/
pnpm migrate:workspaces -- --repository-path .studio/content

# Apply backfill to CloudBase
pnpm migrate:workspaces -- --repository-path .studio/content --apply

# Verify cutover readiness (0 git campaigns, 0 invalid archives)
pnpm migrate:workspaces -- --verify
```
