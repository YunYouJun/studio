# Implementation plan

- [x] 1. Capture confirmed product rules
  - Record mutable draft, archive identity, selection, approval, execution and retention requirements.
  - Record the `YYYY.MM.DD.N` display/ZIP version decision separately from `schemaVersion`.
  - _Requirements: R1–R8_

- [x] 2. Implement deterministic archive planning
  - Add final archive/deliverable/asset types.
  - Implement Shanghai calendar version helpers and stable input hashing.
  - Render only selected platform and handoff Markdown.
  - _Requirements: R2–R5_

- [x] 3. Add archive persistence seam
  - Add memory and CloudBase Adapters for immutable archive indexes and daily version allocation.
  - Implement atomic create-or-reuse semantics at the repository interface.
  - _Requirements: R2, R5, R6_

- [x] 4. Add archive preview and mutation endpoints
  - Validate selection, destination URLs, revisions and approval decisions.
  - Keep archive creation closed until the Drive archive Adapter is configured.
  - _Requirements: R3–R6_

- [x] 5. Integrate approval and execution authorization
  - Bind approval to archive/manifest identity.
  - Add rejection reason, supersession and 30-minute execution leases.
  - _Requirements: R5–R7_

- [x] 6. Prepare the one-time migration planner
  - Add a deterministic dry-run planner and classify retained/deleted receipts explicitly.
  - Require backup completion and a confirmation token before apply mode.
  - Do not execute apply mode in this task.
  - _Requirements: R8_

- [x] 7. Verify the implementation
  - Run unit tests, typecheck, lint and build.
  - Run CloudBase semantic review and document any runtime/deployment gap.
  - _Requirements: R1–R8_

- [x] 8. Add Drive-cached portable ZIP download
  - Resolve and hash-check media through Drive, assemble the full ZIP and cache it by `manifestHash`.
  - Drive owns an on-demand generated-artifact record and asynchronous worker; Studio only requests, polls and downloads.
  - _Requirement: R4_

- [x] 9. Execute the production cutover
  - Provision/verify the two collections, run the reviewed migration in apply mode and deploy.
  - Production collections and indexes were provisioned, the snapshot-bound migration was applied and the post-migration preview reported zero deletion candidates.
  - The draft/archive cutover was applied from its snapshot-bound backup. Later lease and generated-artifact resources remain gated by their own reviewed production diff.
  - _Requirement: R8_
