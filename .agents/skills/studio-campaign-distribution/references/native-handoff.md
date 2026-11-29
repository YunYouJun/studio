# Native handoff and scheduled submission

Unified runbook for native browser uploads, official connectors, scheduled submissions, and Studio reconciliation. Keep Campaign source, approval, and durable state rules in [SKILL.md](../SKILL.md) and [platform-contracts.md](platform-contracts.md).

## Common native workflow

1. **Freeze inputs**: Resolve the exact Campaign `sourceRevision`, final render or ordered watermark-free originals, cover, subtitle, and SHA-256 hashes (not just the newest filename). Bind durable Drive asset IDs in Studio; keep local manifests, UTF-8 caption files, and evidence in ignored storage outside Git, and never store credentials or binaries in the Skill. Remove stale duration or date badges by regenerating covers via Everything Generator rather than painting over old PNGs.
2. **Account and upload**: Verify the displayed destination account before uploading (re-read after any login-state change; ask the user to log in if missing; never scrape cookies, replay undocumented requests, or bypass site-safety blocks). If opening an uploader spawns a new tab, switch to it instead of re-clicking. Pass verified absolute file paths in declared order through the browser's file-chooser API, then wait for explicit upload completion and inspect thumbnails/order (a selected filename is not upload completion).
3. **Fill, read back, and schedule**: Enter the approved title and full caption, then read the rendered editor back (if a rich-text editor appended text, clear it via supported UI actions and re-enter once). Add topics via native pickers when available (pasted `#` text alone is not a native topic), set truthful content/AI declarations, pick requested collections ([小云梦工坊 series](platform-contracts.md#小云梦工坊-series)), inspect cover crops, and set **native scheduled time (`scheduledAt`, `UTC+8`)** when scheduling. Preserve any owner manual edits by reading back final values rather than overwriting them.
4. **Single submit and authorization**: Keep byte upload, draft saving, scheduled submission, and public release distinct. Stop at a verified draft for preparation-only requests. Honor an existing explicit owner confirmation once without asking twice. A timeout, disabled button, or route change is an uncertain result—inspect the management list and existing attempt before acting, and never blind-retry.
5. **Status boundary and reconciliation**: Record local observations (`uploaded`, `submitted`, `scheduled`, `processing`, `reviewing`, `published`, `failed`, `unknown`) separately from Studio lifecycle enums. **Saved drafts, `uploaded`, `scheduled` (`定时发布`), `审核中`, `视频发布中`, `将在转码后发布`, and `作品未见异常` never equal `published`.** Record `published` only after verifying the live public page and canonical URL. Reconcile Studio without fabricating a Campaign, `sourceRevision`, execution lease, or approval; a failed archive never requires resubmission.

Example local evidence for a scheduled or pending item:

```json
{"platform":"bilibili","account":"<verified>","state":"scheduled","scheduledAt":"2026-12-01T18:00:00+08:00","nativeEvidence":"定时发布已设置","submissionAttempted":true,"publicUrl":null,"authorization":"explicit owner message"}
```

## Platform-specific deltas

### Bilibili

- **Covers & tags**: Upload and verify independent 4:3 recommendation and 16:9 profile covers per the [native cover procedure](../../studio-campaign-covers/references/contract.md#bilibili-native-upload-covers). Prune irrelevant auto-added tags, and wait for each tag chip's validation before adding the next (rapid Enter drops tags).
- **Native scheduling**: Prefer creator-center native scheduling (typically `2h` to `15d` ahead) targeting `17:30–18:30 UTC+8`.
- **Studio endpoints & canonical URL**:
  - Issue lease: `POST /api/campaigns/:id/publications/bilibili/lease`
  - Start handoff: `POST /api/campaigns/:id/publications/bilibili/handoff` with `{"confirmation":"publish-approved-bilibili-browser-handoff","expectedRevision":<rev>,"leaseId":"<uuid>"}`
  - Reconcile an owner-verified existing video: `POST /api/campaigns/:id/publications/bilibili/reconcile` with `confirmation: "record-existing-bilibili-publication"`
  - Record only the live canonical `https://www.bilibili.com/video/BV…` URL and case-sensitive BV ID (never creator-center or short links). Drive/COS multipart ETag and portable ZIP recovery live in [publication-workflow.md](../../../../docs/product/publication-workflow.md#portable-archive-integrity).

### Douyin

- **Image posts (`发布图文`)**: Observed creator-form constraints (2026-10-03; recheck live UI): separate title ≤ 20 characters, ≤ 5 native topics, `3:4` or `4:3` images recommended; verify both first image and listing cover separately while preserving approved caption meaning if topics are trimmed.
- **Native scheduling**: Creator center supports native scheduling for video and image posts (typically `2h` to `14d` ahead); target `18:00–20:00 UTC+8`.

### Xiaohongshu

- Verify first-image cover crop and searchable title in native preview. Use creator-center native scheduling when available for the current account and post type (typically ≥ 2h ahead, targeting `20:00–21:30` or `12:00–13:00 UTC+8`); otherwise save a verified draft and note the manual release window.

### Weibo

- **Official CLI vs browser**: Prefer the official Weibo CLI/connector ([quickstart](https://open.weibo.com/cli/quickstart)) only after confirming complete coverage via `doctor` and `commands list --available`; never install, buy credits, or migrate mid-submission just to check. Otherwise use the native browser composer.
- **Form & collections**: Image posts use `#话题#` and `内容由AI生成` when applicable. For videos, if the uploader lacks a collection picker, add the published item afterward via `视频管理 → 合集 → 添加视频` and verify membership. Check native schedule availability; fall back to draft or in-window publish if unavailable.

### X (Twitter)

- Native web Schedule supports single posts (including media), not multi-reply Threads. Studio's automatic X API adapter uses atomic approval/dispatch and does not natively schedule; use web native Schedule for scheduled single posts, or publish Threads live inside `20:00–22:00 UTC+8` (Tue–Thu) and post follow-up links within 30 minutes.
