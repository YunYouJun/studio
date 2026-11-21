# Platform contracts

## Queue model

- Put required channels in `Campaign.targetPlatforms` and cover them exactly once in `publicationQueue` order.
- Store optional candidate drafts after queued publications. Label them as optional and exclude them from required-wave blockers.
- Bind every pack to the current `Campaign.content.sourceRevision`; regenerate stale packs before approval.

## Cross-platform media strategy

Keep one approved factual narrative and adapt its presentation to each platform. Different platform packs must not introduce different product claims merely to appear original.

The channel matrix describes packaging defaults, not permission to rewrite author-approved copy. Follow the source-copy rules in the parent Skill.

For video, inspect the existing verified master first. Create another render only when the selected destinations require it:

1. Record one high-quality source set against one master script.
2. Reuse a complete 16:9 master for explanation-led destinations such as Bilibili, GitHub, and long-form article embeds when suitable.
3. When vertical composition is needed, derive a concise 9:16 master from the same source set for destinations such as Douyin and Xiaohongshu. Reframe shots and text for vertical composition; do not treat a center crop as sufficient adaptation.
4. Adapt presentation where needed: cover or first frame, title, paragraph structure and safe areas. Preserve approved narrative and CTA unless an editorial change is requested or a verified limit requires it.
5. Export from the watermark-free source and upload natively per platform. The same rendered file may be reused only after verifying framing, pacing, on-screen text, safe areas, and duration against each target contract.

Record the selected master asset, edit variant, opening hook, cover or first frame, CTA, and target platforms in the Campaign pack. Sharing a media asset never permits sharing one platform's approval or publication receipt with another platform.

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
| Douyin | Visual series or fast vertical proof | Native image post: ordered originals, first-image cover, title, caption, native topics and content declaration. Video: first-second hook, 9:16 shot plan, short caption, first-frame copy and safe-zone check | For image posts, follow [image-post handoff](image-post-handoff.md) and verify current native limits. For video, reuse master beats and voice facts; reframe rather than shrinking 16:9. Show Skill and paths within 8–10 seconds when relevant to the approved narrative. |
| Bilibili | Visual launch update or complete video explanation | Choose `dynamic` or `video`; dynamic requires ordered integrity-pinned images and a self-contained post, while video requires an explanatory title, full description, chapters/demo cues, cover and pinned comment | Reuse approved 16:9 keyframes for a dynamic; reuse the 16:9 master and full narrative for video. Keep source links and the install command in the post, description or pinned comment. |

## 小云梦工坊 series

Apply this default when the Campaign or owner identifies the release as part of 小云梦工坊. Honor any per-platform placement specified by the owner.

1. **Prepare the placement.** On each destination, use the creator account's existing collection named exactly `小云梦工坊` when it accepts the post type. Preserve the product topic already in the approved pack. If there is no eligible same-name collection, add both `#小云梦工坊` and the product topic from the Campaign, such as `#云食册`. Record the collection or topics in the platform pack before approval. Creating a collection requires an explicit request.
2. **Set native metadata.** Select the collection in the original post editor when available. For topic-based placement, use the platform's topic picker or supported hashtag syntax, and check that the editor recognized both topics. Replace any existing plain-text copy of either hashtag with its native form so each appears once. If native topics are unavailable, record the platform limitation.
3. **Verify after publishing.** Open the exact published item. Confirm its membership in the saved collection or verify both topics through the platform's native topic links or controls. Record the verified public URL and observed placement in the publication receipt. Mark moderation as pending and recheck the same item. Make any authorized correction on the original, and use the latest verified URL if editing creates a new version.

## Secondary share handoffs

QQ-group promotion is a downstream share handoff, not a public publication target:

- Do not add it to `PlatformId`, `Campaign.targetPlatforms`, `publicationQueue`, or the required-wave completion check. A group message has no stable public publication URL.
- Generate it only when the Campaign requests group distribution. Bind the copy to the current `sourceRevision` and to one destination: prefer a blog, project, or documentation URL for technical groups, and a WeChat Official Account article for general-interest groups.
- Produce 2–4 short personal sentences that answer what changed, why the group may care, and what feedback or action is wanted. Append exactly one canonical link; optionally attach one approved image or GIF.
- Never emit only a bare forwarded card, duplicate a full article, invent a group endorsement, or imply that the message has already been sent.
- If no destination URL has been verified, keep a visible `{{canonical_url}}` placeholder and report the handoff as blocked rather than substituting a guessed URL.
- Keep one default group draft. Generate separate technical/general-interest variants only when the intended audiences materially differ.

## Common approval checklist

1. Verify dates, links, commands, project scope, trademark relationship, and capability claims against the source revision.
2. Confirm the platform title, opening, body structure, CTA, tags, and media plan differ for a reason.
3. Confirm every referenced asset exists in Drive/COS and has the expected SHA-256.
4. Review Studio's simulated platform preview for title length, first-screen density, body structure, tags, CTA, and ordered media. Treat it as a composition check, never as proof of native platform rendering.
5. Confirm later-wave packs remain blocked until earlier-wave publication URLs are recorded.
6. Confirm Studio, not the Skill, holds the final human approval and published receipt. For automatic adapters, approval and the durable `publishing` state must be one Campaign revision; only a canonical URL unlocks the next wave. An indeterminate external response must stop the queue and forbid blind retries.
7. For a QQ-group handoff, confirm the destination URL is canonical, the introduction is understandable without opening it, and the copy has not been treated as a queue publication.
