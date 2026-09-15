---
name: studio-campaign-planning
description: Review and update YunYouJun Studio's promotion candidate pool and single global planning queue through its scoped automation API. Use when listing future promotion ideas, adding a Campaign for an existing or new Project, editing its theme/reason/date, enqueueing or reordering work, withdrawing it, starting production, archiving it, or reviewing queue health. Do not use for scripts, covers, publication packs, approvals, publishing, metrics, or general task management.
---

# Studio Campaign Planning

Manage the durable Project-to-Campaign planning state in Studio. Treat Studio as the fact source and this Skill as a bounded API client that returns an audited receipt for every committed mutation.

## Creative notes

Feishu inspiration notes do not constitute Campaigns or queue commitments. Use only the explicitly selected theme when planning; leave script/storyboard drafting to the creative task. The current planning API has no creative-note URL field; do not invent one.

When working from online notes, read [creative notes handoff](../../../docs/product/creative-notes.md) for link placement and adoption boundaries. If access fails, report it and use supplied text or the existing confirmed source only within the requested scope; do not claim the latest note was read.

## Workflow

1. Read [references/api-contract.md](references/api-contract.md) before the first mutation in a session.
2. Run `list` to resolve current Project IDs, Campaign IDs, stages, queue order, and revisions. Never mutate from a stale revision.
3. Match the request to exactly one operation: `add`, `update`, `enqueue`, `move`, `withdraw`, `start`, `archive`, `list`, or `review`.
4. Treat a clear, singular user instruction as confirmation. For an ambiguous request or a batch of mutations, show the proposed changes and wait for confirmation.
5. Give each confirmed mutation a stable, unique `invocationId`. Reuse that ID only when retrying the same logical mutation.
6. Call `scripts/studio-planning.mjs`. Use the returned Campaign revision for any next mutation in the same run.
7. Report the committed change, resulting stage/order, and receipt. Say when the server returned an idempotent replay.

## Commands

Set `STUDIO_URL` and `STUDIO_AUTOMATION_TOKEN`, then use:

```bash
node .agents/skills/studio-campaign-planning/scripts/studio-planning.mjs list
node .agents/skills/studio-campaign-planning/scripts/studio-planning.mjs review
node .agents/skills/studio-campaign-planning/scripts/studio-planning.mjs add --invocation-id planning-add-20260815-example --json '{"project":{"projectId":"project-id"},"title":"宣传主题","promotionReason":"为什么现在值得宣传"}'
node .agents/skills/studio-campaign-planning/scripts/studio-planning.mjs enqueue --campaign-id campaign-id --revision 1 --invocation-id planning-enqueue-20260815-example
node .agents/skills/studio-campaign-planning/scripts/studio-planning.mjs start --campaign-id campaign-id --revision 2 --invocation-id planning-start-20260815-example --json '{"summary":"已确认的事实摘要","nextAction":"撰写 60 秒演示脚本","targetPlatforms":["bilibili","douyin"]}'
```

Pass `--url` or `--token` only when environment variables are unavailable. Never print, persist, or include the token in a receipt.

## Planning rules

- One Project may own many Campaigns. A Campaign has exactly one primary Project and may optionally belong to one Series.
- Create a new Project only together with its first candidate Campaign. Do not create empty Projects.
- Candidate creation requires a promotion theme, promotion reason, and Project. A new Project also requires a canonical URL and title.
- The queue is global. Insert at the tail by default, or use `beforeCampaignId` for an explicit position. Five items is a soft focus limit, not a hard failure.
- `targetDate` is a reminder only. Never reorder or start work automatically from it.
- A candidate may start directly. Starting requires a verified summary, target platforms, and one concrete next action. Series episode numbering is assigned only when work starts.
- Withdraw queued work back to the candidate pool. Archive instead of deleting history.

## Boundaries

- Do not collect ideas automatically, infer a backlog from repositories, or create speculative Campaigns without a user request.
- Do not generate scripts, storyboards, covers, publication packs, approvals, posts, or platform actions. Hand those jobs to the dedicated Studio skills after `start`.
- Do not add owners, tasks, sprints, estimates, dependencies, or other generic project-management concepts.
- Do not bypass Studio with direct database writes or browser-cookie automation.
- The scoped token can access planning endpoints only; final publication remains approval-gated in Studio.
