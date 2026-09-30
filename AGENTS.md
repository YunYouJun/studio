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
- Drive/COS owns binary media. Persist asset identifiers, never duplicate video files here.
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
