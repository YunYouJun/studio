# Studio Campaign Cover Contract

## Preconditions

- Run after every requested platform has a prepared `PublicationPack` and before human approval.
- The currently supported Studio-to-generator platform mapping is `bilibili -> bilibili` and `douyin -> douyin`.
- Stop with `requires_action` for every platform except `bilibili` and `douyin` until Everything Generator has an explicit preset. Never substitute another platform ratio. A non-video publication pack may instead bind an already prepared, integrity-pinned cover or first-image asset and continue through Studio's manual approval flow without invoking this Skill.
- Use the exact Campaign revision as both `expectedRevision` and `receipt.sourceRevision`.

## Generator invocation

Run from the sibling `everything-generator` repository:

```bash
pnpm cover -- generate \
  --project-dir /absolute/work/campaign-slug \
  --title '已确认的封面文案' \
  --platform bilibili \
  --background /absolute/input/background.webp

pnpm cover -- render-all \
  --project /absolute/work/campaign-slug/cover.json
```

Use the paths and dimensions from `output/manifest.json`; do not reconstruct them from conventions.

## Drive direct-upload adapter

Upload through Drive's control plane and COS data plane. For every file, the adapter must:

1. create a Drive upload reservation in the server-selected Studio Space;
2. use the returned exact-key temporary capability to upload bytes directly to COS;
3. complete the Drive upload so Drive verifies the stored object and returns a stable asset ID and SHA-256.

Neither Studio nor Drive may proxy the file body. Do not accept caller-selected Bucket, Region, tenant prefix, or
object key, and do not persist temporary credentials or signed URLs. Submit the Campaign import only after every
project, manifest, cover, and audit upload is complete. If no production Drive upload adapter is available, return
`requires_action` with local paths as required by the parent Skill.

## Import request

Submit only after the project, manifest, covers, and audit reports have durable references:

```text
POST /api/campaigns/:campaignId/covers/import
```

```json
{
  "expectedRevision": 3,
  "receipt": {
    "schemaVersion": 1,
    "kind": "campaign-cover-generation",
    "campaignId": "studio-launch",
    "sourceRevision": 3,
    "generator": {
      "id": "everything-generator/cover-generator",
      "version": "cover-document-v2"
    },
    "projectRef": "https://drive.example/covers/studio-launch/cover.json",
    "manifestRef": "https://drive.example/covers/studio-launch/manifest.json",
    "outputs": [
      {
        "platform": "bilibili",
        "asset": {
          "assetId": "drive-studio-launch-bilibili-cover",
          "kind": "cover",
          "label": "Studio launch · Bilibili cover",
          "provider": "drive",
          "sha256": "64-lowercase-hex-characters"
        },
        "auditRef": "https://drive.example/covers/studio-launch/bilibili/audit-report.md",
        "height": 717,
        "templateId": "bilibili-focus-v1",
        "width": 1146
      }
    ],
    "warnings": []
  }
}
```

`projectRef`, `manifestRef`, and `auditRef` may use an internal durable reference, but automatic browser loading of `projectRef` requires an HTTP(S) URL that permits the Everything Generator origin to read it. Otherwise tell the user to download and manually import `cover.json`.

## Atomicity and retry rules

- The Studio endpoint attaches all cover assets, replaces prior cover bindings in matching publication packs while retaining historical Campaign assets, invalidates prior approvals, and writes one Skill receipt. Reuse the existing project reference to edit and regenerate; reimport with new asset IDs and hashes against the same exact source revision.
- HTTP 409 means the Campaign revision or asset set changed. Regenerate from a fresh Campaign snapshot; do not overwrite.
- A validation error means the receipt is not importable. Fix the local/upload result and resubmit the same revision only if the Campaign is unchanged.
