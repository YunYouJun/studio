# Platform contracts

## Queue and wave model

- Put required channels in `Campaign.targetPlatforms` and cover them exactly once in `publicationQueue` order. Store optional candidate drafts after queued publications and exclude them from required-wave blockers.
- Bind every pack to the current `Campaign.content.sourceRevision`; regenerate stale packs and invalidate prior approvals whenever content, assets, Campaign revision, or source revision changes.
- A later required wave remains blocked until every platform in each earlier required wave has a recorded canonical URL. Once upstream canonical URLs (such as GitHub Release) are recorded, platforms whose copy does not link to each other may share one wave for same-day staggered native scheduling without blocking one another.

## Default publishing windows and native scheduling (UTC+8)

Use **Beijing Time (`UTC+8`)** as the single default timezone across all channels.

| Platform | Golden window (`UTC+8`) | Secondary / off-peak | Native schedule & cadence notes |
| --- | --- | --- | --- |
| Bilibili | `17:30–18:30` | `11:30` or weekday `10:00` | Upload/schedule ≥ 2h ahead (up to 15d) to clear review and 1–3h cold-start before `20:00–23:00` peak; Fri evening–weekend strongest. |
| Douyin | `18:00–20:00` | `12:00–13:00` | Native schedule ≥ 2h ahead (up to 14d); steady all week; avoid `00:00–07:30`. |
| Xiaohongshu | `20:00–21:30` | `12:00–13:00` | Native schedule when creator uploader supports it (typically ≥ 2h ahead); otherwise save draft for manual release; weekend slightly stronger. |
| X (Twitter) | `20:00–22:00` (Tue–Thu) | `12:00–14:00` | Overlaps CN evening, EU afternoon, and US `07:00–10:00 ET`. Override to Tue–Thu `09:00–12:00 ET` only when a Campaign explicitly targets an English/overseas-only audience. Web Schedule supports single posts only; for Threads, put the link in post 1 or publish live in-window for first-30-min replies. |
| Other channels | `09:00–22:00` | Avoid `00:00–07:30` | Publish GitHub Release first when downstream posts link to it; time Weibo/WeChat OA/V2EX/Juejin/Moments/QQ Zone within daytime or evening active hours. |

**Scheduling and calibration rules:**
- **Schedule vs immediate**: If the next golden window is ≥ 2.5 hours away and the platform/format supports native scheduling, default to **platform-native scheduled publishing** (`scheduledAt` in `UTC+8`, confirmed by the owner with the pack). If already inside a window (or native scheduling is unavailable, e.g. X Thread or account restriction), publish immediately upon owner confirmation or save a draft for manual release. During `00:00–07:30 UTC+8`, default to scheduling the next daytime/evening window unless explicitly told otherwise.
- **State boundary**: A scheduled submission (`scheduled`) is **not** `published`. Verify the live public page and record the canonical URL after go-live.
- **Review calibration**: Anchor Studio's 24h / 7d review tasks to actual public `publishedAt`, never upload or schedule time. After ~4 weeks of steady releases, recalibrate this table against each creator center's follower-activity chart and Studio 24h metrics.

## Cross-platform media and copy reuse

Keep one approved factual narrative (dates, project identity, Agent Skill command, boundaries, disclaimer) and adapt presentation rather than inventing differing product claims.

- **Video masters**: Record one source set against one master script. Reuse the 16:9 master for Bilibili, GitHub, and article embeds; derive a reframed 9:16 master (never a blind center crop) for Douyin and Xiaohongshu when requested. Upload watermark-free exports natively; sharing bytes never shares approvals or publication receipts. When a master video contains an external URL/domain overlay, QR code, or off-platform CTA voiceover/subtitle (e.g., ending card or browser bar), Xiaohongshu must receive a dedicated clean export with all URLs, QR codes, and off-platform CTAs removed—and **Douyin / WeChat Channels should also reuse that clean export** when available to reduce visual OCR/QR diversion risk.
- **Copy adaptation**: Reuse the WeChat narrative for Xiaohongshu and Juejin only after rewriting for visual scanning or technical proof (and for Xiaohongshu, stripping all external URLs, bare domains, contact handles, and off-platform CTAs from copy and comments). Reuse the X hook for Weibo as a self-contained Chinese post. Reuse approved Bilibili dynamic frames for QQ Zone and WeChat Moments with personal-feed captions (never paste a full article into Moments). Write V2EX as a builder retrospective and feedback request, never a press release.

## Channel matrix

| Platform | Primary job | Required pack shape | Reuse and checks |
| --- | --- | --- | --- |
| GitHub Release | Canonical landing source | Verified release title, real changes, install/use steps, Demo/docs links, compatibility, disclaimer | Derive facts from repo/Brief; fill tag/version only after verification. |
| X | Concise primary-language positioning | Standalone first post, optional evidence replies, direct source link | Lead with result, Agent Skill command, and smallest integration path; one language per post. See [native handoff](native-handoff.md#x-twitter). |
| V2EX | Developer feedback | Builder story, capability list, technical proof, direct links, specific questions | Prefer `分享创造` for individual works; strip press-release language. |
| Weibo | Chinese visual reach | Self-contained short post, approved image or watermark-free Demo, direct link, limited topics | Reuse X hook and Xiaohongshu visual without requiring a thread. See [native handoff](native-handoff.md#weibo). |
| QQ Zone | Personal-feed update | `dynamic` pack: self-contained Chinese post, ordered integrity-pinned images/GIF, direct link | Reuse Bilibili dynamic frames with personal wording. |
| WeChat Moments | Relationship-feed update | `dynamic` pack: brief personal caption, ordered integrity-pinned images, copyable/shareable entry | Reuse dynamic first image; avoid article structure and topic stuffing. |
| WeChat Official Account | Complete Chinese narrative | Title, share summary, chronological body, boundary, Agent Skill guide, links | Retain full context for relationship-based sharing. |
| Xiaohongshu | Visual story & search | Searchable title, first-image copy, ordered media, scannable body, topics, CTA | Pin first asset hash; check cover crop and native scheduling; verify title, body, cover, video frames/subtitles/VO, and comments contain zero external URLs, domains, contact info, or off-platform CTAs. See [native handoff](native-handoff.md#xiaohongshu). |
| Juejin | Optional technical long tail | Problem-led title, architecture/integration paths, commands/code, build & visual verification | Rewrite WeChat article as tutorial; keep optional until integration evidence exists. |
| Douyin | Visual series or vertical proof | Image post (`发布图文`) or 9:16 video with 1s hook, shot plan, short caption, first-frame copy, safe zones | Reframe 9:16 rather than shrinking 16:9; never put external URLs, bare domains, QR codes, contact handles, or off-platform redirect wording in captions or comments, and reuse the clean video export when available. See [native handoff](native-handoff.md#douyin). |
| Bilibili | Visual launch or full explanation | `dynamic` (ordered pinned images) or `video` (title, full description, chapters/Demo cues, 4:3+16:9 covers, pinned comment) | Reuse 16:9 master; put full GitHub/docs links and install commands in the description, and default to a zero-URL pinned comment (avoiding `源码`/`下载`/`自取`/`群` + URL triggers; verify incognito visibility if pinning a link). See [native handoff](native-handoff.md#bilibili). |
| WeChat Channels | Optional relationship/social video reach | Short title, clean caption, collection (`小云梦工坊`), 3:4 + 4:3 covers, optional same-entity OA `扩展链接` | Reuse clean video export when available; never paste external URLs, QR codes, contact handles, or incentivized-engagement wording in captions or comments. See [native handoff](native-handoff.md#wechat-channels). |

## 小云梦工坊 series

Apply when the Campaign or owner identifies the release as part of `小云梦工坊` (honor explicit owner overrides):

1. **Prepare the placement**: Use the existing collection named `小云梦工坊` when eligible; otherwise include both `#小云梦工坊` and the Campaign product topic (e.g. `#云食册`) in the pack before approval. Creating a new collection requires an explicit request.
2. **Set native metadata**: Select the collection in the native editor when offered; for topics, use the native topic picker/syntax, verify both topics are recognized, and remove duplicate plain-text hashtags. Record any platform limitation.
3. **Verify after publishing**: Open the published item, confirm collection membership or both native topic links, and record placement in the receipt while moderation resolves. Edit the original only when authorized and update the canonical URL if a new version is created.

## Secondary share handoffs (QQ groups)

QQ-group promotion is a downstream handoff, never a `PlatformId`, `targetPlatforms` entry, or `publicationQueue` blocker. Generate only when requested, bound to `sourceRevision` and one verified destination (blog/project/docs for technical groups; WeChat OA article for general groups): write 2–4 personal sentences covering what changed, why it matters, and what feedback is wanted, plus one canonical link (and optionally one approved image/GIF). Keep `{{canonical_url}}` and mark blocked if unverified; never paste full articles, send a bare link, or imply it was already sent.

## Pre-approval checklist

1. Verify dates, links, commands, upstream npm/GitHub/store release versions, scope, trademark relationship, and claims against `sourceRevision`.
2. Confirm title, opening, body, CTA, tags, media plan, and recommended `scheduledAt` (`UTC+8`) fit each target platform.
3. Confirm every referenced asset exists in Drive/COS with matching SHA-256.
4. Inspect Studio's simulated preview for title length, first-screen density, tags, CTA, and media order (composition check only, not proof of native rendering).
5. Confirm later waves stay blocked until earlier-wave canonical URLs are recorded.
6. Confirm Studio holds final approval and receipts; indeterminate external responses stop the queue and forbid blind retries.
7. Verify anti-diversion compliance: Xiaohongshu zero URLs/domains/QR codes/contact info/off-platform CTAs across every surface (including video frames/subtitles/audio); Douyin and WeChat Channels zero external URLs/bare domains/QR codes/contact handles in captions and comments (preferring the clean video export when available); Bilibili links placed in description with a zero-URL pinned comment avoiding `源码`/`下载`/`自取`/`群` + URL triggers (or incognito-verified if pinning a link).
8. For QQ-group handoffs, confirm a canonical URL, self-contained intro, and exclusion from queue completion.
