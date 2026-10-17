# Image-post handoff

Use for native Weibo and Douyin image posts. Keep the Campaign source and authorization rules in the parent Skill; this reference covers execution details and evidence, not a new Studio format or API adapter.

## Prepare the source pack

- Bind the finalized title, caption and ordered originals to the adopted source. Preserve author-approved wording, image bytes, series identity and disclaimers; adapt paragraph breaks and native topic syntax first. The first image and listing cover are separate choices on some platforms: verify both.
- Record image order and SHA-256 values in the pack. Use verified originals rather than downloading watermarked copies from a previous post. An existing suitable export can be reused across platforms without another render or crop.
- When no matching Campaign is available, use the owner's confirmed text and verified assets within the requested native submission, then return local evidence for reconciliation. Do not invent a Campaign, source revision, approval record or execution lease.

## Native preparation

1. Verify the displayed destination account and select the native image-post entry. Use the available browser tool's documented file-chooser workflow; pass the originals in their declared order.
2. Wait for upload completion. Check the displayed image count, thumbnail order, first image and cover; a selected filename alone does not prove completion. Inspect the native preview for clipped text or unintended cropping.
3. Enter the approved title and full caption, then read the rendered editor back. Rich-text editors can append content even when a fill operation reports success. If that happens, focus the editor, select and clear its existing text through supported UI actions, verify it is empty, then enter the caption once.
4. Add topics through the platform's native topic controls when available. Verify the selected topic text and count; pasted hashtags are not evidence that the editor created native topics. Apply only the limit-driven changes and report them with the result.
5. Set a truthful native content declaration and retain the caption's AI disclosure for AI-generated images. Verify the requested visibility and publication time. Add music, location, collections or cross-post destinations only when the requested pack calls for them.

## Platform differences

These are native UI observations from **2026-10-03**, not permanent limits. Recheck the destination form each run; account eligibility and platform limits can change.

| Platform | Observed behavior and required check |
| --- | --- |
| Weibo | The ordinary composer accepts an image sequence with the title in the opening line. Use `#话题#` syntax and select `内容由AI生成` when applicable. Verify the published detail's image sequence and displayed declaration. |
| Douyin | Use `发布图文`. The creator form showed a separate title limited to 20 characters and at most 5 native topics. It recommended 3:4 or 4:3 images. Verify both the first image and selected cover; preserve the approved caption when reducing topics. |

## Submit and reconcile

Apply the owner's existing exact publication instruction; preparation-only requests remain drafts. Submit once per platform. A timeout, disabled button or route change is not by itself a publication receipt and does not authorize another submission.

Follow the matching native detail or management item. If the first management view still shows the old list, refresh that list and locate the new item before concluding that submission failed. Match its title, image count, cover and time.

Record `uploaded`, `submitted`, `reviewing`, `published`, `failed` or `unknown` as local observations, separate from Studio's lifecycle enums. `审核中` proves a pending submission, not public availability. A public visibility setting or a pre-publication `作品未见异常` check does not prove other users can open the post. Verify a canonical public URL before claiming public availability; report moderation without resubmitting.

For example, local evidence can record:

```json
{"platform":"douyin","state":"reviewing","nativeEvidence":"审核中","imageCount":8,"submissionAttempted":true,"publicUrl":null,"authorization":"explicit owner message"}
```

Return the verified account, caption and ordered image hashes, authorization source, submission time, observed status, native content ID or URL when available, and a screenshot of the result. Keep runtime evidence outside Git. Reconcile through the existing Studio workflow when a valid Campaign or execution is available; local evidence does not mark a Studio publication complete. Do not store credentials, browser cookies, private sharing tokens or one post's media in this reference.
