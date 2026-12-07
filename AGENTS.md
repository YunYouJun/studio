# AGENTS.md

- Local Studio (`.studio/control/`) owns campaign control state, immutable workspace snapshots, approvals, and receipts; never approve or publish autonomously.
- Drive/COS owns binary media; persist `assetId` and 64-hex `sha256` references only, never media files or secrets.
- Feishu is the creative authoring master; Studio snapshots are adopted production inputs.
- `DESIGN.md` owns video style, not the Studio app UI (`@yunlefun/vue` + `apps/web/app/assets/tokens.css`).
- For multi-platform release waves, UTC+8 windows, or platform-tailored copy, read `.agents/skills/studio-campaign-distribution/SKILL.md`.
