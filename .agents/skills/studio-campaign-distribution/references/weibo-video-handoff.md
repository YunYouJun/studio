# Weibo video handoff

## Prepare once

Keep the approved caption in a UTF-8 file alongside a local publication manifest referencing the verified video, cover, SHA-256 values, title, account, category, collection and content declaration. Keep these runtime files in ignored storage. Do not put credentials or binaries in the Skill. Preserve the author's final opening, closing and CTA; change paragraph breaks before rewriting narrative. Read the entire caption back from the native editor after filling it.

## Native browser workflow

1. Verify the displayed account before transmitting media. Multiple logged-in accounts and user-driven login changes can invalidate earlier observations; re-read the current page after a login-state notice. Ask for the destination only when it is unresolved.
2. Open the video uploader from the visible composer. If a click opens another tab, inspect the current tab inventory and select that tab instead of repeatedly clicking the old page.
3. Use the browser tool's documented file-chooser API with an absolute path. Wait for an explicit upload-complete indication and verify its size; a selected filename is not upload completion.
4. Fill the approved title and full caption, content type and truthful content declaration. Choose the actual category hierarchy shown by the UI. Select the exact requested collection where the editor offers a picker, and verify its name and selected state. For 小云梦工坊, follow the [series placement rules](platform-contracts.md#小云梦工坊-series).
5. Upload the cover, inspect the native crop for title/face/safe-margin clipping, complete the crop, and verify the resulting thumbnail. Remove obsolete baked-in duration badges from cover artwork before upload.
6. Recheck the caption and metadata after cover editing. Preserve unrelated account settings. Keep the editor tab as a handoff for preparation-only requests. Do not claim a durable draft unless the platform confirms saving it.
7. On the owner's explicit publication instruction, submit the reviewed content once. Existing exact authorization is sufficient; do not ask twice. A disabled button or request timeout is an uncertain result, not permission to retry.
8. Follow the visible video-management link after submission. Distinguish `uploaded`, `submitted`, `processing`, `published` and `failed`. “将在转码后发布” and “视频发布中” mean processing, not public availability. Verify the exact matching item and canonical public URL before recording publication. If processing persists, keep the management page and report that state; never submit a duplicate.
9. If the pack specifies a collection and the editor has no picker, open 视频管理 → 合集 after the original video is published. Open the selected existing collection, use 添加视频 to add the exact video, and save. Reopen the collection and verify the video's membership.

## Local evidence

Record the observed account, caption/cover/video hashes, authorization source, attempted submission time, current status, UI evidence and verified public URL. For example:

```json
{"platform":"weibo","account":"<verified account>","state":"processing","authorization":"explicit owner message","submissionAttempted":true,"publicUrl":null,"evidence":"视频发布中"}
```

Reconcile Studio when a valid Campaign execution is available. Never invent a source revision, execution lease or receipt. A local evidence file does not substitute for Studio durable publication state.

## Choosing automation

Prefer the official Weibo CLI/connector for supported operations after verifying its current capabilities and the account's authorization. The [official CLI guide](https://open.weibo.com/cli/quickstart) documents developer verification, service eligibility, OAuth, and capability discovery. Use `doctor` and `commands list --available`, then inspect the exact command contract; do not assume general “publishing” support includes video upload, cover cropping, collections or AI declarations. Commands, pricing and access requirements can change, so check the current guide before setup. Do not install, authenticate, purchase credits or migrate an active native submission just to answer whether a better method exists.

For occasional video posts, a frozen local pack plus the native upload UI is a practical default. For repeated operations, an official API adapter can reduce UI drift when it covers the complete workflow. Never use private cookie scraping or undocumented request replay as a fallback. Respect a browser site-safety block across alternate tools and surfaces; hand that destination to the user.
