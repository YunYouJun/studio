# Platform contracts

## Queue and wave model

- Put required channels in `Campaign.targetPlatforms` and cover them once in `publicationQueue` order. Optional candidate drafts never block required waves.
- A later required wave stays blocked until every platform in earlier required waves has a recorded canonical URL. When `github_release` is targeted or cited by downstream posts, place `github_release` in Wave 1 and schedule citing channels in later waves; independent platforms whose copy does not link to each other may share one wave for staggered `UTC+8` scheduling.

## Default publishing windows (`UTC+8`)

See `PLATFORM_DEFAULT_PUBLISHING_WINDOWS_UTC8` in `packages/core/src/constants.ts`:
- `bilibili`: `17:30–18:30` (secondary `11:30` / weekday `10:00`, schedule `>= 2h` ahead)
- `douyin`: `18:00–20:00` (secondary `12:00–13:00`, schedule `>= 2h` ahead)
- `xiaohongshu`: `20:00–21:30` (secondary `12:00–13:00`)
- `x`: `20:00–22:00` Tue–Thu (secondary `12:00–14:00`)
- Other channels: `09:00–22:00` (avoid `00:00–07:30`); publish `github_release` first when downstream posts link to it.
- If the next golden window is `>= 2.5h` away and native scheduling is supported, schedule for that `UTC+8` window; during `00:00–07:30 UTC+8`, schedule the next daytime/evening window. Scheduled submissions are `scheduled`, never `published`; anchor 24h/7d review to actual `publishedAt`.

## Cross-platform media and copy reuse

- **Video masters**: Reuse 16:9 full long-form (5–10 min) for Bilibili, GitHub, and article embeds. For Douyin (`45–90s` highlight cut) and Xiaohongshu (`3:4` carousel primary, or `30–60s` highlight cut + exact `1242×1656` `3:4` cover), author native full-bleed 9:16 (prefer 2K `1440×2560` export via web creator center) within 3-tier portrait safe zones (`top >= 240px`, upper symmetric `96px` in `y: 240..820`, `lower-mid` `190px` sides in `y: 820..1185`, `lower-safe` `220px` sides in `y: 1185..1330`, caption ceiling `y = 1330` / `bottom >= 430px`) rather than shrinking or 1:1 porting raw long-form cuts. Strip all URLs, bare domains, explicit group names/member counts (mosaic-blur group titles while preserving factual `群友` anecdotes), `交流群`/`粉丝群`/`群聊` high-risk OCR triggers, and off-platform CTA overlays/VO in a dedicated clean export for Xiaohongshu; never delete a throttled Xiaohongshu note directly (switch to `仅自己可见` before republishing a reworked cut).
- **Copy adaptation**: Reuse the WeChat narrative for Xiaohongshu/Juejin only after rewriting for scanning or technical proof; reuse X hook for Weibo; reuse Bilibili dynamic frames for QQ Zone and WeChat Moments with brief personal captions.

## Channel matrix

| Platform | Primary job | Required pack shape | Reuse and links |
| --- | --- | --- | --- |
| `github_release` | Canonical landing source | Verified release title, changes, install/use steps, links | Upstream source for downstream posts citing release URL |
| `x` | Concise primary-language post | Standalone first post or thread, direct source link | Lead with result + source/release link |
| `v2ex` | Developer feedback | Builder story, technical proof, direct links, questions | Prefer `分享创造`; cites repo/release link |
| `weibo` | Chinese visual reach | Self-contained short post, approved media, direct link | Reuse X hook + visual; cites repo/release link |
| `qzone` | Personal-feed update | `dynamic` pack: self-contained Chinese post, ordered media, direct link | Reuse Bilibili dynamic frames |
| `wechat_moments` | Relationship-feed update | `dynamic` pack: brief personal caption, ordered media | Reuse dynamic first image; avoid article structure |
| `wechat_official` | Complete Chinese narrative | Title, summary, chronological body, links | Full context; canonical Chinese article |
| `xiaohongshu` | Visual story & search | `note` (`3:4` carousel) or `video-note` (`30–60s` highlight), searchable title, `coverText`, ordered media, `tags` (bind via native `# 话题` picker, never plain-text `#...`; verify `a.tiptap-topic` nodes before submitting), in-platform `ctaText` | Zero external URLs, bare domains, QR/contact, explicit group names/`交流群`/`群聊` labels (mosaic-blur group names while keeping factual `群友` context), or off-platform CTAs; switch throttled notes to `仅自己可见` instead of deleting |
| `juejin` | Optional technical long tail | Problem-led tutorial, architecture/code, links | Rewrite WeChat article as tutorial; optional |
| `douyin` | Vertical proof / image post | `发布图文` or `45–90s` native 9:16 highlight cut (2K `1440×2560` preferred) with 1s attention hook + 3s core proof, short caption, `3:4` cover | Native full-bleed 3-tier safe-area reframe rather than shrinking 16:9 or raw 5+ min ports; zero URLs, domains, QR codes, or contacts in captions/comments; reuse clean export |
| `bilibili` | Visual launch or explanation | `dynamic` or `video` (title, description, chapters, 4:3+16:9 covers, pinned comment) | Keep source/release links in description; default to a zero-URL pinned comment |
| `wechat_channels` | Optional relationship video reach | Short title, clean caption, collection (`小云梦工坊`), 3:4 + 4:3 covers, optional OA `扩展链接` | Reuse clean video export; zero URLs, QR codes, contacts, or incentivized engagement in captions/comments |

## 小云梦工坊 series

- Use the existing `小云梦工坊` collection when eligible; otherwise include `#小云梦工坊` and the product topic via native pickers.

## Secondary share handoffs (QQ groups)

- Never a `PlatformId`, `targetPlatforms` entry, or `publicationQueue` blocker. Generate only on request, bound to `sourceRevision` and one verified canonical URL (2–4 personal sentences + link).
