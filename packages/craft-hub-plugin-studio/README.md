# `@yunyoujun/craft-hub-plugin-studio`

Private Craft Hub Host Extension connecting YunYouJun Studio's local-first creative writing spaces and planning operations into `craft-hub` without duplicating generic editor/workspace infrastructure.

## Capabilities

- **Document Spaces (`studio-documents`)**:
  - `studio-notes` (`Studio 创作笔记`): local-first Markdown workspace under `.studio/notes` (or `STUDIO_NOTES_DIR`) with Craft-style folder bundles, `::card[...]` links, optimistic SHA-256 revision writes, daily note templates, allowlisted asset resolution, and live file change notifications.
  - `studio-docs` (`Studio 文档手册`): read-only mount of `studio/docs` inside Craft Hub.
- **Studio Planning Integration (`studio-planning`)**:
  - Connects via `STUDIO_API_ORIGIN` + `STUDIO_AUTOMATION_TOKEN` (or `NUXT_STUDIO_AUTOMATION_TOKEN`, or the in-app setup form persisted with `0o600` permissions) to `GET /api/planning` and `POST /api/campaigns`.
  - Surfaces queued campaigns and candidate pool alongside an embedded `studio-notes` document block.
- **Unified Workbench (`studio`)**:
  - Contributes the `小云工坊 Studio` top-level workbench inside Craft Hub composing `document-spaces`, `studio-planning`, and `projects`.

## Build & Run

From the `studio` repository root:

```bash
# Build the Host Extension ESM output (dist/index.js)
pnpm --filter @yunyoujun/craft-hub-plugin-studio build

# Register persistently into Craft Hub's host-extensions.json
pnpm craft-hub:register
```

Or launch `craft-hub` directly with `--host-plugin`:

```bash
craft-hub --host-plugin /Users/yunyou/repos/github.com/YunYouJun/studio/packages/craft-hub-plugin-studio/dist/index.js
```

## Environment Variables

- `STUDIO_NOTES_DIR`: override local creative notes directory (defaults to `<studio-root>/.studio/notes`)
- `STUDIO_DOCS_DIR`: override read-only documentation directory (defaults to `<studio-root>/docs`)
- `STUDIO_API_ORIGIN`: Studio web origin (`https://...` or `http://localhost:...`)
- `STUDIO_AUTOMATION_TOKEN` / `NUXT_STUDIO_AUTOMATION_TOKEN`: scoped automation bearer token for `/api/planning` and candidate creation
