import type { Campaign } from '@yunyoujun/studio-core'
import type { z } from 'zod'
import type { productionAdoptionSchema } from './production-schemas'
import { createHash } from 'node:crypto'
import { invalidatePublicationApprovals } from '@yunyoujun/studio-core'
import { createError } from 'h3'
import { assertProductionRevision } from './production-workflows'
import { createCampaignContentSource } from './studio-factories'
import { updateCampaignContentSchema } from './studio-schemas'
import { assertCampaignHasNoActiveDispatch } from './studio-workflows'

/** Prepare an exact, reviewable text adoption; the preview never writes state. */
export function prepareProductionAdoption(campaign: Campaign, input: z.infer<typeof productionAdoptionSchema>, now = new Date()) {
  assertProductionRevision(campaign, input.expectedRevision)
  assertCampaignHasNoActiveDispatch(campaign)
  if ((campaign.content?.sourceRevision ?? 0) !== input.expectedSourceRevision)
    throw createError({ statusCode: 409, statusMessage: 'Source changed; preview the adoption again' })
  if (Date.parse(input.source.retrievedAt) > now.getTime())
    throw createError({ statusCode: 400, statusMessage: 'Source retrieval time cannot be in the future' })
  const { mode: _mode, proposalHash: _hash, ...proposal } = input
  const proposalHash = createHash('sha256').update(JSON.stringify({ campaignId: campaign.id, ...proposal })).digest('hex')
  const changes = (['brief', 'script', 'storyboard'] as const).map(kind => ({
    after: input[kind],
    before: campaign.content?.[kind].markdown ?? '',
    changed: input[kind] !== (campaign.content?.[kind].markdown ?? ''),
    kind,
  }))
  if (!changes.some(item => item.changed))
    throw createError({ statusCode: 409, statusMessage: 'Production text is unchanged' })
  return { changes, proposalHash }
}

/** Adopt only the previewed text, preserving assets and marking older videos as drafts. */
export function applyProductionAdoption(campaign: Campaign, input: z.infer<typeof productionAdoptionSchema>, now = new Date()) {
  const preview = prepareProductionAdoption(campaign, input, now)
  if (input.mode !== 'apply' || input.proposalHash !== preview.proposalHash)
    throw createError({ statusCode: 409, statusMessage: 'Preview this exact adoption before applying it' })
  const provenance = { ...input.source, adoptedAt: now.toISOString() }
  const document = (kind: 'brief' | 'script' | 'storyboard', label: string) => ({ label, markdown: input[kind], provenance })
  const source = updateCampaignContentSchema.parse({
    brief: document('brief', 'Brief'),
    expectedRevision: input.expectedRevision,
    expectedSourceRevision: input.expectedSourceRevision,
    script: document('script', '脚本'),
    storyboard: document('storyboard', '分镜'),
    variants: campaign.content?.variants ?? [],
    videoPreviews: (campaign.content?.videoPreviews ?? []).map(item => ({ ...item, status: 'draft' })),
  })
  const content = createCampaignContentSource(source, input.expectedSourceRevision + 1, now)
  return {
    content,
    nextAction: '核对采用的制作稿与素材，重新确认已有视频是否适用',
    publications: invalidatePublicationApprovals(campaign.publications),
  }
}
