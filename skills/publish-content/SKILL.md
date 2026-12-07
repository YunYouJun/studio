---
name: publish-content
description: Prepare reviewable multi-platform creator publish packs and Studio-compatible execution receipts. Use when adapting one verified project story for Bilibili, Douyin, Xiaohongshu, or X; generating titles, copy, tags, cover text, calls to action, and checks; or recording a completed publish-content run. Do not use to post automatically, store account credentials, upload media bytes, or invent project claims.
---

# Publish Content

Turn one verified content project into platform-specific drafts while keeping a shared fact core, an explicit human review gate, and a receipt Studio can record.

## Workflow

1. Read `references/contracts.md` before generating or recording a pack.
2. Establish the content project ID, revision, source URL, target platforms, audience, linked Drive asset references, desired call-to-action URL, and optional `authorNarrative`.
3. Preserve `authorNarrative.originalText` verbatim as a private source record. Separate author-confirmed lived experience from repository-verified project facts; never convert an editorial inference into a fact.
4. Verify every factual claim against the supplied repository, documentation, demo, or user-confirmed notes. Mark unknown facts as questions; never fill gaps with plausible claims.
5. Create a shared fact core and source ledger, then adapt its expression per platform:
   - Bilibili: explanatory title, context-rich description (put GitHub/open-source docs URLs and install commands in the description, and default to a zero-URL pinned comment pointing to the description to avoid Avalon comment-hiding), chapter or demo cues when applicable.
   - Douyin: immediate hook, short spoken structure, concise caption, strong first-frame cover text. Keep captions and comments free of external URLs, bare domains, QR codes, contact handles/group IDs, and off-platform redirect wording; reuse the clean video export when already rendered.
   - Xiaohongshu: natural search-oriented title, first-image hook, scannable note body, ordered image/video plan, topics, and an in-platform interaction CTA. Title, body, cover, video frames/subtitles/voiceover, and pinned comments must contain **zero** external URLs, bare domains, QR codes, contact info, or off-platform CTAs (`搜官网`/`去官网`/`置顶链接`/`简介链接`/`私信领链接`). Leave `ctaUrl` empty or metadata-only for Xiaohongshu. Follow [`references/xiaohongshu-pack.md`](references/xiaohongshu-pack.md).
   - X: compact build note or thread outline with a direct source link.
6. Produce for each platform: title candidates, body/caption, tags, cover text, CTA link (omitted from public Xiaohongshu and Douyin copy/comments), asset references, source ledger, and a pre-publish checklist.
7. Stop at `requires_action` until the user has reviewed claims, title, body, cover, tags, link, visibility, and selected account. Do not treat draft generation as publication.
8. When persisting output, write under `.studio/publish/<campaign-id>/<timestamp>/`; do not place campaign-specific drafts in public docs.
9. After the user selects the final variant, map it to Studio's `PublicationPack` request as defined in `references/contracts.md`. If Studio is reachable and the user asked to record prepared packs, PUT each target to `/api/campaigns/<campaign-id>/publications/<platform>/pack`; refresh the Campaign revision after every write. This marks the pack `ready`, never approved or published.
10. Give every run a stable `invocationId`, list durable copy/media/audit references in `artifacts`, and include sanitized `warnings`, `retryable`, and retry guidance when applicable. Build the Studio receipt with `scripts/build-receipt.mjs`. The builder adds the Campaign ID and a SHA-256 of the verbatim author narrative when present, so later approval can identify the exact source draft. If Studio is reachable and the user asked to record the run, submit the generated payload to `POST /api/campaigns/<campaign-id>/receipts`; otherwise return the payload for later import.
11. After the user publishes manually, record each final URL through Studio's publication workflow. Do not infer a URL or mark a platform published from a prepared draft.

## Author Narrative Boundary

Use `authorNarrative` when the creator supplies a personal draft, memory, thesis, or desired voice. Follow [`references/author-narrative.md`](references/author-narrative.md):

- retain the original text verbatim and hash it in the receipt;
- treat personal timeline and motivation as `author-confirmed`, without pretending a repository proves them;
- preserve explicitly locked wording or meaning;
- reconcile, rather than silently overwrite, tensions between personal memory and repository dates;
- make generated platform copy traceable back to the source ledger.

## Current Information

If exact platform limits, supported link behavior, content rules, or publishing APIs matter, verify them against current official platform documentation before making a claim. Keep unstable limits out of reusable templates.

## Safety Boundary

- Never request or store platform passwords, cookies, access tokens, COS keys, or signed media URLs in a publish pack.
- Keep original media in Drive/COS; include only stable asset IDs and SHA-256 values.
- Never publish, schedule, delete, or overwrite platform content without a separate explicit user instruction and an available approved connector.
- Treat generated copy as a draft, not as proof that a platform accepted or published it.
- Preserve the campaign revision in output so Studio can detect stale work.

## Receipt Command

```bash
node skills/publish-content/scripts/build-receipt.mjs \
  --campaign .studio/campaign.json \
  --pack .studio/pack.json \
  --output .studio/receipt.json
```

The script performs structural validation and emits the request body expected by Studio. It does not make network requests.
