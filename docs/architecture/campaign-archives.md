# Campaign archive bundles

## Decision

Studio separates mutable working copy from immutable approval artifacts.

- Ordinary “保存草稿 / 快速编辑” replaces current Markdown and does not create edit or notification receipts.
- “最终预览并归档” freezes only selected platform/handoff deliverables, their canonical URLs and their Drive `assetId + sha256` references.
- The archive is the persistent content approval object. Automatic execution uses a separate 30-minute authorization.
- CloudBase owns operational indexes and approval/publication state. Drive owns canonical archive files, binary media and portable ZIP cache. Studio never handles COS credentials directly.

## Identity

Every archive has three distinct version concepts:

- `archiveId`: immutable internal identity.
- `archiveVersion`: visible version and ZIP filename version, always `YYYY.MM.DD.N` in `Asia/Shanghai`; `N` increments per Campaign/day.
- `schemaVersion`: internal manifest format version; never shown as the archive version.

Example portable filename: `campaign-ak-ui-x-b-7d62a034-2026.08.17.2.zip`.

## Persistence

### `studio_campaigns`

Operational Campaign metadata remains queryable in CloudBase. The completed cutover removed the legacy embedded `content`, `publications` and `assets` fields; current working copy data lives only in `studio_campaign_drafts`.

### `studio_campaign_drafts`

Exactly one mutable document per owner/Campaign:

```ts
interface CampaignDraftRecord {
  campaignId: string
  draftRevision: number
  source?: CampaignContentSource
  publications: Publication[]
  handoffs: CampaignShareHandoffDraft[]
  assets: AssetReference[]
  updatedAt: string
}
```

Core frontmatter is controlled by Studio forms; optional platform extensions live under `extra`. This collection is not a history table.

### `studio_campaign_archives`

One immutable index record per archive. It stores identity, status, Drive bundle reference, manifest/input hashes and per-deliverable content/asset hashes required to enforce the publication gate. It does not duplicate Markdown or media bytes.

Identical input reuses an existing `pending_approval` archive. A rejected archive does not block creating the same input again. Editing an archived deliverable creates a new archive with `supersedesArchiveId`; old published deliverables stay bound to their original archive.

### `studio_receipts`

Ordinary edit, publication-pack-prepared and notification receipts are no longer produced. Approval, publication, URL, failure and indeterminate-result evidence remains durable. Archive records themselves are the authoritative archive/approval history.

## Canonical artifact and portable ZIP

The archive creation path stores a compact canonical Drive artifact containing `manifest.json` plus the selected Markdown files. The manifest contains stable media references only:

```text
manifest.json
platforms/<platform>.md
handoffs/<handoff>.md
assets: [{ assetId, sha256, kind, label }]
```

Studio calculates the exact expected bytes/hash during final preview. After the browser uploads through Drive, the server obtains a fresh Drive download capability, reads the bytes back and rejects any mismatch before writing the archive index.

Portable download is a separate, user-triggered operation:

1. load the immutable canonical artifact;
2. resolve every referenced media object through Drive;
3. verify each SHA-256;
4. stream a deterministic ZIP with `README.md`, `canonical.archive.json`, manifest, platform/handoff Markdown and `assets/<assetId>/<filename>`;
5. cache it by `portable-zip/v1 + manifestHash` in `drive_generated_artifacts`;
6. return a fresh Drive download capability after Studio polling observes `ready`.

The Drive worker is an asynchronous-execution SCF invoked only after the creator clicks download or retry. It has a two-hour application deadline, a 2 GiB source/ZIP cap, one global concurrent execution and no timer. Missing objects or hash mismatches abort the multipart upload and produce no partial bundle.

The first release does not import ZIPs.

## Approval and execution

- One decision approves or rejects the entire selected archive; rejection requires a reason.
- Archive content approval does not expire.
- Queue or Campaign metadata changes do not invalidate content approval.
- A platform publish/URL write is allowed only when the current pack hash and asset hashes exactly match a deliverable in an approved archive.
- Automatic execution uses a persisted, single-deliverable 30-minute lease. Each execution consumes exactly one lease. A known failure may issue a new lease for unchanged archived content; an unknown result stops retry until reconciled.
- Approving a newer archive revokes older unexecuted authorization for overlapping deliverables by eligibility calculation; it does not erase the old content approval record.

Campaign completion depends only on `targetPlatforms`. Optional platforms and handoffs do not block completion. Skipping a deliverable requires a reason; a required platform must first be removed from `targetPlatforms`.

## Retention and history

- Approved and published archives: retain indefinitely.
- Superseded, unapproved archives: eligible for deletion after 30 days.
- UI: show the current archive first and collapse rejected, superseded and published history.
- Cleanup is manual and requires a second confirmation. Drive asynchronously deletes only the canonical and cached ZIP objects; shared original media remains. Studio then replaces the full archive index with a minimal tombstone.

## Migration safety

The cutover is a one-time maintenance operation, not a permanent dual-read implementation.

1. Run the migration planner in dry-run mode.
2. Validate Campaign identities and generated one-document drafts.
3. Back up Campaigns, drafts and consequential receipts/URL/publication records.
4. Keep the complete backup, including ordinary receipts accepted for permanent deletion, for 30 days.
5. Apply only with an explicit confirmation token.
6. Verify counts/hashes before deleting legacy embedded draft fields and classified receipts.

The snapshot-bound cutover has been applied and verified. Later resource additions (execution leases and Drive generated artifacts) use a separate resource diff and confirmation token.
