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
  const { expectedRevision: _revision, expectedSourceRevision, ...source } = input.content
  const content = createCampaignContentSource(source, expectedSourceRevision + 1)
  const productionTextChanged = (['brief', 'script', 'storyboard'] as const).some(kind => content[kind].contentHash !== current.content?.[kind].contentHash)
    || JSON.stringify(content.variants.map(item => item.contentHash)) !== JSON.stringify(current.content?.variants.map(item => item.contentHash))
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
    const evidence = preview.production
    if (!evidence)
      continue
    if (preview.status !== 'draft' && productionTextChanged)
      throw createError({ statusCode: 409, statusMessage: 'Adopt changed production text before verifying and importing its video' })
    const verification = evidence.verification
    const asset = preview.assetId ? assets.get(preview.assetId) : undefined
    const ratio = preview.aspectRatio === '16:9' ? 16 / 9 : 9 / 16
    if (asset?.sha256?.toLowerCase() !== verification.sha256.toLowerCase()
      || verification.durationMs !== preview.durationMs
      || Math.abs(verification.width / verification.height - ratio) > 0.01) {
      throw createError({ statusCode: 400, statusMessage: 'Video evidence must match the imported bytes, duration and aspect ratio' })
    }
    if (evidence.subtitleAssetId && assets.get(evidence.subtitleAssetId)?.kind !== 'subtitle')
      throw createError({ statusCode: 400, statusMessage: 'Video subtitle must reference a registered subtitle asset' })
    const previous = current.content?.videoPreviews.find(item => item.id === preview.id)
    const retained = previous && (previous.status !== 'draft' || preview.status === 'draft') && previous.assetId === preview.assetId && JSON.stringify(previous.production) === JSON.stringify(evidence)
    if (!retained && (evidence.inputSourceRevision !== current.content?.sourceRevision || evidence.inputContentHash !== current.content?.contentHash))
      throw createError({ statusCode: 409, statusMessage: 'Video was produced from another source; regenerate the receipt from the current production snapshot' })
    if (!retained && evidence.inputAssets.some(inputAsset => !current.assets.some(item => item.assetId === inputAsset.assetId && item.sha256?.toLowerCase() === inputAsset.sha256.toLowerCase())))
      throw createError({ statusCode: 409, statusMessage: 'Video input assets no longer match the campaign' })
  }
  return {
    assets: [...assets.values()],
    content,
    nextAction: `审阅 SOURCE REV ${content.sourceRevision} 的母版、脚本、分镜及素材`,
    publications: invalidatePublicationApprovals(current.publications),
  }
}
