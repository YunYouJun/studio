# Local control & Google Drive sync

## Runtime boundary

Studio is a local-first creator workbench running via `pnpm studio` on a loopback origin (`http://localhost:3000`). CloudBase, EdgeOne Makers, YunLeFun SSO, and the separate `studio-content` Git repository are retired:

```text
browser -> Nuxt server API (loopback + exact Origin check) -> local Nitro fs (`.studio/control/`)
                                                              \-> Google Drive backup (`pnpm control:sync`)
```

- All control state and immutable workspace snapshots live locally under `.studio/control/` using Nitro's `fs` storage driver (`NUXT_STUDIO_STORAGE_DRIVER=local`), guarded by monotonic epoch locks (`withLocalControlLock`).
- Memory mode (`NUXT_STUDIO_STORAGE_DRIVER=memory`) is reserved for tests and CI smoke checks (`smoke:production`).
- Browser mutations require exact loopback Origin checks; local planning scripts/automation can call `/api/planning` and `POST /api/campaigns` on loopback with `Authorization: Bearer <NUXT_STUDIO_AUTOMATION_TOKEN>`.
- `campaign-controls.contentRef` pins each Campaign to an immutable snapshot (`commitSha` + `treeSha`, newly written as `provider: 'memory'` in Nitro fs storage; historical archives retain `'git'` provenance read-only).

## Local store layout (`.studio/control/`)

| Directory | Purpose |
| --- | --- |
| `projects/` | 项目身份、规范链接与一对多 Campaign 关联 |
| `campaign-controls/` | Campaign 元数据、工作区快照指针、阶段、平台控制与发布结果 |
| `campaign-workspace-head/` & `campaign-workspace-revision/` | Campaign 不可变工作区快照（采用稿、平台文案、handoff、资产清单） |
| `campaign-archives/` | 不可变归档索引、审批状态与执行授权依据 |
| `campaign-archive-tombstones/` | 已清理归档的最小身份、版本、状态与 manifest hash |
| `archive-execution-leases/` | 单交付物、30 分钟、一次性执行授权 |
| `receipts/` | 创建、推进、skill、发布与反馈审计回执 |
| `series/` | 长期内容专栏、默认平台与栏目定位 |

## Multi-device sync via Google Drive

Sync `.studio/control/` between machines with `YunYouJun-Videos/_shared/control/` on Google Drive (dot-prefixed lock directories such as `.studio-control.lock.d/` are ignored automatically):

```bash
pnpm control:sync init
pnpm control:sync status
pnpm control:sync push
pnpm control:sync pull
```

## Concurrency and receipts

Project, Campaign, and series documents contain a monotonic `revision`. Campaign updates match `ownerUid + id + expectedRevision`, then increment the revision. Content updates checkpoint an immutable snapshot first and then CAS-update `contentRef` under `withLocalControlLock`.
