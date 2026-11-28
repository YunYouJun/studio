# Git content workspaces (Superseded / Retired)

> [!NOTE]
> **Status: Retired.** Studio no longer uses a separate `studio-content` Git repository or GitHub App for Campaign workspace storage. Creative authoring lives in Feishu (`docs/product/creative-notes.md`), and adopted immutable Campaign workspace snapshots are stored in CloudBase (`studio_campaign_workspaces`) via [cloud-sync.md](./cloud-sync.md). Historical `studio_campaign_archives` records retain their original `contentRef` (`provider: 'git'`) read-only.

## Decision

Campaign production workspaces are local-first and Git-native. A local checkout is the working copy; one dedicated private `studio-content` repository and its protected `main` branch store adopted production text and its history. CloudBase remains a thin control plane, and Drive/COS remains the binary/immutable artifact plane.

Each script/storyboard has one declared authoring source. For Feishu-authored content, narrative edits go to the Feishu master and are adopted one way into Git; the pinned commit is the exact input to one production run. A Campaign explicitly authored in Git may edit its Git master, with Feishu serving as navigation/discussion only. Do not maintain two editable masters of the same text or infer a handover from access failure. Authoring ownership changes only after the selected content is transferred and read back successfully; see [single authoring source](../product/creative-notes.md#单一编辑来源). This is currently an execution convention, not an enforced cross-system editing lock.

This makes the domain boundary simpler even though GitHub adds an infrastructure dependency: Markdown, multi-file atomic changes, diff, history, rollback, offline work and pull/push reuse Git; approval, execution and searchable workflow state stay in the database where atomic control updates matter.

## Repository layout

```text
studio.json
.gitignore                 # .studio/
campaigns/<campaignId>/
  campaign.json            # schema, source metadata, handoffs, pack metadata
  assets.json              # stable Drive assetId/hash references only
  brief.md
  script.md
  storyboard.md
  platforms/<platform>.md
.studio/                    # local connection/cache state; never committed
```

The repository must not contain credentials, signed URLs, approvals, leases, dispatch attempts, publication results, metrics or media binaries. Do not use Git LFS for this boundary; media continues through Drive's COS data plane.

## Revision and writes

- Each Studio checkpoint changes one Campaign directory and creates one Conventional Commit.
- `contentRef` stores `repository`, `branch`, directory `path`, `commitSha` and subtree `treeSha`.
- A write supplies the expected subtree hash. Unrelated Campaign commits do not conflict; a changed subtree returns `409`.
- The GitHub adapter creates blobs/tree/commit and updates the ref with `force: false`, so multi-file writes are one commit.
- Local changes are saved locally first. GitHub is updated only by explicit push/checkpoint; keystrokes do not become remote commits.
- A Git commit can succeed before the CloudBase CAS. Such an orphan is retained for reconciliation; Studio never rewrites Git history to simulate a cross-system transaction.

## Pull and external edits

Studio may fetch on focus and automatically fast-forward only when the checkout is clean, not ahead and not diverged. It never automatically merges, rebases, stashes or force-pushes. A GitHub push webhook validates HMAC and delivery ID, then accelerates Campaign pointer reconciliation. Webhooks are not authoritative: read and approval paths still compare the live branch head because failed deliveries are not guaranteed to replay.

External commits must decode and validate the complete Campaign workspace before they become visible through the control pointer. Invalid files leave the previous revision active and surface an actionable error.

## Authentication and onboarding

Production uses a private GitHub App installed only on the selected private repository with Contents read/write and Metadata read. It does not request Administration or Workflows. The default onboarding is:

1. create a private `studio-content` repository in GitHub's UI;
2. install/select it for the Studio GitHub App;
3. connect Studio to that existing repository.

This avoids broad OAuth `repo` scope or persistent repository Administration permission. A personal-account repository cannot be safely auto-created by an installation token, so one-click creation is intentionally not part of the default flow.

## Approval boundary

Git owns editable history, not immutable approval evidence. Before approval, Studio reads the exact pinned commit, resolves selected pack/handoff files and stable asset hashes, and uploads the existing deterministic archive artifact through Drive. The archive index stores the same `contentRef`. Publishing is authorized only from the approved archive/lease, never from a floating branch.

## Failure rules

- Dirty local checkout: stop and ask the operator to commit/discard explicitly.
- Remote behind and clean: fast-forward is allowed.
- Ahead/diverged: stop; no automatic conflict resolution.
- Invalid external commit: keep the previous DB pointer.
- Webhook loss: reconcile on read/before approval.
- Git success + DB CAS failure: retain the orphan commit and retry/reconcile.
- Unpushed local commit: editing remains available, approval is blocked until canonical remote verification.
