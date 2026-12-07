# Publish Content Contracts

## Campaign input

Required fields:

```json
{
  "id": "studio-launch",
  "revision": 3,
  "title": "Studio creator operations launch",
  "projectUrl": "https://github.com/YunYouJun/studio",
  "summary": "Verified content facts",
  "targetPlatforms": ["bilibili", "douyin", "wechat_official", "xiaohongshu", "x"],
  "authorNarrative": {
    "source": "user_confirmed",
    "originalText": "The creator's verbatim private draft.",
    "preserve": ["The project was revived with AI."],
    "editorialIntent": "Keep the personal, reflective tone."
  },
  "assets": [
    {
      "assetId": "drive_asset_id",
      "provider": "drive",
      "sha256": "64 lowercase or uppercase hexadecimal characters"
    }
  ]
}
```

The script only requires `id`, `revision`, and `title`; the other fields guide draft generation and fact checks.

`authorNarrative` is optional. When present, `source` must be `user_confirmed`, `originalText` must remain verbatim in the private Campaign artifact, and `preserve` identifies wording or meaning that adaptations may compress but not contradict. The receipt builder emits `Author narrative SHA-256` without copying the private text into the receipt.

## Pack input

```json
{
  "invocationId": "publish-content-studio-launch-r3-20260803t120000z",
  "summary": "Prepared Bilibili, Douyin, Xiaohongshu, and X drafts from campaign revision 3",
  "status": "requires_action",
  "requiresApproval": true,
  "retryable": false,
  "warnings": [],
  "artifacts": [
    { "kind": "copy", "platform": "bilibili", "ref": ".studio/publish/studio-launch/2026-08-03/bilibili.md" },
    { "kind": "copy", "platform": "douyin", "ref": ".studio/publish/studio-launch/2026-08-03/douyin.md" },
    { "kind": "copy", "platform": "xiaohongshu", "ref": ".studio/publish/studio-launch/2026-08-03/xiaohongshu.md" },
    { "kind": "copy", "platform": "x", "ref": ".studio/publish/studio-launch/2026-08-03/x.md" }
  ],
  "outputs": [
    {
      "platform": "bilibili",
      "label": "Bilibili publish pack",
      "value": ".studio/publish/studio-launch/2026-08-03/bilibili.md"
    },
    {
      "platform": "douyin",
      "label": "Douyin publish pack",
      "value": ".studio/publish/studio-launch/2026-08-03/douyin.md"
    },
    {
      "platform": "xiaohongshu",
      "label": "Xiaohongshu publish pack",
      "value": ".studio/publish/studio-launch/2026-08-03/xiaohongshu.md"
    },
    {
      "platform": "x",
      "label": "X publish pack",
      "value": ".studio/publish/studio-launch/2026-08-03/x.md"
    }
  ]
}
```

Allowed receipt statuses are `failed`, `requires_action`, and `succeeded`. Draft packs should normally use `requires_action` and `requiresApproval: true`.
The receipt builder always emits `requiresApproval: true`, even if a pack attempts to disable it.
When Campaign input includes `targetPlatforms`, a complete non-retryable run must have exactly one output and one `copy` artifact carrying each matching `platform`. Supported values come from Studio Core's `PLATFORM_IDS`. The builder validates coverage and removes the helper `platform` field from display outputs. Failed or partial runs may omit targets only when they include warnings plus retry guidance.

## Studio receipt payload

`build-receipt.mjs` emits:

```json
{
  "campaignId": "studio-launch",
  "invocationId": "publish-content-studio-launch-r3-20260803t120000z",
  "skillId": "publish-content",
  "summary": "Prepared Bilibili and Douyin drafts from campaign revision 3",
  "status": "requires_action",
  "requiresApproval": true,
  "retryable": false,
  "warnings": [],
  "artifacts": [
    {
      "kind": "copy",
      "platform": "xiaohongshu",
      "ref": ".studio/publish/studio-launch/2026-08-03/xiaohongshu.md"
    }
  ],
  "outputs": [
    {
      "label": "Campaign revision",
      "value": "3"
    }
  ]
}
```

Submit this object as JSON to `POST /api/campaigns/<campaign-id>/receipts`. The authenticated Studio session supplies owner identity; never add user IDs or credentials to the payload.

## Platform pack checklist

Every platform draft must make the following reviewable:

- verified fact core and source URL;
- title or hook candidates;
- body, caption, or thread outline;
- cover/first-frame copy;
- suggested tags;
- public CTA link (or in-platform search/interaction CTA on zero-URL platforms: Xiaohongshu, Douyin, and WeChat Channels; on Bilibili keep URLs in the video description and default to a zero-URL pinned comment);
- stable Drive asset IDs, never expiring signed URLs;
- claims or fields still requiring user confirmation;
- final manual publish checklist.

Each platform draft must also include a compact source ledger classifying claims as `author-confirmed`, `repository-verified`, or `editorial-inference`. Editorial inferences must not appear as unqualified factual claims.

For Xiaohongshu, the ordered media plan is part of the reviewable pack: the first stable asset reference is the intended cover, and the draft must explicitly choose `note` or `video-note`. See [`xiaohongshu-pack.md`](xiaohongshu-pack.md).

## Studio publication-pack mapping

After the creator selects a final draft, map it to the existing prepared-pack endpoint:

```text
PUT /api/campaigns/<campaign-id>/publications/<platform>/pack
```

```json
{
  "expectedRevision": 3,
  "title": "The selected title",
  "body": "The selected body or caption",
  "summary": "What the reviewer must verify",
  "format": "note",
  "coverText": "Exact cover or first-image copy",
  "ctaText": "Which workflow should I share next?",
  "ctaUrl": "https://public.example/project",
  "tags": ["topic"],
  "assetIds": ["drive-cover-first", "drive-detail-second"],
  "artifactRef": ".studio/publish/studio-launch/2026-08-03/xiaohongshu.md"
}
```

For Xiaohongshu, `format`, `coverText`, `ctaText`, at least one topic in `tags`, and at least one ordered `assetIds` entry are mandatory. The first asset is the intended cover or first frame. Every ID must already be attached to the Campaign with an immutable SHA-256. The endpoint increments the Campaign revision, so a multi-platform run must reload the Campaign and use the new revision before persisting the next pack. Preparing a pack never approves or publishes it.
