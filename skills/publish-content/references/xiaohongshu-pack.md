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

## Approval checklist

The creator must confirm the title, cover, media order, body, topics, CTA, selected account, visibility, asset rights, and any current platform link behavior. After manual publication, record the canonical note URL and native content ID in Studio.

## Studio field mapping

- selected title → `title`
- selected `note` or `video-note` decision → `format`
- note body → `body`
- review notes and unresolved claims → `summary`
- exact first-image copy → `coverText`
- closing interaction prompt → `ctaText`
- public project or profile-safe action link → `ctaUrl`
- topics without `#` decoration → `tags`
- ordered Drive media references → `assetIds`, cover first
- private draft path or durable Drive reference → `artifactRef`

Persist the selected draft through `PUT /api/campaigns/<campaign-id>/publications/xiaohongshu/pack`, then use Studio's existing human approval gate. Do not mark the note published until the canonical URL or native content ID is available.
