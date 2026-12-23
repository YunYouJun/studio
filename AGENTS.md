# AGENTS.md

- Design new Studio workflows for agents first. Expose operations through typed MCP tools or CLI commands with structured results. Prioritize video review, command discovery, redacted execution traces and human decisions in the UI.
- Local Studio (`.studio/control/`) owns campaign control state, immutable workspace snapshots, approvals, and receipts. Never approve or publish autonomously.
- Drive/COS owns binary media. Persist `assetId` and 64-hex `sha256` references only, never media files or secrets.
- Feishu is the creative authoring master. Studio snapshots are adopted production inputs.
- `DESIGN.md` owns video style, not the Studio app UI (`@yunlefun/vue` + `apps/web/app/assets/tokens.css`).
- TypeScript / Node.js is the default stack for Studio apps, packages, scripts, and CI. Keep Python strictly for optional on-demand production tools with ecosystem advantages (e.g., local MLX audio, PSD/scientific image processing), decoupled via CLI and JSON contracts.
- For multi-platform release waves, UTC+8 windows, or platform-tailored copy, read `.agents/skills/studio-campaign-distribution/SKILL.md`.

## FFmpeg transcode safety

- Apply the [video craft rules](.agents/skills/studio-video-craft/SKILL.md#ffmpeg) to previews, one-off commands, batch jobs and final renders. Establish a finite positive timeline from the edit or a verified `ffprobe` duration before starting. Bound every looping input and each output separately. Never rely solely on `overlay=shortest=1`, `eof_action=endall` or audio ending.
- Use a wall-clock deadline and monitor media progress. On overrun, timeout, failure or cancellation, interrupt only the owned child and halt the batch. Write to a new temporary file, verify duration and expected streams with `ffprobe`, then promote the validated result. Preserve sources and previous good renders.

## Acceptance

- For code changes, verify affected behavior with targeted tests and relevant type or lint checks. For workflow changes, check structured results and approval boundaries.
- For video work, use [.agents/skills/studio-video-craft/SKILL.md](.agents/skills/studio-video-craft/SKILL.md). Final renders require receipt/QC checks and full audiovisual review.
- For video voiceover, default to [.agents/skills/studio-voiceover/SKILL.md](.agents/skills/studio-voiceover/SKILL.md) (local Breeze-MLX Xiaoyun pipeline) or human recording; never use macOS `say` for audible previews or final renders.
- Deliver the requested result with evidence. Fix failed checks and recheck within scope. If blocked, complete independent deliverables and identify the remaining dependency.
