# Skill contract

## Principle

A skill performs a bounded action. Studio owns orchestration and durable state.

## Creative notes handoff

Follow [飞书创作笔记与 Studio 交接](../product/creative-notes.md) when a Campaign uses online notes. Feishu is an exploratory input, not a production revision or approval record. Adopt selected text into the private Git content repository, record its provenance, and bind the exact commit in Studio before production skills run. Planning does not import every idea; video uses frozen scripts/storyboards; distribution and covers use the current source and packs. Reading a note or receiving a comment never advances Campaign state by itself.

Before rewriting scripts/storyboards, resolve their declared authoring source and edit only that master. For Feishu-authored text, production snapshots are derived inputs; narrative changes must return to the master before a new adoption. If access fails, a local proposed patch remains a proposal, while an existing confirmed snapshot can serve work that does not depend on new edits. Never silently promote an export, cache or historical draft into the master; a source handover requires verified transfer and a new declaration at the master entry point.

The platform should expose curated recipes and usage guidance rather than a general-purpose workflow DSL. The first interface is intentionally small:

```ts
interface WorkbenchModule<TContext, TPrepared, TReceipt> {
  open: (context: TContext) => Promise<void>
  prepare: (context: TContext) => Promise<TPrepared>
  record: (receipt: TReceipt) => Promise<void>
}
```

- `open` loads the relevant project and existing receipts.
- `prepare` creates a previewable result without committing a state transition.
- `record` accepts the confirmed receipt and advances the campaign.

## Invocation envelope

Every invocation should include:

```json
{
  "campaignId": "smap-launch",
  "skillId": "prepare-platform-pack",
  "inputVersion": 3,
  "requestedBy": "yunyoujun",
  "scope": ["read:campaign", "read:asset", "write:receipt"]
}
```

Every receipt should include:

```json
{
  "invocationId": "invoke_01",
  "status": "succeeded",
  "artifacts": [
    { "kind": "copy", "ref": "receipt://invoke_01/bilibili.md" }
  ],
  "requiresApproval": true,
  "retryable": false
}
```

Credentials are resolved by the execution environment and never embedded in the envelope or receipt.

## When to extract a skill repository

Keep a recipe and its adapter inside Studio until at least one condition is true:

- it has users outside Studio;
- it needs an independent version and release lifecycle;
- it requires a distinct security or deployment boundary;
- it is useful without Studio's campaign model.

Until then, another repository would add discovery, dependency and release overhead without creating a real boundary.

## Campaign planning: `$studio-campaign-planning`

The repository-local planning Skill is the Codex entry point for Studio's candidate pool and single global queue. It reads current state from `GET /api/planning`, then uses revision-checked candidate creation or planning transitions for `add`, `update`, `enqueue`, `move`, `withdraw`, `start`, and `archive`.

The Skill uses a server-only scoped bearer token bound to one allowlisted Studio user. Every committed action carries a stable `invocationId`, writes a receipt, and is safe to replay. A clear singular user instruction counts as confirmation; ambiguous or batch changes require a preview first. It does not collect ideas automatically, own durable state, generate production artifacts, approve content, or publish externally.

## Platform distribution: `$studio-campaign-distribution`

The repository-local Skill lives in `.agents/skills/studio-campaign-distribution`. It accepts a Campaign snapshot, reads the current content source, generates reviewable platform-native packs for the selected channels, separates required waves from optional candidate drafts and writes a deterministic receipt with:

- the campaign and invocation IDs;
- artifact paths or Drive references;
- the shared source revision and required/optional channel classification;
- `requiresApproval: true`;
- success, partial or failure status;
- sanitized warnings and retry guidance.

The skill never publishes automatically, never asks for platform credentials and never embeds media bytes. After human review, its receipt can be sent to:

```text
POST /api/campaigns/:campaignId/receipts
```

The platform remains the durable workflow view; the Skill remains a bounded execution recipe. It never approves, publishes or marks a platform as published. Platform-specific contracts live in the Skill reference so Studio UI hints and agent execution share the same operational model without moving Campaign state into Markdown.

## Multi-platform cover integration

`$studio-campaign-covers` runs after platform packs are prepared and before human approval. It delegates deterministic rendering to Everything Generator, uploads the resulting `cover.json`, manifest, PNG files and audit reports to Drive/COS, then sends one versioned receipt to:

```text
POST /api/campaigns/:campaignId/covers/import
```

The import is atomic: Studio verifies the Campaign revision, attaches integrity-pinned cover assets, records `projectRef` on the matching publication packs, invalidates older approvals and writes one Skill receipt. The browser link to Everything Generator includes `projectRef`; HTTP(S) references can load automatically, while private or custom references remain available through manual `cover.json` import.

The deterministic cover-generator intersection is Bilibili and Douyin. Every other platform remains `requires_action` for generated covers until Everything Generator has an explicit preset; adapters must not substitute another platform ratio. Those publication packs can still bind an integrity-pinned cover or first-image asset and proceed through Studio's manual approval and publication receipt flow.

## AI voiceover integration

`generate-voiceover` is a bounded provider adapter, not a media store. It accepts a versioned line script and selected provider voice, writes generated audio only into the ignored `.studio` workspace, and produces provider metadata. The resulting `narration.wav` and metadata are uploaded through Drive/COS before Studio accepts:

```text
POST /api/campaigns/:campaignId/voiceovers/import
```

The import requires an integrity-pinned Drive audio asset and records provider, model, voice ID, speed, timing granularity and a digest of provider request receipts. A cloned voice additionally requires a private `consentRef`; preset voices must not claim one. Studio never receives the API key or the raw clone sample, and the import remains approval-gated until a human has listened for identity, pronunciation, pacing and unsafe resemblance.

## Human recording Take integration

`process-recording-take` is the seam between local media operations and durable Campaign state. The bounded executor in `scripts/recordings` can inspect, lightly denoise, explicitly trim, normalize, transcribe or proxy a recording. It keeps the local original immutable, refuses to overwrite derivatives and emits a SHA-256-pinned Drive upload handoff. Composition remains a separate HyperFrames/Remotion step after human Take selection; it is not hidden inside the per-Take processor. Every source and derivative must be registered through Drive/COS before calling:

```text
POST /api/campaigns/:campaignId/recordings/import
```

The versioned `recording-take` receipt contains the original and optional processed `assetId + sha256`, media role (`narration`, `screen` or `camera`), duration, operations, technical measurements, transcript reference, processor receipt and warnings. Mutating operations require a distinct processed asset; operation claims require a `media-use` processor receipt. Studio rejects narration backed by video, screen/camera Takes backed by audio, immutable asset conflicts and receipts generated from stale Campaign revisions.

Importing a Take does not select it and does not publish. A human first compares the candidates, then explicitly selects a technically `ready` Take through:

```text
PATCH /api/campaigns/:campaignId/recordings/:takeId
{ "expectedRevision": 4, "selected": true }
```

One Take can be selected per role. Selection changes only the next non-destructive edit input, preserves every other Take, invalidates older publication approvals and records a Campaign audit receipt. Publication remains a separate, approval-gated workflow.

## Product-video shot design: `$studio-video-shotcraft`

The repository-local Skill wraps the separately installed `video-shotcraft` library for shot selection, product storyboards, and production handoffs. The catalog recipe `design-product-video-shots` is ready for this bounded design task. Its [integration reference](../../.agents/skills/studio-video-shotcraft/references/integration.md) pins the reviewed upstream revision and records installation, asset provenance, and runtime boundaries.

Existing HyperFrames campaigns may use its cards and demos as motion references, then continue through `$hyperframes` and `$studio-campaign-video`. A requested Remotion film uses a separate project and dependencies; the current HyperFrames inspector cannot validate it. Remotion production requires its own source/timeline review and output verification before Drive/COS upload and human review. Installing the skill adds no automatic Campaign state transition or receipt endpoint, and does not establish renderer readiness on another machine.

## Campaign video finalization: `$studio-campaign-video`

`$studio-campaign-video` runs after the script, storyboard and selected recording Takes are fixed for an exact source revision. It adds Studio-specific gates around a HyperFrames project: deterministic inspection catches duration, caption, mute, audio-candidate and source-revision drift; HyperFrames remains responsible for composition, preview, snapshots and rendering; and `ffprobe` plus SHA-256 verification describes the exact local output bytes.

Verified binaries are handed to Drive/COS and remain `requires_action` until stable asset IDs and matching hashes exist. The Skill may then prepare a generic audit receipt for:

```text
POST /api/campaigns/:campaignId/receipts
```

That receipt does not mutate Campaign content, bind a preview, approve a publication or publish externally. A reviewed video can enter the content source only through a separate revision-checked Studio action. If a requested variant fails or the Campaign revision changes, the Skill preserves local outputs for diagnosis but does not claim a complete finalization.

## 制作交接、审片与复盘

当前实现及验收证据统一见[制作工作流](../product/production-workflow.md)。ChatCut / Remotion 等工具使用独立导出验证与已有母版导入，不经过 HyperFrames 工程检查器。审片意见和指标在 Campaign 控制状态持久化；文稿来源和成片生产证据随 Git 内容快照保存。

Skill 目录的“已有配方”描述仓库实现，不能作为当前工具已连接、账号已授权或真实生产验收通过的证据。移除尚无执行实现的 `capture-and-store` 占位配方；已有录制 Take 处理与 Drive 上传入口继续使用。
