import type { Campaign } from '@yunyoujun/studio-core'
import type { z } from 'zod'
import type { masterReceiptSchema } from './studio-schemas'
import { invalidatePublicationApprovals } from '@yunyoujun/studio-core'
import { createError } from 'h3'
import { createCampaignContentSource } from './studio-factories'
import { assertCampaignHasNoActiveDispatch } from './studio-workflows'

export function importMasterReceipt(current: Campaign, input: z.infer<typeof masterReceiptSchema>) {
  assertCampaignHasNoActiveDispatch(current)
  if (input.campaignId !== current.id)
    throw createError({ statusCode: 400, statusMessage: 'Receipt belongs to another campaign' })
  if (input.content.expectedRevision !== current.revision || input.content.expectedSourceRevision !== (current.content?.sourceRevision ?? 0))
    throw createError({ statusCode: 409, statusMessage: 'Campaign or source changed; regenerate the master receipt' })
  const assets = new Map(current.assets.map(asset => [asset.assetId, asset]))
  for (const asset of input.assets) {
    const existing = assets.get(asset.assetId)
    if (existing && (existing.kind !== asset.kind || (existing.sha256 && existing.sha256.toLowerCase() !== asset.sha256.toLowerCase())))
      throw createError({ statusCode: 409, statusMessage: 'Receipt conflicts with an existing immutable asset' })
    assets.set(asset.assetId, asset)
  }
  if (assets.size > 100)
    throw createError({ statusCode: 400, statusMessage: 'Campaign asset limit exceeded' })
  for (const preview of input.content.videoPreviews) {
    if (preview.status === 'ready' && (!preview.assetId || assets.get(preview.assetId)?.kind !== 'video'))
      throw createError({ statusCode: 400, statusMessage: 'Ready preview must reference a registered video asset' })
  }
  const { expectedRevision: _revision, expectedSourceRevision, ...source } = input.content
  const content = createCampaignContentSource(source, expectedSourceRevision + 1)
  return {
    assets: [...assets.values()],
    content,
    nextAction: `审阅 SOURCE REV ${content.sourceRevision} 的母版、脚本、分镜及素材`,
    publications: invalidatePublicationApprovals(current.publications),
  }
}
