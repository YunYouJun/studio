# Platform contracts

## Queue model

- Put required channels in `Campaign.targetPlatforms` and cover them exactly once in `publicationQueue` order.
- Store optional candidate drafts after queued publications. Label them as optional and exclude them from required-wave blockers.
- Bind every pack to the current `Campaign.content.sourceRevision`; regenerate stale packs before approval.

## Channel matrix

| Platform | Primary job | Required pack shape | Reuse and checks |
| --- | --- | --- | --- |
| GitHub Release | Canonical source and conversion endpoint | Verified release title, actual changes, install/use steps, Demo/docs links, compatibility notes, disclaimer | Derive facts from repository and Brief. Fill tag and version only after verification. |
| X | Concise positioning in the Campaign audience's primary language | One standalone first post, optional evidence replies, direct source link | Lead with result, Agent Skill command, and the smallest integration paths. Prefer one language per post; do not duplicate an English post when the intended audience is Chinese and native translation is sufficient. |
| V2EX | Developer feedback | Builder story, current capability list, one technical proof, direct links, specific questions | Prefer 分享创造 for an individual new work. Remove press-release language and inflated claims. |
| Weibo | Low-cost Chinese visual reach | Self-contained short post, image or short watermark-free Demo, direct link, few relevant topics | Reuse the X hook and Xiaohongshu visual, but do not require a thread to understand it. |
| QQ Zone | Personal-feed project update | `dynamic` pack with a self-contained Chinese post, ordered integrity-pinned images or GIF, and a direct project entry | Reuse approved Bilibili dynamic frames. Rewrite the caption as a personal update instead of copying platform copy verbatim. |
| WeChat Moments | Relationship-feed project update | `dynamic` pack with a brief personal caption, ordered integrity-pinned images, and a project entry that can be copied or shared | Reuse the approved dynamic first image and fact core. Avoid article structure, press-release language, and topic stuffing. |
| WeChat Official Account | Complete Chinese narrative | Title, share summary, chronological body, responsibility boundary, Agent Skill guide, project links | Reuse the master narrative and retain enough detail for relationship-based sharing. |
| Xiaohongshu | Visual story and natural search | Searchable title, first-image copy, ordered media, scannable body, topics, interaction CTA | Convert the WeChat facts into short sections and concrete takeaways. Require an integrity-pinned first asset. |
| Juejin | Optional technical long tail | Problem-led title, architecture or integration paths, commands/code, build and visual verification | Rewrite the WeChat article as a technical tutorial. Keep optional until real integration evidence exists. |
| Douyin | Fast vertical proof | First-second hook, 9:16 shot plan, short caption, first-frame copy, safe-zone check | Reuse master beats and voice facts; reframe rather than shrinking 16:9. Show Skill and paths within 8–10 seconds. |
| Bilibili | Visual launch update or complete video explanation | Choose `dynamic` or `video`; dynamic requires ordered integrity-pinned images and a self-contained post, while video requires an explanatory title, full description, chapters/demo cues, cover and pinned comment | Reuse approved 16:9 keyframes for a dynamic; reuse the 16:9 master and full narrative for video. Keep source links and the install command in the post, description or pinned comment. |

## Common approval checklist

1. Verify dates, links, commands, project scope, trademark relationship, and capability claims against the source revision.
2. Confirm the platform title, opening, body structure, CTA, tags, and media plan differ for a reason.
3. Confirm every referenced asset exists in Drive/COS and has the expected SHA-256.
4. Review Studio's simulated platform preview for title length, first-screen density, body structure, tags, CTA, and ordered media. Treat it as a composition check, never as proof of native platform rendering.
5. Confirm later-wave packs remain blocked until earlier-wave publication URLs are recorded.
6. Confirm Studio, not the Skill, holds the final human approval and published receipt. For automatic adapters, approval and the durable `publishing` state must be one Campaign revision; only a canonical URL unlocks the next wave. An indeterminate external response must stop the queue and forbid blind retries.
