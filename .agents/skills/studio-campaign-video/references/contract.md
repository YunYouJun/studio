# Studio Campaign Video Contract

## Preconditions

- Run after the Campaign script and storyboard are frozen for the current `sourceRevision` and any human/AI recording Takes have been explicitly selected.
- Use one request per Campaign revision. A request is a local execution envelope, not durable Campaign state.
- Keep requests and render outputs in ignored local workspaces until Drive/COS accepts the binaries.
- Use the repository-local `$hyperframes` entry point for composition or render work. This Skill adds Studio-specific gates; it does not replace HyperFrames creative or CLI guidance.

## Request

Create a JSON file whose `project` is absolute or relative to the request file:

```json
{
  "schemaVersion": 1,
  "campaignId": "ak-ui-ai-2019-ui-7d27bff2",
  "sourceRevision": 2,
  "project": "videos/xiaoyun-dream-workshop-01-ak-ui",
  "allowSilent": false,
  "durationToleranceMs": 1000,
  "targets": [
    {
      "id": "bilibili-master",
      "platform": "bilibili",
      "aspectRatio": "16:9",
      "path": "renders/bilibili-master.mp4",
      "width": 1920,
      "height": 1080,
      "durationTargetMs": 90000
    },
    {
      "id": "douyin-master",
      "platform": "douyin",
      "aspectRatio": "9:16",
      "path": "renders/douyin-master.mp4",
      "width": 1080,
      "height": 1920,
      "durationTargetMs": 60000
    }
  ]
}
```

`durationTargetMs` may be omitted only when that target intentionally matches the storyboard duration. `allowSilent` must be explicit for a genuinely silent Campaign; it must not be used to bypass an accidentally muted narration track.

## Commands and exit codes

Run from `.agents/skills/studio-campaign-video`:

```bash
node scripts/studio-video.mjs inspect --request /absolute/path/request.json
node scripts/studio-video.mjs verify --request /absolute/path/request.json
```

- Exit `0`: the local phase is ready.
- Exit `2`: valid input with blocking findings; inspect the JSON `issues` array.
- Exit `1`: malformed request, missing runtime dependency, or unexpected execution error.

`inspect` compares storyboard duration and intent with the HyperFrames timeline, captions, active audio sources, local audio-generation metadata, source revisions, and mute state. `verify` repeats inspection, then uses `ffprobe` to validate every requested render and calculates SHA-256 from the local bytes.

## Preview and render gate

1. Resolve every blocking inspection issue.
2. Run the project's declared HyperFrames check command.
3. Follow `$hyperframes` guidance to capture representative snapshots for the opening, every major cut, text-heavy frames, and closing frame.
4. Inspect 16:9 and 9:16 independently for crop, subtitle safe area, pacing, and visual continuity.
5. Ask for human preview confirmation before final rendering when composition or editorial timing changed.
6. Verify the exact rendered bytes; never verify a proxy and upload a different file.

## Drive/COS handoff

The verification output contains `artifacts` and an `uploadHandoff`. For each item, the authorized adapter must:

1. reserve an upload in the server-selected Studio Space;
2. upload the exact verified bytes through the returned temporary capability;
3. complete the upload so Drive verifies the object and returns a stable asset ID and SHA-256;
4. compare Drive's SHA-256 with the local verification result.

Do not accept caller-selected buckets, object keys, tenants, or regions. Do not persist temporary credentials or signed URLs. If the adapter is absent, keep `uploadHandoff.state` as `awaiting-drive-assets` and return `requires_action`.

## Studio receipt draft

After every upload succeeds, prepare a generic receipt for:

```text
POST /api/campaigns/:campaignId/receipts
```

Use:

- `skillId: "studio-campaign-video"`;
- a stable `invocationId` bound to the Campaign and source revision;
- `requiresApproval: true`;
- Drive asset IDs and matching SHA-256 values in `artifacts`/`outputs`;
- warnings from inspection and verification;
- `status: "requires_action"` until the owner has reviewed the final files.

The generic receipt is an audit record. It does not bind a video preview to Campaign content, invalidate approvals, select a Take, or publish a platform pack. Any content-source update remains a separate revision-checked Studio action after review.

## Atomicity and retry rules

- Do not submit a complete finalization receipt when any requested target is missing or invalid.
- A revision conflict requires a fresh inspection and, when inputs changed, a fresh render.
- A failed upload may be retried with the same verified local bytes; re-run verification if the file changed.
- Preserve successful local renders for diagnosis, but never treat them as durable assets before Drive/COS completion.
