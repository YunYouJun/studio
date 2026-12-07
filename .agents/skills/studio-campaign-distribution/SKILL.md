---
name: studio-campaign-distribution
description: Prepare source-revision-bound, platform-tailored publication packs, UTC+8 publishing windows, platform-native scheduled submissions, downstream QQ-group share copy, and release waves for YunYouJun Studio Campaigns across GitHub Release, X, V2EX, Weibo, QQ Zone, WeChat Moments, WeChat Official Account, Xiaohongshu, Juejin, Douyin, and Bilibili. Use when adapting one Campaign source into channel-specific drafts, deciding required versus optional channels, scheduling release waves, reviewing content reuse, preparing an approval-gated publication queue, or reconciling an explicitly owner-authorized native publication.
---

# Studio Campaign Distribution

Turn one approved fact core into platform-native packs and scheduled waves while keeping durable state and final authority in Studio.

## Creative notes

Derive packs from the current adopted Campaign source, not unadopted Feishu drafts or comments. Incorporate requested narrative changes into the production source before regenerating affected packs. Keep private creative-note and wiki links out of public copy unless explicitly requested.

When working from online notes, read [creative notes handoff](../../../docs/product/creative-notes.md) for link placement and adoption boundaries. If access fails, report it and use supplied text or the existing confirmed source only within the requested scope; never claim an unread note was read.

## Workflow

1. Read the Campaign, its content source, publications, assets, and existing queue. Stop if Brief, script, storyboard, or platform packs disagree on facts.
2. Read [references/platform-contracts.md](references/platform-contracts.md) for channel contracts, media/copy reuse rules, default `UTC+8` publishing windows, native scheduling policy, [小云梦工坊 series rules](references/platform-contracts.md#小云梦工坊-series), and QQ-group share rules.
3. Classify platforms as required (`targetPlatforms` / `publicationQueue`) or optional candidate drafts; optional drafts never block a required wave. Once upstream canonical URLs (such as GitHub Release) are recorded, platforms that do not depend on each other's URLs may share a wave for same-day staggered native scheduling.
4. Generate packs from the same Campaign `sourceRevision`, applying the source-copy rules below, the [final promise check](../../../docs/product/video-production-playbook.md#审片与返修先确定影响范围) for video packs, and recommended `UTC+8` publish or native-schedule timestamps. Keep GitHub Release as the canonical landing source when selected; never claim unverified tags, metrics, assets, or URLs.
5. For native upload, scheduled submission, or result reconciliation, read [references/native-handoff.md](references/native-handoff.md).
6. Return reviewable artifacts and a Studio receipt. Set `requiresApproval: true` only when the owner has not already authorized the exact action, and list missing facts, assets, links, or native checks.
7. Honor existing explicit owner confirmation for the exact native submission without asking twice, then reconcile Studio afterward. Sending QQ-group messages requires its own explicit authorization.

## Source copy and caption edits

- Use the author's corrected finalized script (never raw ASR) as the wording source; preserve recorded introductions, closings, and author CTAs instead of replacing them with a generic summary or engagement question.
- Adapt paragraph breaks, links, and native topics first; rewrite or shorten approved passages only when requested or required by a verified platform limit, and surface changed wording in review. Keep project links, production notes, and credits separate from the personal narrative.
- When drafting optional channel leads or downstream QQ-group share copy (without overriding adopted script wording, altering author CTAs, or making unverified claims), you may consult [storytelling-playbook.md](../../../docs/product/storytelling-playbook.md#5-send让它值得被转发给朋友) for the one-sentence retellability and positive social-currency check.
- For caption-only changes, use Studio's edit → save and preview → archive and submit for review flow, reusing existing media IDs and hashes without invoking cover generation, video rendering, or media upload.
- Saving in Studio never updates a native platform draft or scheduled item; report synchronization status explicitly and never claim a saved caption is published.
- **Platform anti-diversion & link hygiene**:
  - **Xiaohongshu**: Never include external URLs, bare domains (e.g. `*.yunle.fun`, `https://...`, `github.com/...`, `testflight.apple.com/...`), QR codes, contact handles/group IDs, external platform logos/watermarks, or off-platform CTAs (`搜官网`/`去官网`/`置顶链接`/`简介链接`/`私信领链接`) in Xiaohongshu titles, body, pinned comments, covers, or video frames/subtitles/voiceover. If the shared video master contains any URL or off-platform VO, require a dedicated Xiaohongshu clean export before uploading; if a note is throttled for external info, never edit in place or blindly appeal—confirm deletion first and republish with fresh-hash clean media. See [native-handoff.md#xiaohongshu](references/native-handoff.md#xiaohongshu).
  - **Douyin**: Never paste `http(s)://` URLs, bare domains, QR codes, or contact handles in Douyin captions or comments (non-clickable and prone to silent comment hiding or diversion throttling); use product/project names and in-platform engagement prompts only. See [native-handoff.md#douyin](references/native-handoff.md#douyin).
  - **Bilibili**: Put GitHub / open-source docs links and install commands in the video description (`简介`), and default to a zero-URL pinned comment pointing to the description + a discussion prompt to avoid Avalon comment-hiding (verify incognito visibility if pinning a single link). See [native-handoff.md#bilibili](references/native-handoff.md#bilibili).

## Boundaries and approved automatic publication

- Studio owns Campaign state, `sourceRevision`, queues, approvals, URLs, metrics, and audit receipts; Drive/COS owns binary media and frozen archive bundles. This Skill holds no durable state and never stores or requests platform credentials.
- External publication requires explicit owner confirmation of the exact result. Never fabricate an execution lease or backdate approval to repair an archive.
- When Studio's “批准并发布” / “发布到平台” starts a scoped local Codex execution, follow its `archiveId`, `platform`, and `attemptId` exactly: revalidate before native submission, sync the full approved caption, and submit at most once. Report moderation, login blocks, or uncertain responses as `unknown`, retain the lock, reconcile the native result before any further action, and write the verified URL via the execution endpoint. Task completion is never publication proof.
