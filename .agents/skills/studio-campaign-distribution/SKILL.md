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
- **Platform anti-diversion & link hygiene** (distinguishing official policy vs community-observed moderation):
  - **Xiaohongshu**: Hard ban across every surface (title, body, pinned comments, cover, video frames/subtitles/voiceover)—zero external URLs, bare domains (`*.yunle.fun`, `github.com/...`, `testflight.apple.com/...`), QR codes, contact handles/group IDs, external watermarks, or off-platform CTAs (`搜官网`/`去官网`/`置顶链接`/`简介链接`/`私信领链接`). Always use a dedicated clean video export when the master shows any domain/QR/off-platform VO; if throttled, confirm deletion first and republish with fresh-hash clean media. See [native-handoff.md#xiaohongshu](references/native-handoff.md#xiaohongshu).
  - **Douyin**: Official off-platform diversion rules prohibit external URLs, bare domains, QR codes, contact handles/group IDs (including homophones), and off-platform redirect wording (`看主页领`/`私信发链接`) in captions, comments, and replies (prone to shadow-hiding, reach throttling, or strikes). Because Douyin's OCR/vision review also flags end-card URLs and QR codes during breakout checks, reuse the Xiaohongshu clean video export (or strip QR codes and prominent end-card URLs) when one already exists, and rely on product/project names plus in-platform engagement prompts. See [native-handoff.md#douyin](references/native-handoff.md#douyin).
  - **Bilibili**: Community consensus and our past releases show full GitHub/open-source docs URLs belong in the **video description (`简介`)**, while comment-zone URLs—especially combined with trigger words (`源码`/`下载`/`自取`/`群`/`点击链接`)—frequently trigger Avalon shadow-hiding (`仅自己可见`/`吞评`). Default to a **zero-URL pinned comment** pointing viewers to the description (or GitHub search keyword `YunYouJun/<repo>`) plus a discussion question; if a comment includes any URL or sensitive term, verify public visibility in a logged-out/incognito window. See [native-handoff.md#bilibili](references/native-handoff.md#bilibili).
  - **WeChat Channels (`视频号`)**: Keep captions and comments free of external URLs, contact handles, QR codes, and incentivized-engagement wording (`点赞送资料`). Use only the official same-entity Official Account `扩展链接` for deep reading (must match video content; never cut a video short to force clicks). See [native-handoff.md#wechat-channels](references/native-handoff.md#wechat-channels).

## Boundaries and approved automatic publication

- Studio owns Campaign state, `sourceRevision`, queues, approvals, URLs, metrics, and audit receipts; Drive/COS owns binary media and frozen archive bundles. This Skill holds no durable state and never stores or requests platform credentials.
- External publication requires explicit owner confirmation of the exact result. Never fabricate an execution lease or backdate approval to repair an archive.
- When Studio's “批准并发布” / “发布到平台” starts a scoped local Codex execution, follow its `archiveId`, `platform`, and `attemptId` exactly: revalidate before native submission, sync the full approved caption, and submit at most once. Report moderation, login blocks, or uncertain responses as `unknown`, retain the lock, reconcile the native result before any further action, and write the verified URL via the execution endpoint. Task completion is never publication proof.
