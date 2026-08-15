# Studio planning API contract

## Authentication

- Base URL: `STUDIO_URL`, defaulting to `http://localhost:3000` in the bundled client.
- Bearer token: `STUDIO_AUTOMATION_TOKEN`. The client also accepts `NUXT_STUDIO_AUTOMATION_TOKEN` for local development.
- Server configuration: `NUXT_STUDIO_AUTOMATION_TOKEN` must contain at least 32 characters, and `NUXT_STUDIO_AUTOMATION_USER_ID` must also appear in `NUXT_STUDIO_ALLOWED_USER_IDS`.
- Never expose the bearer token in command output, logs, receipts, or committed files.

## Read planning state

`GET /api/planning`

Returns `projects`, `series`, unordered `candidates`, and the global `queue` in committed order. Every Campaign summary includes its current `revision`; use it as `expectedRevision` for the next mutation.

## Add a candidate

`POST /api/campaigns`

Existing Project:

```json
{
  "kind": "candidate",
  "invocationId": "planning-add-unique-id",
  "project": { "projectId": "project-id" },
  "title": "宣传主题",
  "promotionReason": "为什么值得宣传",
  "targetDate": "2026-09-01",
  "seriesId": "optional-series-id",
  "sourceCampaignId": "optional-same-project-campaign-id"
}
```

New Project and its first Campaign:

```json
{
  "kind": "candidate",
  "invocationId": "planning-add-unique-id",
  "project": {
    "canonicalUrl": "https://example.com/project",
    "title": "项目名称"
  },
  "title": "宣传主题",
  "promotionReason": "为什么值得宣传"
}
```

`targetDate`, `seriesId`, and `sourceCampaignId` are optional. A source Campaign must belong to the same Project.

## Mutate a Campaign

`PATCH /api/campaigns/:campaignId/planning`

Every body requires `action`, `expectedRevision`, and a stable `invocationId` for automation.

- Enqueue at tail: `{ "action": "enqueue", "expectedRevision": 1, "invocationId": "..." }`
- Insert or move before another queued Campaign: add `"beforeCampaignId": "campaign-id"`. Use action `enqueue` for a candidate and `move` for an already queued Campaign.
- Withdraw: `{ "action": "withdraw", ... }`
- Update: `{ "action": "update", "title": "...", "promotionReason": "...", "targetDate": "2026-09-01", ... }`. Send `targetDate: null` to clear it. Include at least one editable field.
- Start: `{ "action": "start", "summary": "verified facts", "nextAction": "one concrete action", "targetPlatforms": ["bilibili"], ... }`
- Archive: `{ "action": "archive", ... }`

Allowed platform IDs are `bilibili`, `douyin`, `github_release`, `juejin`, `v2ex`, `wechat_official`, `weibo`, `xiaohongshu`, and `x`.

Successful mutation responses contain `campaign` and `receipt`; idempotent retries also contain `replayed: true`. A `409` commonly means a stale revision or an invalid state transition: list again, inspect state, and ask before changing the intended operation.
