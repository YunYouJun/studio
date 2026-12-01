---
name: studio-campaign-covers
description: Generate and import approval-gated multi-platform cover assets for a YunYouJun Studio Campaign by orchestrating the sibling everything-generator cover CLI, Drive/COS asset storage, and Studio's versioned receipt endpoint. Use after target platform publication packs are prepared and before human approval, or when an existing Campaign cover project needs to be regenerated or opened for manual fine-tuning.
---

# Studio Campaign Covers

Turn prepared publication packs into integrity-pinned cover assets without moving rendering or durable Campaign state into the Skill.

## Creative notes

For a new cover direction, consult [the creator's video style](../../../DESIGN.md), [video production playbook](../../../docs/product/video-production-playbook.md), and the Campaign Brief's adopted scope. Candidate style samples are references, not cover approvals. Preserve the product's own brand and the prepared pack's exact wording; select and validate the actual platform cover through the existing generator workflow.

Feishu moodboards and notes can supply creative context, but the prepared platform pack owns the final cover wording. Adopt requested title changes into the pack before generating covers; resolve production media through Drive/COS or verified local campaign assets instead of treating an unverified note attachment as an integrity-pinned asset.

When working from online notes, read [creative notes handoff](../../../docs/product/creative-notes.md) for link placement and adoption boundaries. If access fails, report it and use supplied text or the existing confirmed source only within the requested scope; do not claim the latest note was read.

## Visual & generator craft standards

- **Prefer entity assets over flat AI raster backdrops** for software/product campaigns (`--style daylight`):
  - Official product/app icon rasterized faithfully from source artwork (`--brand-icon`) + concise frosted pill label (`--brand-label`).
  - Real app/UI screenshot inside hardware bezel (`--showcase` + `--showcase-frame phone`).
  - Character mascot or signature 3D/clay artwork cleanly keyed without rough fringe (`--mascot`, `--featured`).
  - Up to 4 scrubbed/anonymized social proof or scene collage cards (`--collage "PATH|平台 · 中性词|#RRGGBB;..."`) with platform-colored tinted header pills. Keep platform-neutral labels (`动态`, `安利`, `推荐`, `分享`) rather than volatile counts unless confirmed evergreen.
- **Typography & Liquid Glass parity**:
  - For `daylight`, omit static `--font` overrides so `everything-generator` uses bundled variable fonts (`Noto Serif SC Variable` `900` editorial serif headline + `Noto Sans SC Variable` `600` Semibold labels, zero faux-bolding).
  - Subtitle CTAs and floating brand pills use iOS 26 Liquid Glass (`glass-capsule` `prominent` / `regular`) and `optical-middle` glyph-box centering so mixed CJK + Latin (`App` descenders) align cleanly.
  - Accent choice: default to the product's signature hex (`--accent #RRGGBB`) for brand coherence, or pass `--accent platform` when per-platform theme colors are requested (WCAG contrast protection handles dark vs white ink automatically).
- If reusable visual capability is missing in `everything-generator`, upgrade `everything-generator`'s shared canvas engine and `cover-generator` Skill directly (maintaining Node CLI + browser Canvas 2D parity + `vitest`/`eslint`/`nuxt typecheck`) rather than gluing ad-hoc one-off bitmap hacks.

## Workflow

1. Read the Campaign and its target publications. Continue only for prepared packs; use `coverText` as the exact headline when present, otherwise use the platform pack title.
2. Read [references/contract.md](references/contract.md) before constructing a receipt or calling the Studio import endpoint.
3. Locate the sibling `everything-generator` repository and its `cover-generator` Skill / CLI contract.
4. Resolve verified local PNG/JPEG/WebP inputs (background or `daylight` showcase assets) through an authorized Drive/COS adapter or verified Campaign pack workspace. Never discover credentials, invent asset IDs, or persist tokens.
5. Create or update one `cover.json` and run `render-all` across all enabled presets (`bilibili`, `douyin`, `xiaohongshu`, `wechat-channels`).
6. Visually inspect EVERY generated `cover.png`, Bilibili `preview-sheet.png` (5-scene overlays + mobile `最新` badge), `audit-report.md`, and `output/manifest.json`:
   - Check optical vertical alignment & stroke weight inside Liquid Glass capsules and collage badges.
   - Check contrast on both full-size renders and small feed cards (`~360px`), and ensure left/bottom safe zones clear Bilibili's stats/duration chrome.
   - For `xiaohongshu` covers, verify **zero** external URLs, bare domains, QR codes, contact handles, external platform logos/watermarks, or off-platform CTAs (`搜官网`/`去官网`/`置顶链接`/`简介链接`).
   - Stop for human judgment if text shortening alters meaning or essential content is cropped.
   - For Bilibili video drafts, prepare and check the two native upload covers independently. The generator's landscape preview cannot validate the uploader's 4:3 home and 16:9 profile crops. Follow the [native cover procedure](references/contract.md#bilibili-native-upload-covers) before marking the draft ready.
7. Calculate SHA-256 checksums for every uploaded/local deliverable (`SHA256SUMS`, `publication-preparation.json`).
8. If an authorized Drive/Studio receipt endpoint is active for this Campaign, upload the package and submit the versioned receipt only when every referenced upload succeeded and `expectedRevision` still matches. Otherwise store verified local artifacts awaiting human review & Codex draft preparation (`nativePublicationAuthorized: false`).
9. Report clickable `file://` paths, dimensions, SHA-256 verification status, audit warnings (`warnings: []`), and any remaining human decision.

## Failure behavior

- If no upload adapter is available, return `requires_action` / prepared local status with absolute paths. Do not fabricate a successful Studio receipt.
- For platforms outside the 4 fixed generator presets (`weibo`, `x`, `bilibili` horizontal cross-posts), bind the matching `16:9` landscape cover (`bilibili` preset) or separately prepared asset in the publication pack when appropriate — never stretch a portrait cover to landscape.
- If the Campaign revision changed, do not retry automatically; regenerate from the updated publication packs.
- Never publish or approve content autonomously.
