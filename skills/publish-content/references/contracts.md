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
  "targetPlatforms": ["bilibili", "douyin"],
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

## Pack input

```json
{
  "summary": "Prepared Bilibili and Douyin drafts from campaign revision 3",
  "status": "requires_action",
  "requiresApproval": true,
  "outputs": [
    {
      "label": "Bilibili publish pack",
      "value": ".studio/publish/studio-launch/2026-08-03/bilibili.md"
    },
    {
      "label": "Douyin publish pack",
      "value": ".studio/publish/studio-launch/2026-08-03/douyin.md"
    }
  ]
}
```

Allowed receipt statuses are `failed`, `requires_action`, and `succeeded`. Draft packs should normally use `requires_action` and `requiresApproval: true`.
The receipt builder always emits `requiresApproval: true`, even if a pack attempts to disable it.

## Studio receipt payload

`build-receipt.mjs` emits:

```json
{
  "skillId": "publish-content",
  "summary": "Prepared Bilibili and Douyin drafts from campaign revision 3",
  "status": "requires_action",
  "requiresApproval": true,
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
- public CTA link;
- stable Drive asset IDs, never expiring signed URLs;
- claims or fields still requiring user confirmation;
- final manual publish checklist.
