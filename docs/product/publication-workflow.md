# Publication workflow

## Source of truth

Every project update is one campaign. Platform copy is a variant of that campaign, not a separate document tree. Feishu holds exploratory creative notes; the private Git content repository holds adopted production text, and Studio stores its exact revision pointers and operational state. Reusable public methods and sanitized retrospectives are exported to `YunYouJun/docs` only after review.

Before production, follow [飞书创作笔记与 Studio 交接](./creative-notes.md): link the episode note in the Campaign Brief, adopt the selected script/storyboard into Git, and bind the resulting source revision before invoking production skills. Later Feishu edits remain proposals until adopted into a new production revision.

## Per-platform lifecycle

```text
planned -> ready -> approved -> human publish -> published -> 24h review -> 7d review
                    \-> failed / retry
ready -> final confirmation + atomic approval/dispatch -> publishing -> published
                                                        \-> failed / unknown
```

- `planned`: the platform is selected but no complete package exists.
- `ready`: title, body, cover, tags, link and checklist are ready for review.
- `approved`: the owner approved the exact pack, source revision and asset hashes for a short validity window.
- `publishing`: an automatic adapter is executing against the atomically approved pack. Campaign edits and later waves stay locked until the attempt is settled.
- `published`: the human-confirmed platform URL and timestamp have been recorded.
- `failed`: the adapter definitely did not publish; later waves stay locked until the issue is fixed and a new final confirmation is recorded.
- `unknown`: the platform may have accepted the request but returned no definitive content ID. Keep the publication in `publishing`, reconcile the account timeline manually and never retry automatically.

The supported platform set is GitHub Release, X, V2EX, Weibo, WeChat Official Account, Xiaohongshu, Juejin, Douyin and Bilibili. Required platforms live in `targetPlatforms` and are covered exactly once by `publicationQueue`; optional candidate drafts may be stored after queued publications without blocking a required wave. Future platforms still require either repeated campaign evidence or an explicit owner decision accompanied by a platform contract and tests.

| Platform | Repeatable variant contract |
| --- | --- |
| GitHub Release | verified release facts, install/use steps, Demo/docs links, compatibility notes and disclaimer |
| X | compact single-language build note or thread outline with a direct source link; use the Campaign audience's primary language |
| V2EX | authentic builder retrospective, current technical proof, direct links and specific feedback questions |
| Weibo | self-contained Chinese short post, approved visual or short Demo, direct link and limited topics |
| WeChat Official Account | full Chinese narrative, share summary, responsibility boundary, Agent Skill guide and project links |
| Xiaohongshu | durable `note` or `video-note` format, natural search title, first-image copy, ordered media plan, scannable body, topics and interaction CTA |
| Juejin | problem-led technical article with commands, integration paths, build results and visual verification; optional until evidence is complete |
| Douyin | immediate hook, short spoken or shot structure, concise caption, first-frame copy |
| Bilibili | durable `dynamic` or `video` format; a dynamic stores ordered image references, while video keeps its cover, description and chapter cues |

## Studio interface

- `Brief / 脚本 / 分镜 / 视频预览 / 平台包` are five views of one content source, not separate projects.
- The Platform Pack view shows each channel's task, reuse source and pre-publication check beside its draft.
- `WAVE NN` marks a required channel. `OPTIONAL / 候选渠道` marks a stored draft that does not block the main queue.
- The publication workspace only allows approval when the exact pack is current, required earlier waves are published, asset hashes match and the owner explicitly selects the platform.
- Any content, media, Campaign revision or source revision change invalidates earlier approvals.
- X uses one final-confirmation action. Studio records the approval and `in_progress` dispatch snapshot in the same revision-checked Campaign update before the adapter receives credentials or media bytes.
- A later wave is unlocked only after the adapter writes a canonical platform URL or native content ID back to the Campaign. A failed or unknown X attempt leaves Bilibili and every later wave blocked.

## Publication receipt

A successful manual publication records:

```json
{
  "campaignId": "smap-launch",
  "platform": "douyin",
  "status": "published",
  "url": "https://platform.example/item",
  "publishedAt": "2026-08-03T20:00:00+08:00",
  "approvedBy": "yunyoujun",
  "sourceRevision": 3
}
```

No skill may mark content as published without a platform URL or a platform-native content ID. Publishing credentials are server-only and may be used only after Studio has durably recorded the exact approval and dispatch attempt.

An automatic X receipt additionally records the attempt ID, approval ID, post URL and post ID on success. A known failure records its error code; an unknown result records manual reconciliation guidance and must not trigger an automatic retry.

## Current Studio loop

1. Create the campaign from a real project URL and write one concrete next action.
2. Advance one stage at a time in the control panel. The server checks the campaign revision before accepting the change.
3. Run `$studio-campaign-distribution` with the Campaign snapshot. Review its required waves and optional drafts before recording the receipt.
4. POST the skill receipt to `/api/campaigns/:id/receipts`; this records artifacts but does not mark any platform as published.
5. For manual channels, publish and then register the canonical platform URL and native content ID. For an adapter-backed X publication, review the exact rendered post and pinned media hash, then use the one final-confirmation action. Studio atomically stores approval plus dispatch state before calling X.
6. Record operational friction through “记录流程问题”. Treat repeated receipts as product backlog evidence.

Campaign-specific production drafts remain in the private Git content repository, exploratory notes in Feishu, operational receipts in Studio/CloudBase, and media in Drive/COS. Only a sanitized, reusable conclusion should be copied to `YunYouJun/docs`; do not create one documentation file per routine platform post.


## Bilibili video browser handoff

Bilibili `video` packs support an archive-authorized browser handoff. The pack must bind one integrity-pinned video and one cover and include title, description and tags. Studio consumes the archive execution lease and freezes the attempt before returning the creator-center URL and download references. Browser credentials stay in the user's browser.

The dialog supports reopening the same pending attempt. Upload completion, draft saving and moderation are not publication success; a publicly accessible canonical BV video URL must be verified before recording it. The recording endpoint normalizes that URL, checks a supplied content ID matches it, and settles the existing attempt. This does not introduce an automatic Bilibili API adapter or bypass archive authorization.

## Existing publication and archive recovery

An owner may confirm a reviewed native draft in the conversation while Studio archival is unavailable. The native submission remains authorized; an execution lease must never be invented to make the history look different.

After verifying the public video, use **登记已发布视频**. The owner-authenticated, same-origin reconciliation endpoint freezes the current video pack, source revision and asset hashes, records the canonical BV URL and actual publication time, and blocks normal resubmission. It creates no publication approval. A different already-recorded URL cannot be overwritten.

The publication card distinguishes **已发布 · 待补归档** from **已发布 · 已归档**. Archival can include the already-recorded version; the server verifies its exact pack, source and asset hashes before marking the corresponding deliverable published. This backfill does not retroactively create an approval or send an approval notification for an entirely published archive.

Uploads retain an in-memory reservation and completion key. Retrying a failed verification reuses the completed byte transfer. Closing or reloading the page still loses this local retry state. The browser checks the deployed sub-128 MiB limit before reserving storage and supports explicit subtitle references. Larger masters can be imported through a trusted Drive maintenance verifier, with authoritative COS readback and normal ownership/quota checks.

## Next workflow improvements

1. **Drive large-file verification:** deploy the asynchronous hash worker, leases, status polling and result persistence before enabling larger browser uploads. Replace the fixed size gate with server-reported capabilities.
2. **Durable upload recovery:** persist only reservation IDs, file fingerprints and stage progress across page reloads. Reissue scoped capabilities server-side; never store STS secrets in local storage.
3. **One-step master import:** import the accepted render receipt, update source documents and chapter times, bind media hashes, and invalidate stale platform packs in one reviewable operation. A generic receipt alone currently cannot update those entities.
4. **Credential deployment health:** track non-secret credential version/expiry and test a small reserve/transfer/verify loop on the actual deployed BFF after rotation. A successful local probe is insufficient.
5. **Native draft reconciliation:** preserve owner edits, compare description/chapter changes, and check 4:3 and 16:9 cover crops before freezing the pack. Never overwrite the uploader from an older local draft.
6. **Targeted video QA:** render and inspect only changed time ranges first; reuse approved audio and a verified master when metadata alone changes. Keep anti-flicker recording settings and render manifests with the media receipt.

## Portable archive integrity

The canonical JSON archive and the generated portable ZIP have independent status. Verify both; a saved source artifact does not imply the worker finished. The ZIP worker streams private media with conditional reads and verifies each immutable SHA-256.

Multipart COS copies can change ETags without changing bytes. Drive's upload completion must retain the accepted private object's ETag. A stale staging ETag causes `PreconditionFailed` when archiving large videos. Existing records require scoped, authoritative hash verification followed by a compare-and-swap repair; removing the read precondition would conceal a real integrity failure.
