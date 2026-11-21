---
name: studio-campaign-distribution
description: Prepare source-revision-bound, platform-tailored publication packs, downstream QQ-group share copy, and release waves for YunYouJun Studio Campaigns across GitHub Release, X, V2EX, Weibo, QQ Zone, WeChat Moments, WeChat Official Account, Xiaohongshu, Juejin, Douyin, and Bilibili. Use when adapting one Campaign source into channel-specific drafts, deciding required versus optional channels, reviewing content reuse, preparing an approval-gated publication queue, or reconciling an explicitly owner-authorized native publication.
---

# Studio Campaign Distribution

Turn one approved fact core into platform-native drafts while keeping durable state and final authority in Studio.

## Creative notes

Derive packs from the current adopted Campaign source, not unadopted Feishu drafts or comments. Incorporate requested narrative changes into the production source before regenerating affected packs. Keep private creative-note and wiki links out of public copy unless explicitly requested.

When working from online notes, read [creative notes handoff](../../../docs/product/creative-notes.md) for link placement and adoption boundaries. If access fails, report it and use supplied text or the existing confirmed source only within the requested scope; do not claim the latest note was read.

## Workflow

1. Read the Campaign, its content source, publications, assets, and existing queue. Stop if Brief, script, storyboard, or platform packs disagree on facts.
2. Read [references/platform-contracts.md](references/platform-contracts.md) before drafting or reviewing any platform pack.
3. Classify platforms as required queue targets or optional candidate drafts. Preserve optional drafts in the Campaign, but never let them block a required wave.
4. Generate each platform pack from the same Campaign `sourceRevision`. Reuse facts, author-approved wording and verified media. Follow the source-copy rules below and apply the [小云梦工坊 series rules](references/platform-contracts.md#小云梦工坊-series) to confirmed series releases.
5. Keep GitHub Release as the canonical landing source when selected. Do not claim a tag, version, compatibility result, asset, metric, or publication URL that has not been verified.
6. When QQ-group sharing is requested, generate a short downstream handoff from one canonical destination. Keep it outside `targetPlatforms` and `publicationQueue`; if the destination URL is not yet verified, leave an explicit placeholder and mark the handoff blocked.
7. Validate the full queue in order. A later required wave remains blocked until every platform in each earlier required wave has a recorded canonical publication URL.
8. Return reviewable artifacts and a Studio receipt. Set `requiresApproval: true` only when the owner has not already authorized the exact action. Record optional drafts and share handoffs as such, and identify missing facts, assets, links, or platform-native checks.
9. Apply existing owner authorization. For preparation-only requests, end with a reviewable draft. When the owner explicitly confirms the exact native submission in the conversation, execute it and reconcile Studio afterward if needed; do not ask for duplicate confirmation. Sending group messages requires its own explicit authorization.

## Image-post handoff

For native Weibo or Douyin image posts, read [references/image-post-handoff.md](references/image-post-handoff.md). It covers ordered originals, native topics and AI declarations, single-submit execution, and moderation evidence. Choose the image-post workflow when requested; the video contract does not require converting an image series into a video.

## Bilibili video handoff

For full-video upload preparation and result reconciliation, read [references/bilibili-video-handoff.md](references/bilibili-video-handoff.md). Keep draft upload, archive authorization, native submission, moderation and public publication distinct.

## Source copy and caption edits

For native Weibo video preparation, single-submit publication and result reconciliation, read [references/weibo-video-handoff.md](references/weibo-video-handoff.md). Prefer a verified official connector/CLI capability when it covers the complete action; otherwise use the authorized browser workflow.

- Use the author's finalized script as the wording source. When a caption draws on a recorded introduction or closing, preserve those passages and the author's CTA; do not replace them with a project summary or a new engagement question by default. Use the corrected script, not raw ASR text.
- Adapt paragraph breaks, links and topics first. Rewrite or shorten author-approved passages only when requested or required by a verified platform limit, and show the changed wording in review. Keep project links, production notes and credits separate from the personal narrative.
- For caption-only changes, use Studio's existing edit → save and preview → archive and submit for review flow. Reuse media IDs and hashes; do not invoke cover generation, video rendering or media upload. Preserve old archives and bind the next approval to the changed pack.
- Saving in Studio does not update a native platform draft. Report whether that draft still needs synchronization; never claim a saved caption is published.

## Reuse rules

- For video packs, apply the [production playbook's final promise check](../../../docs/product/video-production-playbook.md#审片与返修先确定影响范围): match the title, cover, body and CTA against the adopted source and evidence actually present in the final video. Narrow unsupported wording or identify missing production evidence; a render receipt alone does not prove an editorial claim. This check joins the existing pack review and adds no approval round. The playbook records the Table-VideoSOP attribution.
- Preserve the fact core, dates, project identity, Agent Skill command, capability boundaries, and non-official disclaimer across every variant.
- Prefer one recording plan, master script, and media source. When the production budget permits, derive a complete 16:9 master and a concise 9:16 master from them instead of creating a second factual narrative.
- Upload watermark-free source exports natively. Reuse an identical export only when its framing, pacing, text safe area, and duration already satisfy both platform contracts; still create and approve a separate publication pack for each platform.
- Reuse the WeChat narrative for Xiaohongshu and Juejin only after rewriting it for visual scanning or technical proof.
- Reuse the X hook for Weibo, but write a self-contained Chinese post and pair it with an approved image or watermark-free demo.
- Reuse an approved Bilibili dynamic image sequence for QQ Zone and WeChat Moments, but rewrite both captions for personal relationship feeds. Do not treat the WeChat Official Account article as a Moments post.
- Write QQ-group copy as a 2–4 sentence personal introduction plus one canonical link and, optionally, one approved image or GIF. Prefer a blog, project, or documentation link for technical groups and a WeChat Official Account article for general-interest groups. Never forward a bare link or paste the full article into chat.
- Write V2EX as a builder retrospective and feedback request, not as a press release.
- Invalidate earlier approvals whenever content, assets, Campaign revision, or source revision changes.

## Boundaries

- Studio owns Campaign state, source revisions, queues, approvals, URLs, metrics, and audit receipts.
- Drive/COS owns binary media and explicitly frozen Campaign archive bundles. Persist only stable asset IDs and integrity hashes in mutable packs and Studio records.
- This Skill owns one bounded preparation run and no durable state.
- Platform credentials are outside this Skill. Never request or store them.
- External publication requires the owner’s explicit final confirmation of the exact result. Confirmation may be in Studio or the current conversation; record its source. Studio approval records and execution leases are durable audit mechanisms, not grounds to ignore an already authorized native submission. Never fabricate a lease or backdate approval to repair an archive.

## Approved automatic publication

Studio's explicit “批准并发布” / “发布到平台” action may start a scoped local Codex execution. Follow its archive ID,
platform and attempt ID exactly. Revalidate the execution immediately before native submission, synchronize the complete
approved caption, and submit at most once. Report moderation, login blocks and uncertain responses as `unknown`; retain
the lock and reconcile the existing native result before any further action. A task's completion is never publication
proof. Write the verified URL through the provided execution endpoint; never approve another archive or widen the task.
