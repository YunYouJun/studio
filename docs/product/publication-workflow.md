# Publication workflow

## Source of truth

Every project update is one campaign. Platform copy is a variant of that campaign, not a separate document tree. Studio stores private drafts and operational state; reusable public methods and sanitized retrospectives are exported to `YunYouJun/docs` only after review.

## Per-platform lifecycle

```text
planned -> ready -> human publish -> published -> 24h review -> 7d review
                    \-> failed / retry
```

- `planned`: the platform is selected but no complete package exists.
- `ready`: title, body, cover, tags, link and checklist are ready for review.
- `published`: the human-confirmed platform URL and timestamp have been recorded.
- `failed`: a rejected upload, moderation problem or incomplete receipt needs attention.

The supported platform set is Bilibili, Douyin, Xiaohongshu and X. Xiaohongshu entered as an owner-approved experiment with an explicit note/video-note pack contract; keep it out of the default selection until two real campaigns confirm the format and metric needs. Future platforms still require either repeated campaign evidence or an explicit owner decision accompanied by a platform contract and tests.

| Platform | Repeatable variant contract |
| --- | --- |
| Bilibili | explanatory title, context-rich description, optional chapter/demo cues |
| Douyin | immediate hook, short spoken or shot structure, concise caption, first-frame copy |
| Xiaohongshu | durable `note` or `video-note` format, natural search title, first-image copy, ordered media plan, scannable body, topics and interaction CTA |
| X | compact build note or thread outline with a direct source link |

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
3. Run `$publish-content` with the campaign JSON. Review the generated pack before using it.
4. POST the skill receipt to `/api/campaigns/:id/receipts`; this records artifacts but does not mark any platform as published.
5. Publish manually, then register the canonical platform URL and native content ID in the publication panel. Studio rejects this transition unless the exact pack, asset hashes and Campaign revision still have an unexpired human approval.
6. Record operational friction through “记录流程问题”. Treat repeated receipts as product backlog evidence.

Campaign-specific drafts and internal observations remain in CloudBase receipts or Drive. Only a sanitized, reusable conclusion should be copied to `YunYouJun/docs`; do not create one documentation file per routine platform post.
