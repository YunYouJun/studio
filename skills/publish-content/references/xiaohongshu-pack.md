# Xiaohongshu publish pack

Use this structure for a Xiaohongshu note or video-note draft. It is a review contract, not an instruction to publish automatically.

## Required decisions

- Choose `note` or `video-note`; do not silently reuse the Douyin adaptation.
- Provide at least two title candidates written for a natural search intent rather than keyword stuffing.
- Treat `coverText` as the exact first-image or video-cover copy.
- List media in publish order using stable Drive asset IDs. The first item is the cover candidate; never use signed or expiring URLs.
- Write a scannable body with a clear opening, concrete project value, verified details, and a closing interaction CTA.
- Suggest relevant topics separately from the body so the creator can remove or reorder them.

## Draft template

```markdown
## Format
note | video-note

## Title candidates
1. ...
2. ...

## Cover text
...

## Ordered media plan
1. drive asset ID — cover / first frame — purpose
2. drive asset ID — detail / demo — purpose

## Body
...

## Topics
- ...

## CTA
...

## Source ledger
- author-confirmed: ...
- repository-verified: ...
- editorial-inference: ...

## Requires confirmation
- ...
```

## Anti-diversion and moderation safety

- **Hard ban across every surface**: Title, body, cover image, video frames (including browser address bars, end cards, QR codes, and external platform logos/watermarks), burned-in subtitles, spoken voiceover, and comments (including pinned comments) must contain **zero** external URLs, bare domains (e.g., `*.yunle.fun`, `https://...`, `github.com/...`, `testflight.apple.com/...`), QR codes, contact handles (WeChat, QQ, group IDs, email, phone, invite codes, or homophones), or off-platform CTAs (`搜官网`, `去官网`, `看置顶链接`, `简介链接`, `私信领链接`).
- **Dedicated clean video master**: If the shared video master displays a domain or speaks an off-platform CTA, export a dedicated Xiaohongshu clean cut before uploading.
- **Throttled-note recovery**: If a note receives a throttling notice for external platform info or contact details, do **not** edit the throttled note in place or blindly appeal a confirmed violation. First confirm deletion of the throttled note with the owner, strip every offending element from copy, cover, video frames, subtitles, voiceover, and comments, re-render a clean media export with a distinct file hash and duration (plus refreshed title/cover wording), and republish in the next `UTC+8` golden window (`12:00–13:00` or `20:00–21:30`).

## Approval checklist

The creator must confirm the title, cover, media order, body, topics, CTA, selected account, visibility, asset rights, any current platform link behavior, and **zero external URLs, bare domains, contact info, or off-platform CTAs across copy, comments, cover, and video frames/audio**. After manual publication, record the canonical note URL and native content ID in Studio.

## Studio field mapping

- selected title → `title`
- selected `note` or `video-note` decision → `format`
- note body → `body`
- review notes and unresolved claims → `summary`
- exact first-image copy → `coverText`
- closing interaction prompt (must be an in-platform engagement question) → `ctaText`
- empty or Studio-metadata-only reference (never pasted into public note copy or pinned comments) → `ctaUrl`
- topics without `#` decoration → `tags`
- ordered Drive media references → `assetIds`, cover first
- private draft path or durable Drive reference → `artifactRef`

Persist the selected draft through `PUT /api/campaigns/<campaign-id>/publications/xiaohongshu/pack`, then use Studio's existing human approval gate. Do not mark the note published until the canonical URL or native content ID is available.
