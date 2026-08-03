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
