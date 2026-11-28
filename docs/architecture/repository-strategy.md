# YunYouJun repository strategy

Audit date: 2026-08-03.

GitHub currently reports 224 source repositories under `YunYouJun`: 113 private, 7 templates and only 9 archived. 146 unarchived repositories have not been pushed to for at least two years. The immediate problem is repository lifecycle metadata, not Git history living in separate repositories.

## Default rule

Keep a repository separate when it has an independent audience, deploy target, package release cycle, security boundary or public history. Consolidate only when projects change together and are hard to understand or test independently.

## Keep separate

- `valaxy`, `hexo-theme-yun`: established public products with independent releases.
- `smap`, `repoeye`, `everything-generator`: distinct products and deployment boundaries.
- `yunyoujun.github.io`, `YunYouJun`, `docs`: personal site, profile surface and public knowledge have different jobs.
- `studio`: private runtime and credentials boundary.
- `resume` and `web-resume`: private personal instance versus public reusable template is a healthy split.
- `friends` and `sponsors`: keep while they remain independent public data feeds consumed by other sites.

## Consolidate by navigation, not by Git

- Keep `starter-monorepo`, `starter-mcp-server` and `tauri-vite-vue` independent templates. Give them a shared GitHub topic and one index page in `docs` instead of merging unrelated runtimes.
- Keep public projects independent, but let Studio and the personal site provide a single project directory and consistent status labels.
- Publish reusable creator workflows from Studio to one section of `docs`; do not create one repository per campaign or platform.
- Retired `studio-content` Git snapshots have been archived after exporting to local `.studio/control/` and Google Drive backups; active Campaign state is maintained locally in `.studio/control/` (and synced via `pnpm control:sync`) with Feishu as creative master.

## Review for archive or successor banners

- Old Nuxt/Vitesse experiments such as `nuxt-starter` and local legacy clones should either point to the current starter or be archived.
- Older public notes such as `fe-notes` and `explosions` can become read-only historical sites while new durable articles move to `docs`.
- One-off course work, bug reproductions and completed event pages should normally be archived, not migrated into a monorepo.
- If an older repository has a clear successor, add a README banner first, preserve its history, then archive it after links are updated.

## Suggested lifecycle labels

Use GitHub topics and README badges consistently:

- `status-active`: actively maintained product.
- `status-maintenance`: stable, fixes only.
- `status-experiment`: no support promise.
- `status-archived`: replaced or complete; also use GitHub archive mode.
- `starter-template`: reusable template.

Run the audit quarterly. Archive in small reviewed batches; do not mass-delete repositories.
