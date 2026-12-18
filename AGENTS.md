# AGENTS.md

- Design new Studio workflows for agents first. Expose operations through typed MCP tools or CLI commands with structured results. Prioritize video review, command discovery, redacted execution traces and human decisions in the UI.
- Local Studio (`.studio/control/`) owns campaign control state, immutable workspace snapshots, approvals, and receipts. Never approve or publish autonomously.
- Drive/COS owns binary media. Persist `assetId` and 64-hex `sha256` references only, never media files or secrets.
- Feishu is the creative authoring master. Studio snapshots are adopted production inputs.
- `DESIGN.md` owns video style, not the Studio app UI (`@yunlefun/vue` + `apps/web/app/assets/tokens.css`).
- TypeScript / Node.js is the default stack for Studio apps, packages, scripts, and CI. Keep Python strictly for optional on-demand production tools with ecosystem advantages (e.g., local MLX audio, PSD/scientific image processing), decoupled via CLI and JSON contracts.
- For multi-platform release waves, UTC+8 windows, or platform-tailored copy, read `.agents/skills/studio-campaign-distribution/SKILL.md`.

## Acceptance

- For code changes, verify affected behavior with targeted tests and relevant type or lint checks. For workflow changes, check structured results and approval boundaries.
- For video work, use [.agents/skills/studio-video-craft/SKILL.md](.agents/skills/studio-video-craft/SKILL.md). Final renders require receipt/QC checks and full audiovisual review.
- Deliver the requested result with evidence. Fix failed checks and recheck within scope. If blocked, complete independent deliverables and identify the remaining dependency.
