# Cloud sync

## Runtime boundary

Studio 采用 Git 内容面与 CloudBase 控制面分离的同步方式：

```text
browser -> Nuxt server API -> authenticated Studio user -> CloudBase controls
                          \-> Git content repository
```

- 浏览器只持有 Studio 的 HttpOnly 会话，不直接访问业务集合。
- 浏览器 API 读取服务端会话并对写请求执行精确 Origin 校验；规划 API 也可接受独立、固定用户且 allowlist 约束的 scoped bearer token。
- BFF 从会话注入 `ownerUid`，客户端不能提交或覆盖它。
- 所有查询和更新同时匹配 `ownerUid` 与业务 ID。
- `CLOUDBASE_APIKEY` 只存在于 EdgeOne 服务端运行环境。
- 本地可以使用 Nitro 内存控制面和本地 Git；生产构建会拒绝 `memory`/`local` driver。
- `studio_campaigns.contentRef` 固定到 `repository + branch + path + commitSha + treeSha`。审批与发布从该 revision 或已批准归档读取，不从浮动 branch HEAD 读取。

## Production resources

CloudBase environment: `yunlefun-8g7ybcxc7345c490`

| Collection | Purpose | Permission |
| --- | --- | --- |
| `studio_projects` | 项目身份、规范链接与一对多 Campaign 关联 | `ADMINONLY` |
| `studio_campaigns` | Campaign 元数据、Git commit 指针、阶段、平台控制与发布结果 | `ADMINONLY` |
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
NUXT_STUDIO_CONTENT_DRIVER=github
NUXT_STUDIO_CONTENT_REPOSITORY=YunYouJun/studio-content
NUXT_STUDIO_CONTENT_BRANCH=main
NUXT_STUDIO_GITHUB_APP_ID=<private GitHub App id>
NUXT_STUDIO_GITHUB_INSTALLATION_ID=<installation id>
NUXT_STUDIO_GITHUB_PRIVATE_KEY=<server-only private key>
NUXT_STUDIO_GITHUB_WEBHOOK_SECRET=<server-only random secret>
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

Campaign 控制更新继续使用 `expectedRevision`。内容更新同时要求预期 Campaign subtree `treeSha`，生成一个多文件 Git commit 后再 CAS 更新控制指针。DB CAS 失败时 commit 成为可核查、可重试的 orphan，不会 force 回滚。普通 checkpoint 不生成审计回执；审批、执行、URL、失败与不确定结果仍由 archive、lease 与 receipt 记录。

## One-time Git content cutover

The one-time cutover is deliberately two-phase. Both phases require
`CLOUDBASE_APIKEY`, `NUXT_STUDIO_CLOUDBASE_ENV_ID` and
`STUDIO_MIGRATION_OWNER_UID` in the operator environment. The migration command
loads a root `.env.local` first and then uses `apps/web/.env` as a fallback;
both files are ignored by Git. Keep migration-only values such as the owner UID
in `.env.local` and avoid duplicating the server API key when it already exists
in `apps/web/.env`.

1. Freeze Studio writes and clone the private `studio-content` repository on `main`; the checkout must be clean and synchronized with `origin`.
2. Preview with `pnpm migrate:campaign-content -- --repository YunYouJun/studio-content --repository-path <checkout>`。命令把 Campaign、archive 与旧 draft 的完整 owner-scoped snapshot 写到 ignored `.studio/backups/`，并输出绑定 snapshot 的确认令牌。无 `contentRef` 的旧 archive 只有在其 deliverable/asset hashes 与 cutover working copy 完全相同时才会绑定；否则预演中止。
3. Review the files/counts, then apply the exact backup with `--apply --push --write-freeze-confirmed --backup <path> --confirmation <token>`.
4. Smoke-test Git round-trip, Campaign reads, archive preview and publication control joins.
5. Separately preview `pnpm cleanup:campaign-drafts -- --repository ... --repository-path ...`，再以 `--apply --write-freeze-confirmed --backup ... --confirmation ...` 删除旧 draft documents。

Cutover 在每个 Campaign 生成一个 commit，push 并核验后才写 `contentRef` 和无 pack 的 publication controls。Cleanup 只删除 `studio_campaign_drafts` documents，不触碰 projects、campaigns、archives、tombstones、leases、receipts 或 series。CloudBase data SDK 不提供删除 collection/index 的 DDL；当全局 document count 为零时，cleanup receipt 会明确提示在控制台删除 `studio_campaign_drafts` 与 `owner_campaign_unique`。完整备份至少保留 30 天。

本仓库没有独立、源码受管的旧 CloudBase/SCF 函数目录；`apps/web/server/api/**` 会整体编译为当前 Nuxt SSR runtime，不能按旧 draft 功能删除单个云函数。Drive 的异步归档/ZIP worker 属于外部 Drive 边界并仍在使用，不纳入本次 cleanup。可删除的旧运行代码已经限定为 draft/兼容 API 与旧 migration module。
