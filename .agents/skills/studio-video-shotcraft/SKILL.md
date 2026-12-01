---
name: studio-video-shotcraft
description: Design product-video shots for YunYouJun Studio with video-shotcraft recipe cards, motion demos, and the Ink Press template. Use for product promo storyboards, camera moves, transitions, or a requested Remotion prototype; hand existing HyperFrames projects back to their own renderer and finalization skill.
---

# Studio Video Shotcraft

Use the installed `video-shotcraft` library for product motion design. Studio owns Campaign revisions and approvals; this entry point prepares a bounded creative or production handoff.

## Resolve the library and scope

Read [the integration reference](references/integration.md) for the reviewed upstream revision, installation, runtime separation, and known asset limitations. Locate `video-shotcraft` under `${CODEX_HOME:-$HOME/.codex}/skills`; read its `SKILL.md` when using its production workflow. If unavailable, report the missing dependency or install it within the user's authorized scope; do not invent cards or implementation paths.

For a Campaign, read its current snapshot, exact Git source, storyboard, and selected Takes. Existing adopted decisions remain the input. Before adoption, label the output as a proposal; after adoption, keep shot refinements within the frozen brief and report changes that need a new source revision. A standalone exploration need not create a Campaign.

## Plan the viewing sequence

Read [the creator's video style](../../../DESIGN.md) before proposing a new visual direction. It is the single source used by Studio's `/style` workspace. Reuse confirmed preferences, retain its candidate/unverified labels, and record only the scope actually adopted into the Campaign Brief. Product-specific visuals and existing author decisions remain authoritative.

Before choosing effects for narrative planning or shot refinement, read [the Studio production playbook](../../../docs/product/video-production-playbook.md) and use only the relevant parts of [its template](../../../docs/templates/video-production.md). These methods are adapted from Table-VideoSOP; attribution and changes are recorded in the playbook.

- Reuse the existing product/series visual rules and adopted examples. Record static appearance and demonstrated motion separately in the Brief; a screenshot cannot establish motion approval. Keep unknown parameters unverified.
- Plan the subject's action chain before dividing it into shots by narrative purpose, visual relationship, production route, or risk. State what the voice explains and the picture adds, including state changes, attention and reading pauses. At each boundary name the carried subject, action, cause or attention anchor and the reason to cut before selecting a card.
- Use real captures for product evidence. Generated imagery may illustrate a metaphor; record each reference's role and do not invent results. Without selected narration, use sentence anchors and label duration estimates rather than inventing final timecodes.
- Compare familiar work with an exact adopted example. For an unproven technique or unresolved costly risk, prepare a preview that exercises the actual difficulty through the existing preview workflow. Reuse valid prior decisions; do not add approval rounds for each template section.

Keep these additions inside the existing Brief/storyboard adoption path. Do not create a second production-state table, switch renderers, or start parallel agents merely because the reference SOP describes them.

## Choose the useful route

- **Battle-tested Studio motion & 3D recipes**: read [references/motion-recipes.md](references/motion-recipes.md) before authoring new 3D badge walls, Dark-Mode glow syncs, foreground-recede anti-stillness choreography, or HyperFrames `0.9.x` builds, and append newly proven recipes to its Evolution Log after each campaign.
- **Shot selection or storyboard:** inspect the product and brand, resolve card names and style keys in `gallery/api/library.json`, then read only the selected cards and their referenced demo TSX. Return a timeline with the purpose, duration, asset, caption, transition, and sound intent of each shot. Explain how each effect supports the product being shown.
- **Existing HyperFrames video:** use the cards and demos as motion references. Implement the intended motion through `$hyperframes`; TSX components are not drop-in HyperFrames components. Return to `$studio-campaign-video` for its actual inspection and finalization workflow.
- **Requested Remotion prototype or Ink Press film:** use the upstream template/pipeline in a separate project under ignored `.studio`, or the user's designated content workspace. Preserve the chosen creation mode and install dependencies only for that project. Follow the relevant upstream frame, sound, and final-review guidance before claiming a finished film.

Respect any creation mode, cards, or renderer the user already selected. For reference-only work, do not start the upstream full-film workflow. Do not switch an existing Campaign's renderer implicitly.

## Assets and handoff

Use the product's own fonts, colors, and real screenshots for product claims; remove private data before capture. Read the per-file audio attribution before selecting bundled sound, and use a traceable replacement when its source is unresolved. Keep third-party notices with copied source and assets.

The handoff records the upstream commit, selected card/style and demo paths, target renderer, input source revision (when present), selected assets/Takes, and output locations. For renders, include the renderer version, lockfile, render command, `ffprobe` measurements, SHA-256, representative-frame review, and audio review. A render completing does not establish editorial approval.

`studio-campaign-video` currently inspects HyperFrames structure, so do not pass a Remotion project to its inspector or claim equivalent automated coverage. Review Remotion timing, captions, selected audio and source consistency separately, and label that review accurately. Prepare Drive/COS upload handoffs for verified binaries; without uploaded asset IDs and matching hashes, keep the delivery `requires_action`. Never invent an upload or verification receipt.

Keep editable Campaign drafts and asset-reference manifests in the private content repository, binary outputs in ignored local storage or Drive/COS, and any Studio receipt as a reviewable draft. Do not approve, publish, or submit work to an upstream showcase as part of this skill. These remain separately authorized actions.
