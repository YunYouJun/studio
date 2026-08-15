# Publication workflow

## Source of truth

Every project update is one campaign. Platform copy is a variant of that campaign, not a separate document tree. Studio stores private drafts and operational state; reusable public methods and sanitized retrospectives are exported to `YunYouJun/docs` only after review.

## Per-platform lifecycle

```text
planned -> ready -> approved -> human publish -> published -> 24h review -> 7d review
                    \-> failed / retry
```

- `planned`: the platform is selected but no complete package exists.
- `ready`: title, body, cover, tags, link and checklist are ready for review.
- `approved`: the owner approved the exact pack, source revision and asset hashes for a short validity window.
- `published`: the human-confirmed platform URL and timestamp have been recorded.
- `failed`: a rejected upload, moderation problem or incomplete receipt needs attention.

The supported platform set is GitHub Release, X, V2EX, Weibo, WeChat Official Account, Xiaohongshu, Juejin, Douyin and Bilibili. Required platforms live in `targetPlatforms` and are covered exactly once by `publicationQueue`; optional candidate drafts may be stored after queued publications without blocking a required wave. Future platforms still require either repeated campaign evidence or an explicit owner decision accompanied by a platform contract and tests.

| Platform | Repeatable variant contract |
| --- | --- |
| GitHub Release | verified release facts, install/use steps, Demo/docs links, compatibility notes and disclaimer |
| X | compact English build note or thread outline with a direct source link |
| V2EX | authentic builder retrospective, current technical proof, direct links and specific feedback questions |
| Weibo | self-contained Chinese short post, approved visual or short Demo, direct link and limited topics |
| WeChat Official Account | full Chinese narrative, share summary, responsibility boundary, Agent Skill guide and project links |
| Xiaohongshu | durable `note` or `video-note` format, natural search title, first-image copy, ordered media plan, scannable body, topics and interaction CTA |
| Juejin | problem-led technical article with commands, integration paths, build results and visual verification; optional until evidence is complete |
| Douyin | immediate hook, short spoken or shot structure, concise caption, first-frame copy |
| Bilibili | durable `dynamic` or `video` format; a dynamic stores ordered image references, while video keeps its cover, description and chapter cues |

## Studio interface

- `Brief / 脚本 / 分镜 / 视频预览 / 平台包` are five views of one content source, not separate projects.
- The Platform Pack view shows each channel's task, reuse source and pre-publication check beside its draft.
- `WAVE NN` marks a required channel. `OPTIONAL / 候选渠道` marks a stored draft that does not block the main queue.
- The publication workspace only allows approval when the exact pack is current, required earlier waves are published, asset hashes match and the owner explicitly selects the platform.
- Any content, media, Campaign revision or source revision change invalidates earlier approvals.

## Publication receipt

A successful manual publication records:

```json
{
  "campaignId": "smap-launch",
  "platform": "douyin",
  "status": "published",
  "url": "https://platform.example/item",
  "publishedAt": "2026-08-03T20:00:00+08:00",
  "approvedBy": "yunyoujun",
  "sourceRevision": 3
}
```

No skill may mark content as published without a platform URL or a platform-native content ID. Publishing credentials should not be added until the manual approval and receipt audit trail are durable.

## Current Studio loop

1. Create the campaign from a real project URL and write one concrete next action.
2. Advance one stage at a time in the control panel. The server checks the campaign revision before accepting the change.
3. Run `$studio-campaign-distribution` with the Campaign snapshot. Review its required waves and optional drafts before recording the receipt.
4. POST the skill receipt to `/api/campaigns/:id/receipts`; this records artifacts but does not mark any platform as published.
5. Publish manually, then register the canonical platform URL and native content ID in the publication panel. Studio rejects this transition unless the exact pack, asset hashes and Campaign revision still have an unexpired human approval.
6. Record operational friction through “记录流程问题”. Treat repeated receipts as product backlog evidence.

Campaign-specific drafts and internal observations remain in CloudBase receipts or Drive. Only a sanitized, reusable conclusion should be copied to `YunYouJun/docs`; do not create one documentation file per routine platform post.
