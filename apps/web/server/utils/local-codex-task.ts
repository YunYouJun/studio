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

BOUNDARY:
- For video style, script, storyboard or production work, read DESIGN.md and docs/product/video-production-playbook.md within their stated scope.
- Preserve the Campaign's adopted source and explicit author choices. Direction confirmation does not approve candidate static samples or unverified motion. Record any adopted style scope in the Brief through the existing source-revision workflow.

VERIFY:
- Run the smallest relevant objective checks for your deliverables (tests, typecheck/lint, receipt/QC scripts, or native full-clip audiovisual render review) and report exact commands and outcomes.
- If a blocker hits one part, finish the unblocked parts and explain exactly what remains and why without substituting a different result.`
}
