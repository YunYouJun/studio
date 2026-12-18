import type { Campaign } from '@yunyoujun/studio-core'

const SAFE_ENVIRONMENT_KEYS = [
  'CODEX_HOME',
  'HOME',
  'HTTPS_PROXY',
  'HTTP_PROXY',
  'LANG',
  'LC_ALL',
  'LOGNAME',
  'NO_PROXY',
  'PATH',
  'SHELL',
  'SSH_AUTH_SOCK',
  'TERM',
  'TMPDIR',
  'USER',
  'XDG_CACHE_HOME',
  'XDG_CONFIG_HOME',
  'https_proxy',
  'http_proxy',
  'no_proxy',
] as const

export function buildSanitizedCodexEnvironment(
  source: NodeJS.ProcessEnv,
  studioOrigin: string,
  automationToken: string,
): NodeJS.ProcessEnv {
  const environment: NodeJS.ProcessEnv = {}
  for (const key of SAFE_ENVIRONMENT_KEYS) {
    if (source[key])
      environment[key] = source[key]
  }
  environment.STUDIO_AUTOMATION_TOKEN = automationToken
  environment.STUDIO_URL = studioOrigin
  return environment
}

export function buildCampaignTaskPrompt(campaign: Campaign, instruction: string, continuation: boolean): string {
  const context = {
    campaignId: campaign.id,
    nextAction: campaign.nextAction,
    projectId: campaign.projectId,
    projectUrl: campaign.projectUrl,
    revision: campaign.revision,
    stage: campaign.stage,
    summary: campaign.summary,
    targetPlatforms: campaign.targetPlatforms,
    title: campaign.title,
  }

  return `${continuation ? 'Continue' : 'Start'} the Studio Campaign task below.

GOAL:
${instruction}

CONTEXT (current Campaign snapshot — re-read before revision-checked writes):
${JSON.stringify(context, null, 2)}

DELIVERABLES:
Use the requested outputs and acceptance criteria. Infer missing details from the goal and current snapshot. Treat nextAction as context only.

BOUNDARY:
- Never grant approval or publish autonomously.
- For video style, script, storyboard or production work, read DESIGN.md and docs/product/video-production-playbook.md within their stated scope.
- Preserve the Campaign's adopted source and explicit author choices. Direction confirmation does not approve candidate static samples or unverified motion. Record any adopted style scope in the Brief through the existing source-revision workflow.

VERIFY:
- Check each output against its acceptance criteria. Fix failures and recheck until met, then return the deliverables and evidence.
- If blocked, finish the unblocked parts and report outstanding checks and causes without substituting another result.`
}
