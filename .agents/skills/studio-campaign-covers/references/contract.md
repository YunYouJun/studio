# Studio Campaign Cover Contract

## Preconditions

- Run after target platforms have prepared `PublicationPack` / `publication-preparation` definitions and before human approval.
- Supported Studio-to-generator platform presets:
  - `bilibili` → `bilibili-focus-v1` (`1146 × 717`, 16:9 landscape; also reusable for `weibo` / `x` 16:9 video posts when unified)
  - `douyin` → `douyin-focus-v1` (`1080 × 1440`, 3:4 portrait feed)
  - `xiaohongshu` → `xiaohongshu-focus-v1` (`1242 × 1660`, 3:4 portrait note/video cover)
  - `wechat-channels` → `wechat-channels-focus-v1` (`1080 × 1260`, WeChat Channels portrait/card)
- Never distort aspect ratios across platforms. If a publication pack targets another platform, bind the aspect-matched landscape cover (`1146 × 717`) or an integrity-pinned first-image asset, or return `requires_action`.
- Use the exact Campaign revision as both `expectedRevision` and `receipt.sourceRevision`.

## Generator invocation

Run from the sibling `everything-generator` repository (use `pnpm cover -- ...` or `./node_modules/.bin/tsx scripts/cover-generator.ts ...`):

```bash
# Classic background cover:
pnpm cover -- generate \
  --project-dir /absolute/work/campaign-slug \
  --title '已确认的封面文案' \
  --platform bilibili \
  --background /absolute/input/background.webp

# Daylight product-showcase cover (entity UI + mascot + platform collage + Liquid Glass capsules):
pnpm cover -- generate \
  --project-dir /absolute/work/campaign-slug \
  --platform bilibili \
  --style daylight \
  --accent '#0C916B' \ # or 'platform' for per-platform theme accents
  --title $'主标题第一行\n第二行主视觉' \
  --subtitle '核心行动胶囊文案！' \
  --author '云游君' \
  --duration '02:17' \
  --brand-icon /absolute/input/icon.png \
  --brand-label '产品名 · 副标识' \
  --showcase /absolute/input/screen.png \
  --featured /absolute/input/featured.webp \
  --mascot /absolute/input/mascot.png \
  --collage '/abs/b.png|B站 · 动态|#FB7299;/abs/xhs.png|小红书 · 安利|#FF2442'

pnpm cover -- render-all \
  --project /absolute/work/campaign-slug/cover.json
```

Omit `--font` on `daylight` runs so `everything-generator` uses bundled `Noto Serif SC Variable` (`900`) and `Noto Sans SC Variable` (`600` Semibold) for sharp non-faux-bold weights and `optical-middle` centering. Always read paths and dimensions from `output/manifest.json`.

## Visual QA gate (mandatory before receipt or draft upload)

1. Inspect `cover.png` for all 4 platforms plus `bilibili/preview-sheet.png` via image read tools.
2. Verify `warnings: []` across all `manifest.json` outputs and `audit-report.md`.
3. Verify optical vertical alignment of mixed CJK/Latin strings (`App`, `iOS`, `02:17`) inside Liquid Glass capsules (`prominent` & `regular`) and collage badges.
4. Verify no text clipping near Bilibili bottom stats/duration overlay (`y >= 0.82`) or mobile-space top-right `最新` badge.
5. For `xiaohongshu` covers, verify **zero** external URLs, bare domains, QR codes, contact handles, external platform logos/watermarks, or off-platform CTAs.

### Bilibili native upload covers

- Read the uploader's two cover slots and current size guidance. Prepare separate 4:3 home-recommendation and 16:9 profile files from the same verified artwork. The Bilibili preset's 1146 × 717 render is an artwork source, and centering it in the 4:3 crop can remove the left edge of a title.
- Reflow editable artwork for each canvas when available. For a verified single flattened image, keep its proportions, place the full artwork inside each target canvas, and extend the surrounding background. Check that the headline, brand mark, and main subject clear both the viewport edges and the platform's labels. For an edge-safe pale background, extending the edge is one way to add margin without repainting the art.
- Keep the uploader's ratio-sync control off when the two inputs differ. Activate each ratio's panel before uploading its file, inspect the actual native preview at feed size, and verify both thumbnails again after applying the cover. Record the slot, dimensions, SHA-256 and draft readback for each uploaded file.

## Drive direct-upload adapter

When deploying to Studio cloud storage, upload through Drive's control plane and COS data plane:

1. Create a Drive upload reservation in the server-selected Studio Space.
2. Use the returned exact-key temporary capability to upload bytes directly to COS.
3. Complete the Drive upload so Drive verifies the stored object and returns a stable asset ID and SHA-256.

Neither Studio nor Drive may proxy file bodies or persist temporary credentials. Submit the Campaign import only after every project, manifest, cover, and audit upload completes cleanly. When operating locally without a live Drive endpoint, keep verified SHA-256 manifests (`SHA256SUMS`, `publication-preparation.json`) with `nativePublicationAuthorized: false`.

## Import request

Submit only after project, manifest, covers, and audit reports have durable references:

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

## Atomicity and retry rules

- The Studio endpoint attaches cover assets, replaces prior bindings cleanly while retaining history, invalidates prior approvals, and records one Skill receipt.
- HTTP 409 means Campaign revision/asset state changed: regenerate from a fresh Campaign snapshot without overwriting.
- On validation error, fix local/upload artifacts and resubmit only if the Campaign revision is unchanged.
