# Video Shotcraft integration

Reviewed on 2026-09-17 against [upstream commit 5e71af3](https://github.com/Vincentwei1021/video-shotcraft/tree/5e71af35a2daee492dd3ea93e5e8903f32dcd13c). The upstream skill is installed outside Studio; this repository keeps only its Studio entry point and recipe.

## What it adds

The library contains product-oriented shot cards, runnable Remotion demo source, an Ink Press promo template, sound-design guidance, an optional browser motion workbench, and JianYing export instructions. Its strongest fit here is product-launch and feature-demo motion design. For existing HyperFrames campaigns, reuse the motion ideas and tuned timing through that renderer's own implementation.

The [Gallery](https://vincentwei1021.github.io/video-shotcraft/library.html) is useful for choosing shots. Resolve the actual card/style and demo paths from the installed `gallery/api/library.json` and card references; advertised counts differ across upstream pages and are not a capability contract.

## Installation and versions

Install the pinned upstream root with the bundled Codex skill installer:

```bash
python3 "${CODEX_HOME:-$HOME/.codex}/skills/.system/skill-installer/scripts/install-skill-from-github.py" \
  --repo Vincentwei1021/video-shotcraft \
  --path . \
  --name video-shotcraft \
  --ref 5e71af35a2daee492dd3ea93e5e8903f32dcd13c \
  --method download
```

The installer refuses to replace an existing directory. Inspect the installed version before updating; retain any user modifications and record the new revision explicitly. Installation makes the skill and its source assets available, but does not install Remotion dependencies, download a rendering browser, start the workbench, or prove a successful render.

At the reviewed revision, the template pins Remotion / `@remotion/cli` to `4.0.484` and React / React DOM to `19.2.7`, with a package lock. Copy the template into a standalone production workspace and use its lockfile there. Do not add its React, Remotion, or workbench dependencies to Studio's Nuxt application or pnpm workspace merely to expose this skill.

The optional workbench has its own dependencies and `src/workbench.ts` project-manifest contract. Its opener installs packages if missing and starts a local server. Open it when the requested editing/delivery workflow needs it. JianYing export is an optional separate step; upstream reports macOS JianYing Pro 11.2 validation and no Windows device validation.

## Source and media terms

- The repository uses [Apache-2.0](https://github.com/Vincentwei1021/video-shotcraft/blob/5e71af35a2daee492dd3ea93e5e8903f32dcd13c/LICENSE). Preserve applicable notices when copying code.
- Remotion has [its own license](https://www.remotion.dev/docs/license). Review its current terms for the intended use; the skill repository's license does not cover the rendering engine.
- Bundled audio has [per-file attribution](https://github.com/Vincentwei1021/video-shotcraft/blob/5e71af35a2daee492dd3ea93e5e8903f32dcd13c/assets/audio/ATTRIBUTION.md). The reviewed table marks `keyboard.mp3`, `pop.mp3`, `riser-cine.mp3`, `sparkle.mp3`, and `whoosh-big.mp3` as unresolved. Exclude those from publication outputs unless their provenance is resolved; select traceable alternatives. Do not treat a general claim of free commercial use as per-file evidence.
- Replace demonstration product imagery and copy with the target product's assets before publication.

## Current integration boundary

The Studio catalog lists **shot design and production handoff** as an implemented recipe. Remotion remains a separately prepared production route. The `$studio-campaign-video` project inspector requires HyperFrames files and cannot validate Remotion compositions. Use the [shared export receipt tool](../../../../scripts/video/README.md) for editor-independent output checks and master import; these checks do not validate source/timeline behavior.

Render QA, Drive/COS upload, source adoption, Studio review, and publication remain distinct steps. Record only work actually performed and retain `requires_action` for pending review or upload. No automatic Campaign state transition or new receipt API is added by installing this library.
