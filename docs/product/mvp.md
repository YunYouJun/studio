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
- [ ] Register `studio-web` in the production and development SSO registries
- [ ] Deploy and verify authentication on `studio.yunyoujun.cn`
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

- [ ] Prepare a storyboard from live GitHub project context
- [x] Add a repository-local recipe for Bilibili, Douyin and X publication packs
- [x] Persist structured invocation receipts
- [x] Require human approval before writing publication state

## Phase 4 — publish and learn

- [x] Model per-platform state and publication URLs
- [x] Persist platform URLs after manual publishing
- [ ] Schedule 24-hour and 7-day metric collection
- [ ] Generate a sanitized public postmortem candidate for `YunYouJun/docs`

Automatic publishing is intentionally outside the MVP. It should be evaluated only after the approval and audit model is reliable.

## Dogfooding rule

Do not expand the platform from assumptions. Run the first real campaign end to end, record friction as a `platform_feedback` receipt, and only promote a repeated problem after two campaigns. The dashboard, data model and `$publish-content` skill should evolve from those receipts.
