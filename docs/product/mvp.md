# MVP roadmap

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

## Phase 2 — media hand-off

- [x] Align Studio asset references with `assetId + sha256`
- [ ] Browse and attach an existing Drive asset after the Drive Picker ships
- [ ] Upload recording output through Drive to COS
- [ ] Store only provider IDs and immutable metadata in Studio
- [ ] Preview signed media URLs without exposing COS credentials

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
- [ ] Schedule 24-hour and 7-day metric collection
- [ ] Generate a sanitized public postmortem candidate for `YunYouJun/docs`

Automatic publishing is intentionally outside the MVP. It should be evaluated only after the approval and audit model is reliable.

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
