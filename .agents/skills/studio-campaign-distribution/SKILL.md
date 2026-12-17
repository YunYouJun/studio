---
name: studio-campaign-distribution
description: Prepare source-revision-bound, platform-tailored publication packs, UTC+8 publishing windows, downstream QQ-group share copy, and release waves across Studio platforms. Use when adapting one Campaign source into channel-specific drafts, deciding required vs optional channels, scheduling release waves, or planning cross-platform content reuse.
---

# Studio Campaign Distribution

Turn one adopted `sourceRevision` into platform-native packs and release waves while keeping durable state and final approval in Studio.

## Workflow

1. Read [references/platform-contracts.md](references/platform-contracts.md) for wave dependencies, `UTC+8` publishing defaults, cross-platform reuse, the channel matrix, `小云梦工坊` series rules, and QQ-group share boundaries.
2. Read the Campaign, adopted content source, publications, assets, and `publicationQueue`. If Brief, script, storyboard, or packs disagree on facts, never fabricate or silently reconcile them—complete any unblocked independent checks or packs and report the exact factual conflict and what remains blocked.
3. Classify platforms as `required` (`targetPlatforms` / `publicationQueue`) or `optional` candidate drafts; optional drafts never block a required wave. Once upstream canonical URLs (such as `github_release`) are recorded, independent platforms may share a wave for staggered `UTC+8` scheduling.
4. Bind every plan/pack to the Campaign `sourceRevision`, set `requiresApproval: true` unless the exact native action is already owner-authorized, never mutate the input snapshot, and never fabricate published URLs.
5. Enforce platform anti-diversion & link hygiene (`getXiaohongshuAntiDiversionViolations` in `packages/core`) plus cross-platform format/duration hierarchy & Xiaohongshu anti-silent-throttling rules:
   - **Format & duration hierarchy**: `bilibili` takes the `16:9` full long-form master (5–10 min); `douyin` takes a `45–90s` high-pace native `9:16` highlight cut (**1s audio/visual attention hook + 3s core proof**, native 2K `1440×2560` preferred); `xiaohongshu` prioritizes a `3:4` info-carousel note or `30–60s` high-pace native `9:16` highlight cut + exact `3:4` (`1242×1656`) cover (avoid 1:1 porting raw 5+ min Bilibili long-form videos, and upload via web creator center).
   - **Xiaohongshu**: zero external URLs, bare domains, QR codes, contact handles, explicit group names/member counts, `交流群`/`粉丝群`/`群聊` labels, or off-platform CTAs (`搜官网`/`去官网`/`置顶链接`/`简介链接`/`私信领链接`) in copy, cover, video frames, subtitles, voiceover, or comments (require a dedicated clean video export when needed). Keep factual `群友` anecdotes where truthful, while mosaic-blurring group names and member counts in visual UI frames. Never delete a zero-feed/throttled note directly (harms account weight); switch it to `仅自己可见` before republishing a reworked cut.
   - **Douyin & WeChat Channels**: zero external URLs, bare domains, QR codes, contact handles, or off-platform redirect wording in captions or comments; reuse the clean video export when available.
   - **Bilibili**: put GitHub/docs links and install commands in the description (`简介`), and default to a zero-URL pinned comment (avoiding `源码`/`下载`/`自取`/`群` + URL triggers; verify incognito if pinning a link).
6. **Verification**: Before delivering or recording a receipt, verify every pack passes `getXiaohongshuAntiDiversionViolations` (run `pnpm exec vitest run packages/core/src/publications.test.ts` when code or rules changed), binds the current `sourceRevision`, sets `requiresApproval: true` unless owner-authorized, contains zero fabricated URLs, and satisfies channel format/hygiene contracts; report checks run and any partial blockers.
