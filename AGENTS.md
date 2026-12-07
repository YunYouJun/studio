# AGENTS.md

## Project overview

YunYouJun Studio is a local-first creator operations workbench.

- Architecture: pnpm workspace with one Nuxt 4 app and small internal domain packages
- Web app: `apps/web`
- Domain model: `packages/core`
- Styling: UnoCSS plus application CSS tokens
- Test: Vitest
- Lint: `@antfu/eslint-config`

## Commands

```bash
pnpm dev
pnpm docs:dev
pnpm docs:build
pnpm voiceover:mlx
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

## Boundaries

- Local Studio (`.studio/control/`, synced to Google Drive via `pnpm control:sync`) owns campaign control state, immutable workspace snapshots (`campaign-workspace-head` / `campaign-workspace-revision`), approvals, publication URLs, metrics and audit receipts. CloudBase, EdgeOne Makers, and the legacy `studio-content` Git repository are retired.
- **Public documentation** belongs in this repository's VitePress site (`docs/`, built with `vitepress-theme-yunlefun`); write all public docs to be publish-ready with zero private Feishu URLs, personal absolute paths, or credentials (cross-project navigation may still link from `YunYouJun/docs`).
- **Private documentation** (campaign creative notes, script/storyboard authoring masters, unpublished ideas, qualitative retrospectives, and internal Feishu/ops coordinates) belongs in Feishu; Studio adopts production snapshots into local `.studio/control/` rather than maintaining a separate `studio-content` Git repository. Edit the Feishu master before adopting a new revision, and change authoring ownership only after a verified handover. See `docs/product/creative-notes.md`.
- Drive/COS owns binary media and immutable archive bundles. Persist asset identifiers, never duplicate video files here.
- **Private video and media assets** — raw recordings, finalized renders, covers, shared PSD asset library (`_shared/assets/` synced via `pnpm assets:sync`), reference library (`_shared/references/` synced via `.studio/references/`), portable project archives (excluding `node_modules/` and caches), and `.studio/control/` sync backups (`_shared/control/` synced via `pnpm control:sync`) — belong in Google Drive (`YunYouJun-Videos/`, synced via `pnpm studio:sync`), complementing Studio Drive/COS receipts and public CDN publishing; never commit binary video/audio assets to Git. See `docs/product/video-production-playbook.md`.
- Skills execute bounded actions and return receipts. They do not own durable campaign state.
- Keep new capabilities in this monorepo until they have an independent audience, release lifecycle or security boundary.

## Code conventions

- ESM only and strict TypeScript.
- Prefer explicit imports; Nuxt component, app and Nitro auto-imports are disabled.
- Prefer `YunLeFun/design` UI components via explicit `@yunlefun/vue` imports and `@yunlefun/ui` tokens; compose Reka UI only when the published wrappers do not cover the required behavior.
- Use `catalog:<name>` for shared external dependency versions and `workspace:*` for internal packages.
- Keep exported types and constants in dedicated files.
- Place Vitest files next to the module they cover as `*.test.ts`.
- Use Conventional Commits.

## Video style and production

- For video style, script, storyboard, cover direction or production work, read `DESIGN.md` and `docs/product/video-production-playbook.md`, then use the relevant repository-local Campaign skill.
- `DESIGN.md` owns the creator's video style; it does not replace the Studio application's UI design system. Preserve the current Campaign's adopted script, product brand and explicit author choices.
- Distinguish confirmed direction, candidate static samples and unverified motion. Bind the adopted style scope to the Campaign Brief through the existing source-revision workflow; a style-file edit does not approve or publish content.
