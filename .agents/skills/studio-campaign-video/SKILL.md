---
name: studio-campaign-video
description: Inspect, finalize, and verify approval-gated HyperFrames video outputs for a YunYouJun Studio Campaign, then prepare Drive/COS upload handoffs and Studio receipt drafts. Use after the Campaign script, storyboard, and selected recording takes are fixed; when checking timeline, audio, caption, or source-revision drift; when producing 16:9 or 9:16 deliverables; or when validating rendered media before human review. Do not use for concept development, scriptwriting, per-Take processing, cover generation, or external publication.
---

# Studio Campaign Video

Close the gap between an approved Campaign source and reviewable video files without moving creative ownership, media storage, or durable Campaign state into the Skill.

## Creative notes

Use the adopted Git script/storyboard and the current Studio source revision for production. Feishu notes and timecoded review comments are proposed edits until incorporated into that source. If the requested work depends on newer notes, reconcile them before rendering; do not silently replace frozen input with live page text.

When working from online notes, read [creative notes handoff](../../../docs/product/creative-notes.md) for link placement and adoption boundaries. If access fails, report it and use supplied text or the existing confirmed source only within the requested scope; do not claim the latest note was read.

## Workflow

1. Read the current Campaign, content `sourceRevision`, storyboard, selected recording Takes, target publication packs, and existing receipts. Do not infer approval from file presence.
2. Read [references/contract.md](references/contract.md) before creating a request, upload handoff, or receipt draft.
3. Create a versioned request JSON in the ignored `.studio` workspace and run `node scripts/studio-video.mjs inspect --request PATH` from this Skill directory.
4. Stop on every blocking issue. Resolve source-revision, timeline, caption, audio-selection, or muted-track drift before changing animation or rendering.
5. For HyperFrames composition changes, invoke `$hyperframes` and follow its routed CLI, animation, audio, keyframe, and snapshot guidance. Preserve the Campaign storyboard and selected Takes as the source of truth.
6. Run the project-provided HyperFrames check and inspect snapshots around openings, cuts, captions, safe areas, and the closing frame. Obtain human preview confirmation before expensive final renders.
7. Render only the explicitly requested variants. Keep platform-native framing in separate 16:9 and 9:16 outputs when one export cannot satisfy both packs.
8. Run `node scripts/studio-video.mjs verify --request PATH`. Treat dimensions, duration, required audio, SHA-256, and probe failures as blocking.
9. Upload verified files through an authorized Drive/COS adapter. Return the upload handoff and a Studio receipt draft; submit a receipt only after uploads succeed and the Campaign revision still matches.
10. End with human review in Studio. Never approve or publish a platform pack.

## Failure behavior

- If the Campaign or source revision changed, stop and inspect the new snapshot. Do not silently rebase or retry.
- If a newer or revision-matching audio candidate is not the selected composition source, stop for an explicit selection.
- If one target fails, keep successful local files but do not claim a complete finalization or submit a partial success receipt.
- If no Drive/COS adapter is available, return `requires_action` with absolute local paths and integrity metadata. Never invent asset IDs or upload receipts.
- If the final visual or editorial judgment is uncertain, preserve the preview and ask for review; technical verification is not creative approval.

## Boundaries

- Studio owns Campaign state, exact revisions, selected Takes, approvals, publication packs, and durable receipts.
- The private content repository owns editable scripts, storyboards, and stable asset-reference manifests.
- HyperFrames owns composition, animation, audio placement, preview, snapshots, and rendering behavior.
- Drive/COS owns binary video assets.
- This Skill owns one bounded inspection/finalization run and no durable state.

## Final render efficiency

- Reuse a verified master when only publication metadata changes. Preserve approved audio by stream copy when the picture alone is re-rendered, and compare audio packet hashes afterward.
- Verify the installed renderer's actual streaming behavior before large outputs. In HyperFrames 0.8.34, `--low-memory-mode` with multiple workers can still select a disk-heavy path; a single worker selects streaming. Read the installed code/CLI because this is version-specific.
- Freeze composition dependencies, render parameters and output hashes in an ignored manifest. Keep full decode validation and representative frame checks distinct from render completion.
- An enlarged canvas improves rendered text/vector detail but does not make earlier raster recordings natively higher resolution. Describe output resolution and footage provenance accurately.

## Motion continuity and project preservation

- Share viewport geometry between demo frames and transition masks. Check computed bounds after the full CSS cascade and parent transforms; an earlier declaration may be overridden. Match corner clipping and box sizing as well as position and dimensions. For example, assign both `.demo` and `.mask` `top:var(--viewport-top); height:var(--viewport-height); clip-path:var(--viewport-clip)`.
- After scene reordering, verify stacking order separately from timeline tracks. Inspect consecutive frames on both sides of each cut in the actual rendered file; isolated snapshots can miss a one-frame flash. Retire outgoing inner content at the cut while leaving timed-host visibility to HyperFrames.
- Preserve motion through the end of a shot when a hard stop is unintended. Check both position and velocity across easing segments, and retain approved audio beat times when refining the curve.
- Save each approved full composition with its exact selected sub-compositions, renderer pin, captions, asset hashes and render command. Distinguish a linked local workspace from a portable archive: dereference required assets and verify the archive contains no external symlinks before calling it self-contained. Store binary archives in ignored local storage or the authorized media store, never Git.
- Validate the assembled full timeline after a local preview passes. Inspect every changed transition at final output scale, not only the hero effect; then verify the exact delivery bytes with a full decode and audio packet comparison when audio is stream-copied.
