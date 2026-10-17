---
name: studio-campaign-covers
description: Generate and import approval-gated multi-platform cover assets for a YunYouJun Studio Campaign by orchestrating the sibling everything-generator cover CLI, Drive/COS asset storage, and Studio's versioned receipt endpoint. Use after target platform publication packs are prepared and before human approval, or when an existing Campaign cover project needs to be regenerated or opened for manual fine-tuning.
---

# Studio Campaign Covers

Turn prepared publication packs into integrity-pinned cover assets without moving rendering or durable Campaign state into the Skill.

## Creative notes

For a new cover direction, consult [the creator's video style](../../../DESIGN.md) and the Campaign Brief's adopted scope. Candidate style samples are references, not cover approvals. Preserve the product's own brand and the prepared pack's exact wording; select and validate the actual platform cover through the existing generator workflow.

Feishu moodboards and notes can supply creative context, but the prepared platform pack owns the final cover wording. Adopt requested title changes into the pack before generating covers; resolve production media through Drive/COS instead of treating a note attachment as an integrity-pinned asset.

When working from online notes, read [creative notes handoff](../../../docs/product/creative-notes.md) for link placement and adoption boundaries. If access fails, report it and use supplied text or the existing confirmed source only within the requested scope; do not claim the latest note was read.

## Workflow

1. Read the Campaign and its target publications. Continue only for prepared packs; use `coverText` as the exact title when present, otherwise use the platform pack title.
2. Read [references/contract.md](references/contract.md) before constructing a receipt or calling the Studio import endpoint.
3. Locate the sibling `everything-generator` repository. Use its `cover-generator` Skill and CLI contract instead of reproducing templates, typography, previews, or audits.
4. Resolve the selected background asset to a local PNG, JPEG, or WebP through an authorized Drive/COS adapter. Never discover credentials, invent asset IDs, or persist tokens.
5. Create or update one `cover.json`, then run `pnpm cover -- render-all --project PATH`. Inspect every requested platform cover, preview sheet, audit report, and `output/manifest.json`. For Bilibili, include the mobile-space 16:9 preview with latest badge and bottom stats/duration overlays. Carry overflow, cropping, and occlusion warnings into the receipt; text baked into a background image still requires visual inspection.
6. Preserve user-approved Chinese wording. Correct recoverable overflow at most twice; stop for human judgment if shortening changes meaning or cropping hides essential content.
7. Upload `cover.json`, `manifest.json`, requested platform covers, and audit reports through the authorized asset adapter. Calculate each cover SHA-256 from the uploaded bytes.
8. Construct the versioned Campaign cover receipt. Submit it to Studio only when every referenced upload succeeded and the Campaign revision still matches.
9. Report the Studio receipt, project reference, per-platform asset references, warnings, and any remaining manual decision.

## Failure behavior

- If no upload adapter is available, return `requires_action` with absolute local paths. Do not fabricate a successful Studio receipt.
- If a target is not Bilibili or Douyin, return `requires_action` until Everything Generator has an explicit preset. Never substitute another platform ratio; the publication pack can bind a separately prepared integrity-pinned cover or first-image asset.
- If the Campaign revision changed, do not retry against the new revision automatically; regenerate from the new publication packs.
- If one platform fails, do not import a partial result. Preserve local outputs and identify the failing platform.
- Never publish content or approve a publication. This Skill ends with assets waiting for human approval.

## Boundaries

- Studio owns Campaigns, publication packs, approvals, hashes, and durable receipts.
- Everything Generator owns `CoverDocument`, templates, rendering, previews, and audits.
- Drive/COS owns binary assets.
- This Skill owns one bounded orchestration run and no durable state.
