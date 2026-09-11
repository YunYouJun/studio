# Bilibili full-video browser handoff

Use for a `bilibili` / `video` pack. This runbook prepares and reconciles an owner-authorized browser publication; it does not grant approval or store account credentials.

## Freeze the publication inputs

- Resolve the current Campaign source and exact final render, not the newest-looking filename. Match the script, chapter times, duration, voice edit, cover and subtitle file to that render.
- Verify video dimensions, audio presence, full decode and SHA-256. Keep render dependencies and a manifest in a frozen media archive; a local ZIP or iCloud copy is **not** an approved Studio Campaign archive or proof of remote sync.
- Bind one `video` and one `cover` asset from Drive, both integrity-pinned, to the publication pack. Keep local paths in ignored preparation receipts, never substitute them for durable Drive IDs.
- Check cover text for stale durations and dates after any re-edit. Regenerate an existing cover through Everything Generator; do not bake a corrected label over the old PNG.
- Rewrite the Bilibili title, description, chapter cues and tags from the same content revision. Read current form limits and declarations from the actual uploader; do not hard-code a category ID or promise distribution effects.
- The owner-selected launch order may differ from an older campaign. Reconcile the explicit target and queue through Studio before archive authorization; do not fabricate previous publication URLs to unlock a wave.

## Upload and submit

1. Open Bilibili's official creator upload page in the authorized browser. Ask the owner to log in only when the session is missing. Do not extract cookies or build an unofficial credential-based uploader.
2. Use the browser's documented file chooser capability with the verified absolute MP4 path. Match the selected filename and wait for visible upload completion. Do not retry merely because progress initially shows zero bytes.
3. Fill title, description, category and tags; inspect and remove irrelevant auto-added tags. Wait for each tag validation to finish and confirm the tag chip before adding the next; rapid Enter sequences can silently lose tags. Select the content declaration that matches the actual production, including generated voices or visuals when applicable. Inspect any crop dialog after uploading the exact cover. The current uploader exposes separate 4:3 recommendation and 16:9 profile covers; review both, enable synchronization when appropriate, and keep the title inside each crop. Saving a source PNG alone does not validate platform cropping.
4. Save and verify a reviewable draft. Uploading bytes, saving a draft, and clicking submit are separate events. Preserve the draft/page and a local preparation receipt if Studio binding or authorization is incomplete.
5. For the normal Studio dispatch path, once the exact Studio archive is authorized, obtain an execution lease with `POST /api/campaigns/:id/publications/bilibili/lease`, then start the handoff:

```json
{
  "confirmation": "publish-approved-bilibili-browser-handoff",
  "expectedRevision": 12,
  "leaseId": "<issued execution lease UUID>"
}
```

Send to `POST /api/campaigns/:id/publications/bilibili/handoff`. Use its title, body, tags and pinned assets; compare them with the prepared draft before submitting. Content or asset changes require reconciliation, not reuse of an old authorization.
If the owner explicitly confirms the reviewed native draft in the conversation and requests archival afterward, that authorizes the submission. Preserve the exact bytes, native edits and confirmation source; use the existing-publication reconciliation flow afterward rather than forging a Studio execution lease.

6. After submission, record the observed native submission result. If processing or moderation is pending, keep the attempt pending and preserve any native identifier as evidence. Never map “上传完成”, “草稿已保存”, “投稿成功” or “审核中” directly to `published`.

## Reconcile rather than retry

- On timeout, refresh or interruption, inspect creator manuscript management and the existing attempt. Do not upload again or click submit again until the previous result is known.
- The Studio dispatch dialog can reopen an in-progress browser attempt for reconciliation without consuming another lease or creating another attempt.
- Only after confirming the intended video is publicly accessible and the account/title match, register `https://www.bilibili.com/video/BV…` and its case-sensitive BV ID through the publication PATCH endpoint when an approved archive exists, or `POST /api/campaigns/:id/publications/bilibili/reconcile` with `confirmation: record-existing-bilibili-publication` for an owner-verified existing video. Both require the current Campaign revision. Reconciliation records a published fact and freezes its pack and asset hashes without granting new publishing permission; then archive that exact version. Creator-center URLs and short links are not canonical receipts.
- If publication was performed externally but Studio writeback failed, retry only the recording step after reading current state. Do not resubmit the video.
- Store reusable mechanics here; episode filenames, hashes, titles, drafts, account IDs and publication URLs belong in Campaign data or ignored receipts. Do not claim a production integration was deployed merely because local tests passed.

## Upload and archival recovery

- Preflight a small upload through the deployed Studio BFF before a long render or bulk upload. A valid Studio session and an invalid upstream Drive credential are different failures; do not ask the owner to repeatedly log in for the latter.
- Compare the deployed credential identifier/version and scope with the known-working service configuration without printing secrets. Credential rotation is incomplete until every consumer deployment uses the replacement and a real upload succeeds.
- Keep reservation, byte transfer, authoritative verification, asset association and archive creation as separate recoverable phases. Reuse the reservation and completion idempotency keys after timeouts; never repeat a finished byte transfer just to retry verification.
- Respect the deployed verification size limit. Do not enable an async-hash flag before a worker and durable result handling exist, or compress an approved master to fit the archive. A trusted maintenance import may use the same Drive application, authorization, quota and repository contracts with bounded COS readback hashing; record that verifier honestly.
- Preserve native manual edits: read back the actual title/description/tags after the owner changes them. A local pack must match the published result, not silently overwrite those edits.
- Record `published` only after checking the public page. A failed archive remains an archival task; it never makes resubmission necessary. Backfilled archives record published facts without backdating an approval.

### Portable archive verification

Treat a ready canonical archive and a ready downloadable ZIP as separate facts. If the asynchronous worker fails, query its exact invocation ID for the exception; a generic `INTERNAL_ERROR` or an empty date-filtered log result is not a diagnosis. Do not silently mark the ZIP ready.

An ETag is an object-version precondition, not a content digest. A multipart copy can change it while SHA-256 remains identical. Store the accepted private object's ETag, never the staging ETag. Repair existing metadata only after owner/space checks, complete authoritative SHA-256 readback and a compare-and-swap update. Retain conditional range reads and normal worker leases; never drop `If-Match` just to make packaging succeed. Verify the generated ZIP's hash and each extracted media hash before declaring a portable archive complete.
