# Campaign archive bundles — requirements

## Problem and scope

Studio currently mixes mutable campaign copy, approval state and publication history in one Campaign document. The new flow treats the current copy as an explicitly saved Markdown draft and treats an archive as the immutable approval artifact. Each selected deliverable has one Markdown file; media is pinned by stable Drive asset ID and SHA-256.

This specification covers archive preview, creation, approval identity, execution authorization, retention and the one-time migration boundary. Production resource changes remain separately approval-gated.

## User stories

1. As a creator, I want to edit and explicitly save the current draft without generating audit history.
2. As an approver, I want one final preview of the exact selected deliverables, URLs, media hashes and manifest summary before approving them together.
3. As an operator, I want approval to remain valid while queue metadata changes, while changed deliverables require a new archive.
4. As a creator, I want a portable ZIP named with the same unambiguous version shown in Studio.
5. As a maintainer, I want the database to retain operational indexes while Drive/COS owns immutable artifacts and cached portable ZIPs.

## Acceptance criteria

### R1 — mutable draft

- When the creator selects “保存草稿”, Studio shall replace the single current draft using optimistic concurrency.
- When a draft is saved, Studio shall not create ordinary edit or notification receipts.
- The draft shall use Markdown bodies with form-controlled core frontmatter and an extensible `extra` map.

### R2 — archive identity and version

- When Studio creates an archive, it shall assign an immutable internal `archiveId` and a display version in `YYYY.MM.DD.N` format using `Asia/Shanghai`.
- The counter `N` shall increment per Campaign and calendar day.
- The archive display version and portable ZIP filename version shall be identical.
- The manifest shall retain an independent internal `schemaVersion`.

### R3 — archive selection and preview

- When the creator opens final preview, Studio shall show the selected platform Markdown, selected handoff Markdown, verified destination URLs, referenced media hashes and manifest summary.
- When an archive is created, Studio shall include only explicitly selected eligible deliverables.
- When a handoff is selected, Studio shall require a verified canonical destination URL.
- When no eligible deliverable is selected, Studio shall reject archive creation.

### R4 — immutable artifact

- When an archive is created, Studio shall persist canonical Markdown, manifest and media references as an immutable Drive-owned artifact.
- The canonical manifest shall contain only stable media references (`assetId`, `sha256`, kind and label), never expiring signed URLs.
- When a portable ZIP is requested, Studio shall resolve media through Drive, verify SHA-256, assemble the complete ZIP and cache it by `manifestHash`.
- The first release shall not import archive ZIPs.

### R5 — idempotency and supersession

- When identical archive input already has a pending non-rejected archive, Studio shall return that archive instead of allocating another version.
- When a creator modifies an archived deliverable, Studio shall create a new archive with `supersedesArchiveId`; it shall never mutate the old archive.
- When a new archive is approved, Studio shall revoke older unexecuted authorization for the same deliverable.
- A published deliverable shall remain bound to its original archive even if other deliverables move to a newer archive.

### R6 — approval and execution

- Archive creation and its approval request shall be committed atomically.
- One approval decision shall cover all selected deliverables in the archive.
- Rejection shall require a reason.
- Content approval shall persist without a time expiry; an automatic publication execution shall require a separate 30-minute lease.
- When a known adapter failure occurs without content change, Studio may issue a new execution lease for the same approved archive.
- When an adapter result is unknown, Studio shall stop automatic retry until reconciled.
- Queue and Campaign metadata changes shall not invalidate content approval; Studio shall recalculate only execution eligibility.

### R7 — completion and retention

- Campaign completion shall depend only on `targetPlatforms`; optional platforms and handoffs shall not block completion.
- A deliverable may be skipped only with a required reason; a required target shall be removed from `targetPlatforms` before the Campaign can complete.
- Approved or published archives shall be retained indefinitely.
- Superseded, unapproved archives shall be eligible for deletion after 30 days.
- History UI shall emphasize the current archive and collapse rejected, superseded and published history.

### R8 — migration safety

- The migration shall run as a one-time maintenance operation, not a long-lived dual-read flow.
- Before applying migration, the tool shall back up Campaigns, drafts and consequential publication records.
- The backup shall include Campaigns, existing drafts and all receipts, including ordinary receipts selected for deletion.
- Only ordinary edit and notification receipts may be deleted; approval, publication, failure and URL records shall be retained.
- The migration command shall default to dry-run and require an explicit apply confirmation token.

## Non-goals

- Direct COS credential or signed-URL handling in Studio.
- Per-save draft history.
- Platform-by-platform approval decisions inside one archive.
- ZIP import in the first release.
- Automatic cron-based ZIP generation or cleanup.
