---
name: studio-campaign-distribution
description: Prepare source-revision-bound, platform-tailored publication packs, downstream QQ-group share copy, and release waves for YunYouJun Studio Campaigns across GitHub Release, X, V2EX, Weibo, QQ Zone, WeChat Moments, WeChat Official Account, Xiaohongshu, Juejin, Douyin, and Bilibili. Use when adapting one Campaign source into channel-specific drafts, deciding required versus optional channels, reviewing content reuse, preparing an approval-gated publication queue, or reconciling an explicitly owner-authorized native publication.
---

# Studio Campaign Distribution

Turn one approved fact core into platform-native drafts while keeping durable state and final authority in Studio.

## Workflow

1. Read the Campaign, its content source, publications, assets, and existing queue. Stop if Brief, script, storyboard, or platform packs disagree on facts.
2. Read [references/platform-contracts.md](references/platform-contracts.md) before drafting or reviewing any platform pack.
3. Classify platforms as required queue targets or optional candidate drafts. Preserve optional drafts in the Campaign, but never let them block a required wave.
4. Generate each platform pack from the same Campaign `sourceRevision`. Reuse facts and approved media; rewrite the hook, structure, evidence, CTA, and media plan for the platform contract.
5. Keep GitHub Release as the canonical landing source when selected. Do not claim a tag, version, compatibility result, asset, metric, or publication URL that has not been verified.
6. When QQ-group sharing is requested, generate a short downstream handoff from one canonical destination. Keep it outside `targetPlatforms` and `publicationQueue`; if the destination URL is not yet verified, leave an explicit placeholder and mark the handoff blocked.
7. Validate the full queue in order. A later required wave remains blocked until every platform in each earlier required wave has a recorded canonical publication URL.
8. Return reviewable artifacts and a Studio receipt. Set `requiresApproval: true` only when the owner has not already authorized the exact action. Record optional drafts and share handoffs as such, and identify missing facts, assets, links, or platform-native checks.
9. Apply existing owner authorization. For preparation-only requests, end with a reviewable draft. When the owner explicitly confirms the exact native submission in the conversation, execute it and reconcile Studio afterward if needed; do not ask for duplicate confirmation. Sending group messages requires its own explicit authorization.

## Bilibili video handoff

For full-video upload preparation and result reconciliation, read [references/bilibili-video-handoff.md](references/bilibili-video-handoff.md). Keep draft upload, archive authorization, native submission, moderation and public publication distinct.

## Reuse rules

- Preserve the fact core, dates, project identity, Agent Skill command, capability boundaries, and non-official disclaimer across every variant.
- Prefer one recording plan, master script, and media source. When the production budget permits, derive a complete 16:9 master and a concise 9:16 master from them instead of creating a second factual narrative.
- Use roughly 70% shared facts, footage, and voiceover with 30% platform-native packaging as a planning heuristic, not a validation quota. Adapt the opening hook, cover or first frame, duration, title, caption structure, CTA, and safe area where they materially affect the channel experience.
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
