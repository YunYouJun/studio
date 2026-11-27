# AGENTS.md

## Project overview

YunYouJun Studio is a private creator operations workbench.

- Architecture: pnpm workspace with one Nuxt 4 app and small internal domain packages
- Web app: `apps/web`
- Domain model: `packages/core`
- Styling: UnoCSS plus application CSS tokens
- Test: Vitest
- Lint: `@antfu/eslint-config`

## Commands

```bash
pnpm dev
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

## Boundaries

- Studio/CloudBase owns campaign control state, exact Git revision pointers, approvals, publication URLs, metrics and audit receipts.
- The private Git content repository owns editable Campaign Markdown, pack/handoff drafts and stable asset-reference manifests.
- Each script/storyboard has one declared authoring source. For Feishu-authored content, Git production text is derived through adoption; edit the Feishu master before adopting a new revision. Change authoring ownership only after a verified handover, never because access failed. See `docs/product/creative-notes.md`.
- Drive/COS owns binary media. Persist asset identifiers, never duplicate video files here.
- Google Drive (`YunYouJun-Videos/`) serves as the categorized archive and multi-device sharing library for finalized renders, raw recordings, covers, and portable project archives (excluding `node_modules/` and caches); it complements, and does not replace, Studio Drive/COS receipts or public CDN publishing. See `docs/product/video-production-playbook.md`.
- Skills execute bounded actions and return receipts. They do not own durable campaign state.
- Public operating knowledge belongs in `YunYouJun/docs`; private credentials and runtime data never do.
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
