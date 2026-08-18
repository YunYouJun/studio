# Campaign archive bundles — design

## Architecture

The archive module is a deep module whose external interface hides selection validation, deterministic rendering, version allocation, idempotency, immutable persistence and approval-request creation.

```mermaid
flowchart LR
  UI["Final preview / archive action"] --> AM["Archive module"]
  AM --> CR["Campaign repository"]
  AM --> AR["Archive repository"]
  AM --> DR["Drive adapter"]
  AR --> DB["CloudBase indexes"]
  DR --> COS["Drive-owned COS objects"]
  DL["Portable download"] --> DR
  DL --> ZC["ZIP cache keyed by manifestHash"]
```

### Ownership

- `studio_campaigns`: operational metadata, publication controls and pinned Git content pointers.
- private Git content repository: editable Campaign Markdown, packs, handoffs and Drive asset references.
- `studio_campaign_archives`: immutable archive index and approval/execution state.
- Drive/COS: canonical text artifact, media objects and generated portable ZIP cache.
- `studio_receipts`: only consequential archive, approval, execution and publication events.

## Core model

An archive contains selected `platform` and `handoff` deliverables. Each deliverable descriptor binds an ID, Markdown path, content hash, referenced assets and optional verified destination URL. Assets bind only stable Drive `assetId + sha256` references in the canonical manifest.

`archiveVersion` is presentation identity (`YYYY.MM.DD.N`). `archiveId` is the immutable database identity. `schemaVersion` versions the manifest structure and is not shown as the archive version.

The module computes `inputHash` from canonical selected content, destination URLs and asset hashes. It excludes timestamps, `archiveId`, archive version, Campaign metadata and queue state so identical pending input can be reused.

## State model

Archive status is one of:

- `pending_approval`
- `approved`
- `rejected`
- `superseded`
- `partially_published`
- `published`

Each deliverable tracks approval/execution outcome independently, while the approval decision is recorded once at archive level. Execution leases are separate records with a 30-minute expiry and states `active`, `consumed`, `revoked` or `expired`.

## Module interfaces

```ts
interface CampaignArchiveModule {
  previewCampaignArchive: (input: PreviewInput) => CampaignArchivePlan
  createCampaignArchive: (input: CreateInput) => Promise<CampaignArchiveRecord>
  decideCampaignArchive: (input: DecisionInput) => Promise<CampaignArchiveRecord>
  issueArchiveExecutionLease: (input: LeaseInput) => Promise<ArchiveExecutionLease>
}
```

The repository seam exposes intent-sized operations: list/lookup, allocate the next daily version and atomically create-or-reuse an archive. The CloudBase Adapter implements optimistic conflict detection; the memory Adapter exercises the same interface in tests.

## Consistency

- Archive creation validates `expectedCampaignRevision` and `expectedCommitSha` before persisting.
- Daily version allocation uses the latest Campaign/day sequence; a concurrent identical input re-reads and reuses the winning pending archive, while a different input returns `409` and requires a fresh preview.
- `inputHash` is unique among pending archives for one owner/Campaign.
- Archive and approval request are one document write/transaction; no archive exists without its pending approval state.
- Approving a new archive revokes overlapping unexecuted leases/authorization from older archives.

## Drive and ZIP seam

Canonical archive persistence sends `manifest.json` and Markdown files to Drive. It does not copy media bytes into the canonical artifact. Portable download resolves every manifest asset inside a dedicated Drive asynchronous worker, verifies the hash, writes deterministic paths and caches the ZIP by `portable-zip/v1 + manifestHash`. The worker is invoked only by an explicit user request; there is no timer or cron. Studio never calls COS directly.

## API shape

- `POST /api/campaigns/:id/archives/preview`: validate selection and return deterministic Markdown/manifest summary without persistence.
- `POST /api/campaigns/:id/archives`: create or reuse the pending archive and approval request.
- `POST /api/campaigns/:id/archives/:archiveId/decision`: approve or reject; rejection requires a reason.
- `GET /api/campaigns/:id/archives`: list current plus collapsed history metadata.
- `POST /api/campaigns/:id/archives/:archiveId/leases`: issue a 30-minute execution lease after eligibility checks.

## UI component map

No visual redesign is planned; components use existing Studio tokens.

- `PublicationWorkspace`: composition surface; loads Campaign/archive history.
- `CampaignArchiveDialog`: owns final-preview orchestration and selection state.
- `CampaignArchiveDeliverableList`: props down selected deliverables; emits selection changes.
- `CampaignArchiveManifestSummary`: read-only Markdown, URL and media-hash summary.
- `CampaignArchiveHistory`: current archive first; collapsed rejected/superseded/published entries.

## Migration

The migration is an offline, owner-scoped, write-frozen command with two phases:

1. `migrate:campaign-content` preview/apply: back up input, create one Git commit per Campaign, push, verify and write exact content pointers/publication controls.
2. `cleanup:campaign-drafts` preview/apply: re-verify every Git pointer, then delete only legacy draft documents. Collection/index DDL remains an explicit CloudBase console step after the global count reaches zero.

Both phases require snapshot-bound confirmation tokens and retain their backups/receipts for at least 30 days. No dual-read compatibility path remains after cutover.

## Testing

- Calendar version parsing/allocation across UTC/Shanghai day boundaries.
- Deterministic input and manifest hashes independent of object order.
- Selected deliverables only; verified handoff URL required.
- Stable media references without byte metadata.
- Pending identical archive reuse and rejected-input recreation.
- Overlapping approval authorization revocation and 30-minute lease rules.
- Memory repository optimistic concurrency and daily counter behavior.
- API schema validation and authorization.
