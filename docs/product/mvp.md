# MVP roadmap

下方清单保留 MVP 当时的里程碑记录。当前制作和账号接入方式见[制作工作流](./production-workflow.md)和[账号登录配置](../guide/getting-started.md#使用云乐坊账号登录)。

## Goal

Prove one complete content loop for a developer project update before adding integrations or more platforms.

## Phase 0 — repository baseline

- [x] Private pnpm workspace
- [x] Nuxt 4 workbench shell
- [x] Campaign and skill domain model
- [x] Demo project runway and skill directory
- [x] Architecture and repository boundaries

## Phase 1 — durable campaign

- [x] Implement the `studio-web` yunle.fun SSO consumer
- [x] Fail closed to a CloudBase UID personal allowlist
- [x] Register `studio-web` in the production and development SSO registries
- [x] Deploy and verify authentication on `studio.yunyoujun.cn`
- [x] Persist campaigns, asset references, receipts and publication links through the BFF
- [x] Create a campaign from a GitHub repository URL
- [x] Allow one revision-checked stage transition at a time
- [x] Add an audit timeline for every transition
- [x] Separate stable Projects from one-to-many promotion Campaigns
- [x] Add a candidate pool, manually ordered global queue and Planning / Production / Complete views
- [x] Expose scoped, idempotent planning operations to the repository-local Codex Skill

## Phase 2 — media hand-off

- [x] Align Studio asset references with `assetId + sha256`
- [x] Process local narration, screen and camera Takes without overwriting originals and emit a Drive upload handoff
- [ ] Browse and attach an existing Drive asset after the Drive Picker ships
- [x] Upload recording output through Drive to COS
- [x] Store only provider IDs and immutable metadata in Studio
- [x] Preview signed media URLs through owner-authenticated, hash-bound download endpoints
- [x] Import immutable original/processed Recording Take references with media-use provenance
- [x] Require technical readiness and explicit human selection before a Take becomes an edit input
- [x] Preserve recording workflow state without triggering automatic publication

## Phase 3 — first skills

- [x] Prepare a storyboard from live GitHub project context
- [x] Add a repository-local recipe for Bilibili, Douyin, Xiaohongshu and X publication packs
- [x] Persist structured invocation receipts
- [x] Require human approval before writing publication state
- [x] Persist exact publication packs with content hashes and revision-bound approval
- [x] Send optional Feishu Card notifications that return to the Studio approval desk

## Phase 4 — publish and learn

- [x] Model per-platform state and publication URLs
- [x] Persist platform URLs after manual publishing
- [x] Derive 24-hour and 7-day review tasks and record metrics manually
- [ ] Collect platform metrics automatically or send background reminders
- [x] Export a sanitized metric-only postmortem candidate for human review before copying to `YunYouJun/docs`

自动发布不属于最初 MVP 范围；后续已增加基于人工批准归档的发布执行能力，当前边界见[发布工作流](./publication-workflow.md)。

## 小云梦工坊 — 第一阶段

- [x] 将长期栏目与单期 Campaign 分离建模
- [x] 在 Studio 中创建「小云梦工坊」并设置 B站、抖音为默认平台
- [x] 选择 ak-ui 作为第一期项目并完成标题与分镜设计
- [ ] 将录制清单固定为可复现的浏览器演示路径
- [ ] 生成中文配音、词级字幕和两种比例的视频投稿包
- [ ] 复用 Everything Generator 生成并微调平台封面
- [ ] 通过 Drive/COS 保存私有成片，并在 Studio 完成人工批准和发布登记

详细范围与验收标准见 [`小云梦工坊`](./xiaoyun-dream-workshop.md)，第一期分镜见 [`小云梦工坊 #01 — ak-ui`](./xiaoyun-dream-workshop-01-ak-ui.md)。

## First dogfood run — SMAP (2026-08-03)

- [x] Verify the project facts against `YunYouJun/smap` commit `3d7fc77`
- [x] Generate Bilibili, Douyin and X drafts from one fact core
- [x] Import `smap-launch` into the production CloudBase workbench
- [x] Sign out and complete a fresh yunle.fun SSO login on the production domain
- [x] Read the campaign and receipts back through the authenticated BFF
- [x] Record the first real `platform_feedback` receipt from the Studio UI
- [ ] Record the 45-second demo and upload it through Drive to private COS
- [ ] Complete human review and publish from the platform accounts
- [ ] Register the real platform URLs and content IDs in Studio

The automated portion stops at the approval boundary. Missing media and publication URLs remain explicit pending work instead of being represented by placeholders.

## Dogfooding rule

Do not expand the platform from assumptions. Run an experimental platform through two real campaigns, record friction as a `platform_feedback` receipt, and only promote it into the default selection after its format and metric needs repeat. An explicit owner request may start the experiment only when its adapter contract, approval boundary and tests land together. The dashboard, data model and `$publish-content` skill should evolve from those receipts.
