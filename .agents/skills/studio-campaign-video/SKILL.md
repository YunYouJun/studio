---
name: studio-campaign-video
description: Inspect HyperFrames projects and verify renderer-neutral video outputs for a YunYouJun Studio Campaign, then prepare Drive/COS upload handoffs and Studio receipt drafts. Use after the Campaign script, storyboard, and selected recording takes are fixed; when checking timeline, audio, caption, or source-revision drift; when producing 16:9 or 9:16 deliverables; or when validating rendered media before human review. Do not use for concept development, scriptwriting, per-Take processing, cover generation, or external publication.
---

# Studio Campaign Video

Close the gap between an approved Campaign source and reviewable video files without moving creative ownership, media storage, or durable Campaign state into the Skill.

## Creative notes

Use the adopted Campaign workspace script/storyboard and the current Studio source revision for production. Feishu notes and timecoded review comments are proposed edits until incorporated into that source. If the requested work depends on newer notes, reconcile them before rendering; do not silently replace frozen input with live page text.

When working from online notes, read [creative notes handoff](../../../docs/product/creative-notes.md) for link placement and adoption boundaries. If access fails, report it and use supplied text or the existing confirmed source only within the requested scope; do not claim the latest note was read.

## Workflow

For conversational pacing targets, human spoken connectors, `Breeze-TTS-2-bf16` sampling/pause tuning, and `[TAIL-CHECK]` alignment rules when synthesizing local voiceovers, also read [references/voiceover-craft.md](references/voiceover-craft.md).

For ChatCut, first discover the actual tools in the current session and identify hosted versus Desktop project access. Use the installed matching ChatCut skills for editing. An installed skill is not connection or export evidence. Read the frozen Campaign snapshot, preserve originals and selected Takes, then return verified output through the existing master import. Do not install or update another editing tool implicitly.

For additional product-shot ideas, use `$studio-video-shotcraft` to select motion references before composition changes. Choose the engine by video scope (see [docs/product/video-production-playbook.md](../../../docs/product/video-production-playbook.md)): HyperFrames (`0.9.x`) for 30–90s launches/demos, Studio GUI tweaks, or `still-motion` outputs; Remotion (`4.0.x`) for longer multi-shot series, reusable TypeScript component libraries, or data-driven renders. Do not mix React/Remotion dependencies into Studio's root Nuxt workspace.

The `HyperFrames project path` below applies to HyperFrames only. For Remotion, ChatCut, or another editor, follow the corresponding path or [the shared export receipt guide](../../../scripts/video/README.md): verify every requested output, upload and compare hashes, generate the master receipt, then end with human review in Studio. The chosen editor owns timeline review. Do not pass a Remotion or ChatCut project to the HyperFrames inspector.

### Remotion project path

1. Read the current Campaign, content `sourceRevision`, storyboard, selected recording Takes, target publication packs, and existing receipts.
2. Scaffold an isolated Remotion workspace under `.studio/videos/<slug>` with `pnpm video:remotion:init --out .studio/videos/<slug>` (automatically syncs `DESIGN.md` tokens and `scripts/video/motion-kit.mjs` without polluting the root pnpm workspace), or open the existing standalone Remotion project there.
3. Use `$remotion-best-practices` (and `$remotion-markup` / `$remotion-captions` / `$remotion-render` as needed) to build compositions driven by `useCurrentFrame()`. Run `pnpm typecheck` inside that standalone directory and inspect preview frames in Remotion Studio before full renders.
4. Render the explicitly requested 16:9 and 9:16 targets (`pnpm render:16x9`, `pnpm render:9x16`), optionally run `pnpm video:stillness`, then run `pnpm video:receipt verify` and `pnpm video:receipt master` with `"engine": "remotion"` before uploading to Drive/COS and importing into Studio. When Xiaohongshu, Douyin, or WeChat Channels is a target platform and the shared master displays a domain/URL/QR code (e.g. browser address bar or end card) or speaks/captions an off-platform CTA (`去官网`, `简介链接`), render a dedicated clean variant (different duration/hash) stripping all URLs, QR codes, and off-platform CTAs from frames, subtitles, and voiceover—required for Xiaohongshu and reused on Douyin and WeChat Channels (`视频号`).

### HyperFrames project path

1. Read the current Campaign, content `sourceRevision`, storyboard, selected recording Takes, target publication packs, and existing receipts. Do not infer approval from file presence.
2. Read [references/contract.md](references/contract.md) before creating a request, upload handoff, or receipt draft.
3. Create a versioned request JSON in the ignored `.studio` workspace and run `node scripts/studio-video.mjs inspect --request PATH` from this Skill directory.
4. Stop on every blocking issue. Resolve source-revision, timeline, caption, audio-selection, or muted-track drift before changing animation or rendering.
5. For HyperFrames composition changes, invoke `$hyperframes` and follow its routed CLI, animation, audio, keyframe, and snapshot guidance. Preserve the Campaign storyboard and selected Takes as the source of truth.
6. Run the project-provided HyperFrames check and inspect snapshots around openings, cuts, captions, safe areas, and the closing frame. Obtain human preview confirmation before expensive final renders.
7. Render only the explicitly requested variants. Keep platform-native framing in separate 16:9 and 9:16 outputs when one export cannot satisfy both packs. When Xiaohongshu, Douyin, or WeChat Channels is a target platform and the shared master displays a domain/URL/QR code (e.g. browser address bar or end card) or speaks/captions an off-platform CTA (`去官网`, `简介链接`), render a dedicated clean variant (different duration/hash) stripping all URLs, QR codes, and off-platform CTAs from frames, subtitles, and voiceover—required for Xiaohongshu and reused on Douyin and WeChat Channels (`视频号`).
8. Run `node scripts/studio-video.mjs verify --request PATH`. Treat dimensions, duration, required audio, SHA-256, and probe failures as blocking.
9. Upload verified files through an authorized Drive/COS adapter. Return the upload handoff and a Studio receipt draft; submit a receipt only after uploads succeed and the Campaign revision still matches.
10. For content binding, use the existing revision-checked master import described in [the master receipt guide](../../../docs/operations/master-receipts.md); a generic audit receipt alone cannot attach the preview. End with human review in Studio. Never approve or publish a platform pack.

## Failure behavior

- If the Campaign or source revision changed, stop and inspect the new snapshot. Do not silently rebase or retry.
- If a newer or revision-matching audio candidate is not the selected composition source, stop for an explicit selection.
- If one target fails, keep successful local files but do not claim a complete finalization or submit a partial success receipt.
- If no Drive/COS adapter is available, return `requires_action` with absolute local paths and integrity metadata. Never invent asset IDs or upload receipts.
- If the final visual or editorial judgment is uncertain, preserve the preview and ask for review; technical verification is not creative approval.

## Boundaries

- Studio (local `.studio/control/`, synced to Google Drive via `pnpm studio:sync`) owns Campaign state, adopted immutable script/storyboard revisions (`campaign-workspace-head` / `campaign-workspace-revision`), selected Takes, approvals, publication packs, asset-reference manifests, and durable receipts. For Feishu-authored text, edit its declared master before adopting a new revision; production snapshots are not a second authoring master.
- The selected production tool owns composition, animation, audio placement, preview, snapshots, and rendering behavior.
- Drive/COS owns binary video assets.
- When archiving verified deliverables and portable project bundles to Google Drive via `gdrive`, follow the `YunYouJun-Videos/<project>/<YYYY-MM-campaign-slug>/01..06` convention in [docs/product/video-production-playbook.md](../../../docs/product/video-production-playbook.md), exclude `node_modules/`, `.hyperframes/`, caches, and secrets, and never set `anyone` sharing unless explicitly requested.
- This Skill owns one bounded inspection/finalization run and no durable state.

## Editorial checks and bounded repairs

For new visual work, read [the creator's video style](../../../DESIGN.md) and the Campaign's adopted style scope in its Brief. Do not retrofit newer default colors or motion into an already adopted composition. Style initialization remains separate from render, listening and editorial verification.

For editorial checks and repairs, read [the Studio production playbook](../../../docs/product/video-production-playbook.md) and its change-impact table. The Table-VideoSOP attribution is recorded there; these are execution practices, not additional receipt fields or automated inspector coverage.

- Check the adopted segment intent, visual rules and reference clip before refining motion. If a motion feels abrupt, inspect its allocated duration, preparation and reading hold before changing easing; do not import another series' fixed timing thresholds. Prefer shared physics primitives (`scripts/video/motion-kit.mjs`) for role-specific easing, causal lag, drops and secondary sway, and evolve continuously within each chapter without single-frame hard wipes.
- When visual direction has two plausible interpretations before an expensive full render, surface 2–3 side-by-side same-frame candidates first; on revisions, attach before/after comparison frames and reuse approved sound/timeline locks where unchanged. Avoid triggering the exact same SFX on every item of a sequential list (cue the first item or accent item).
- Preserve real input, action and result evidence in screen recordings, verifying exact source ranges while drafting the storyboard. Prefer local speed ramps over choppy hard cuts in continuous recordings; compress waiting separately from reading windows. Recheck timing and audio after trimming or changing speed, and inspect adjacent frames across changed cuts in the full assembly.
- Before repairs, state the requested change, what must remain, and the affected checks. Keep author feedback verbatim in existing Studio review notes when writing back is authorized; separate diagnosis from the quote. Use current media/revision bindings and preserve historical notes.
- Optionally run `pnpm video:stillness --video PATH --out DIR --cut ... --reading ...` to catch near-frozen stretches, 32x18 coarse composition holds, and unregistered single-frame cuts across any renderer. Report technical validation, visual review and listening separately, each with the exact output hash, scope and evidence. Use pass, fail, unverified or not applicable with a reason in the handoff text. Contact sheets, stillness diagnostics and decode success do not prove normal-speed viewing or listening; leave those unverified when not performed.
- After a completed production or an explicit retrospective request, use the template's retrospective section to identify reusable clips, missing versus unexecuted rules, and redundant checks. Keep qualitative learning in creative notes and existing metrics in Studio; update only authorized workflow rules, with no automatic public export.

## Final render efficiency

- Reuse a verified master when only publication metadata changes. Preserve approved audio by stream copy when the picture alone is re-rendered, and compare audio packet hashes afterward.
- Verify the installed renderer's actual streaming behavior before large outputs. Historically in HyperFrames `0.8.x` (e.g. `0.8.34`), `--low-memory-mode` with multiple workers could still select a disk-heavy path while a single worker selected streaming; verify the installed `0.9.x` CLI code/flags directly because streaming behavior is version-specific.
- Freeze composition dependencies, render parameters and output hashes in an ignored manifest. Keep full decode validation and representative frame checks distinct from render completion.
- An enlarged canvas improves rendered text/vector detail but does not make earlier raster recordings natively higher resolution. Describe output resolution and footage provenance accurately.

## Motion continuity and project preservation

- Share viewport geometry between demo frames and transition masks. Check computed bounds after the full CSS cascade and parent transforms; an earlier declaration may be overridden. Match corner clipping and box sizing as well as position and dimensions. For example, assign both `.demo` and `.mask` `top:var(--viewport-top); height:var(--viewport-height); clip-path:var(--viewport-clip)`.
- After scene reordering, verify stacking order separately from timeline tracks. Inspect consecutive frames on both sides of each cut in the actual rendered file; isolated snapshots can miss a one-frame flash. Retire outgoing inner content at the cut while leaving timed-host visibility to HyperFrames.
- When the same object continues across shots, reuse its identity, semantic state and scene clock; do not reset completed actions on scene entry. Preserve intended motion through easing segments by checking position and velocity, and retain approved audio beat times. A deliberate change of scene or viewpoint may change screen geometry; inspect its narrative anchor instead of requiring geometric equality.
- Save each approved full composition with its exact selected sub-compositions, renderer pin, captions, asset hashes and render command. Distinguish a linked local workspace from a portable archive: dereference required assets and verify the archive contains no external symlinks before calling it self-contained. Store binary archives in ignored local storage or the authorized media store, never Git.
- Validate the assembled full timeline after a local preview passes. Inspect every changed transition at final output scale, not only the hero effect; then verify the exact delivery bytes with a full decode and audio packet comparison when audio is stream-copied.
