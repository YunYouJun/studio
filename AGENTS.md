# AGENTS.md

- Design new Studio workflows for agents first. Expose operations through typed MCP tools or CLI commands with structured results. Prioritize video review, command discovery, redacted execution traces and human decisions in the UI.
- Local Studio (`.studio/control/`) owns campaign control state, immutable workspace snapshots, approvals, and receipts; never approve or publish autonomously.
- Drive/COS owns binary media; persist `assetId` and 64-hex `sha256` references only, never media files or secrets.
- Feishu is the creative authoring master; Studio snapshots are adopted production inputs.
- `DESIGN.md` owns video style, not the Studio app UI (`@yunlefun/vue` + `apps/web/app/assets/tokens.css`).
- TypeScript / Node.js is the default stack for Studio apps, packages, scripts, and CI; keep Python strictly for optional on-demand production tools with ecosystem advantages (e.g., local MLX audio, PSD/scientific image processing), decoupled via CLI and JSON contracts.
- For multi-platform release waves, UTC+8 windows, or platform-tailored copy, read `.agents/skills/studio-campaign-distribution/SKILL.md`.

## Execution & Verification

- Frame work around task goals, concrete deliverables, and objective acceptance criteria rather than fixed step lists.
- If an approach hits an obstacle within task scope, switch approach and keep going; stop only for explicit user instructions, approval/publish boundaries, or real external dependencies.
- When a blocker affects only part of a task, finish the unblocked parts and report exactly what remains and why; never silently substitute a different result.
- Evaluate pushback on the merits: defend evidence-backed reasoning, investigate when unsure, and name and fix the exact mistake if wrong.
- Verify before finishing with the smallest relevant objective checks (`pnpm test`, `pnpm typecheck`, `pnpm lint`, receipt/QC scripts, or native full-clip audiovisual inspection for renders) and report commands and results. On long runs, send brief updates (~60s at natural breaks) and continue.
