# Skill contract

## Principle

A skill performs a bounded action. Studio owns orchestration and durable state.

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

## First implementation: `$publish-content`

The repository-local skill lives in `skills/publish-content`. It accepts a campaign JSON file, generates reviewable Bilibili, Douyin, Xiaohongshu and X variants, and writes a deterministic receipt with:

- the campaign and invocation IDs;
- artifact paths or Drive references;
- `requiresApproval: true`;
- success, partial or failure status;
- sanitized warnings and retry guidance.

The skill never publishes automatically, never asks for platform credentials and never embeds media bytes. After human review, its receipt can be sent to:

```text
POST /api/campaigns/:campaignId/receipts
```

The platform remains the durable workflow view; the skill remains a bounded execution recipe. This avoids building a generic workflow engine before real campaigns reveal a need for one.

## Multi-platform cover integration

`$studio-campaign-covers` runs after platform packs are prepared and before human approval. It delegates deterministic rendering to Everything Generator, uploads the resulting `cover.json`, manifest, PNG files and audit reports to Drive/COS, then sends one versioned receipt to:

```text
POST /api/campaigns/:campaignId/covers/import
```

The import is atomic: Studio verifies the Campaign revision, attaches integrity-pinned cover assets, records `projectRef` on the matching publication packs, invalidates older approvals and writes one Skill receipt. The browser link to Everything Generator includes `projectRef`; HTTP(S) references can load automatically, while private or custom references remain available through manual `cover.json` import.

The deterministic cover-generator intersection is Bilibili and Douyin. X and Xiaohongshu remain `requires_action` for generated covers until Everything Generator has explicit presets; adapters must not substitute another platform ratio. Their publication packs can still bind an integrity-pinned cover or first-image asset and proceed through Studio's manual approval and publication receipt flow.
