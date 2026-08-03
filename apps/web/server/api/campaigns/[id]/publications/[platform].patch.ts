import type { PlatformId } from '@yunyoujun/studio-core'
import { PLATFORM_LABELS } from '@yunyoujun/studio-core'
import { createError, defineEventHandler, getRouterParam } from 'h3'
import { assertStudioSameOrigin, requireStudioUser } from '../../../../utils/studio-auth'
import { createStudioReceipt } from '../../../../utils/studio-factories'
import { getStudioRepository } from '../../../../utils/studio-repository'
import { platformSchema, publicationReceiptSchema } from '../../../../utils/studio-schemas'
import { readStudioBody } from '../../../../utils/studio-validation'

export default defineEventHandler(async (event) => {
  assertStudioSameOrigin(event)
  const user = await requireStudioUser(event)
  const campaignId = getRouterParam(event, 'id')
  const platformResult = platformSchema.safeParse(getRouterParam(event, 'platform'))
  if (!campaignId || !platformResult.success)
    throw createError({ statusCode: 400, statusMessage: 'Campaign and platform are required' })

  const input = await readStudioBody(event, publicationReceiptSchema)
  const { repository } = getStudioRepository(event)
  const current = await repository.getCampaign(user.uid, campaignId)
  if (!current)
    throw createError({ statusCode: 404, statusMessage: 'Campaign was not found' })

  const platform: PlatformId = platformResult.data
  if (!current.publications.some(publication => publication.platform === platform))
    throw createError({ statusCode: 404, statusMessage: 'Publication target was not found' })

  const publications = current.publications.map((publication) => {
    return publication.platform === platform
      ? { ...publication, ...input, status: 'published' as const }
      : publication
  })
  const allPublished = publications.every(publication => publication.status === 'published')
  const campaign = await repository.updateCampaign(user.uid, campaignId, current.revision, {
    nextAction: allPublished ? '安排 24 小时首轮反馈采集' : '继续完成剩余平台发布并登记链接',
    publications,
    ...(allPublished ? { stage: 'published' } : {}),
  })
  const receipt = await repository.createReceipt(user.uid, createStudioReceipt({
    campaignId,
    kind: 'publication_recorded',
    outputs: [{ label: PLATFORM_LABELS[platform], url: input.url, value: input.url }],
    summary: `已登记 ${PLATFORM_LABELS[platform]} 发布链接`,
  }))

  return { campaign, receipt }
})
