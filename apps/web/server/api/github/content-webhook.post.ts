import { randomUUID } from 'node:crypto'
import { createError, defineEventHandler, getHeader, readRawBody } from 'h3'
import { useRuntimeConfig } from '#imports'
import { verifyGitHubWebhookSignature } from '../../utils/github-webhook'
import { getStudioRepository } from '../../utils/studio-repository'

interface GitHubPushPayload {
  after?: string
  ref?: string
  repository?: { full_name?: string }
}

export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig(event)
  const secret = String(config.studioGithubWebhookSecret || '')
  const body = await readRawBody(event, 'utf8') ?? ''
  if (!verifyGitHubWebhookSignature(body, getHeader(event, 'x-hub-signature-256') ?? '', secret))
    throw createError({ statusCode: 401, statusMessage: 'GitHub webhook signature is invalid' })

  const deliveryId = getHeader(event, 'x-github-delivery') ?? ''
  if (!deliveryId)
    throw createError({ statusCode: 400, statusMessage: 'GitHub webhook delivery ID is required' })
  const eventName = getHeader(event, 'x-github-event')
  if (eventName !== 'push')
    return { accepted: false, reason: 'ignored_event' }

  let payload: GitHubPushPayload
  try {
    payload = JSON.parse(body) as GitHubPushPayload
  }
  catch {
    throw createError({ statusCode: 400, statusMessage: 'GitHub webhook body is invalid' })
  }
  const repositoryName = String(config.studioContentRepository || '')
  const branch = String(config.studioContentBranch || 'main')
  if (payload.repository?.full_name !== repositoryName || payload.ref !== `refs/heads/${branch}`)
    return { accepted: false, reason: 'ignored_repository_or_branch' }

  const ownerUid = String(config.studioContentOwnerUid || '')
  if (!ownerUid)
    throw createError({ statusCode: 503, statusMessage: 'Studio content owner is not configured' })
  const { repository } = getStudioRepository(event)
  const invocationId = `github-push:${deliveryId}`
  const existing = await repository.getReceiptByInvocationId(ownerUid, invocationId)
  if (existing)
    return { accepted: true, duplicate: true, reconcile: existing.outputs }

  const reconcile = await repository.reconcileCampaignContents(ownerUid)
  const after = payload.after ?? ''
  await repository.createReceipt(ownerUid, {
    artifacts: [],
    createdAt: new Date().toISOString(),
    id: randomUUID(),
    invocationId,
    kind: 'campaign_updated',
    outputs: [
      { label: 'Updated', value: reconcile.updated.join(', ') || 'none' },
      { label: 'Unchanged', value: String(reconcile.unchanged.length) },
      { label: 'Errors', value: String(reconcile.errors.length) },
      ...(after ? [{ label: 'Git commit', value: after }] : []),
    ],
    requiresApproval: false,
    retryable: reconcile.errors.length > 0,
    status: reconcile.errors.length ? 'requires_action' : 'succeeded',
    summary: `Reconciled Studio content after GitHub push ${deliveryId}`,
    warnings: reconcile.errors.map(error => `${error.campaignId}: ${error.message}`),
  })
  return { accepted: true, duplicate: false, reconcile }
})
