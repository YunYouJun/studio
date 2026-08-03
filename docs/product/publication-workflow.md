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

The initial platform set is Bilibili, Douyin and X. Add another platform only after at least two campaigns reveal a repeatable variant format or metric need.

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
