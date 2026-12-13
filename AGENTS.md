# AGENTS.md

- Design new Studio workflows for agents first. Expose operations through typed MCP tools or CLI commands with structured results. Prioritize video review, command discovery, redacted execution traces and human decisions in the UI.
- Local Studio (`.studio/control/`) owns campaign control state, immutable workspace snapshots, approvals, and receipts; never approve or publish autonomously.
- Drive/COS owns binary media; persist `assetId` and 64-hex `sha256` references only, never media files or secrets.
- Feishu is the creative authoring master; Studio snapshots are adopted production inputs.
- `DESIGN.md` owns video style, not the Studio app UI (`@yunlefun/vue` + `apps/web/app/assets/tokens.css`).
- TypeScript / Node.js is the default stack for Studio apps, packages, scripts, and CI; keep Python strictly for optional on-demand production tools with ecosystem advantages (e.g., local MLX audio, PSD/scientific image processing), decoupled via CLI and JSON contracts.
- For multi-platform release waves, UTC+8 windows, or platform-tailored copy, read `.agents/skills/studio-campaign-distribution/SKILL.md`.
