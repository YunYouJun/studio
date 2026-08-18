import type { PlatformId } from '@yunyoujun/studio-core'
import { PLATFORM_LABELS } from '@yunyoujun/studio-core'
import { createError, defineEventHandler, getRouterParam } from 'h3'
import { assertCampaignPublicationAuthorizedByArchive, recordArchiveDeliverablePublished } from '../../../../utils/campaign-archive-workflows'
import { assertStudioSameOrigin, requireStudioUser } from '../../../../utils/studio-auth'
import { createStudioReceipt } from '../../../../utils/studio-factories'
import { getStudioRepository } from '../../../../utils/studio-repository'
import { platformSchema, publicationReceiptSchema } from '../../../../utils/studio-schemas'
import { readStudioBody } from '../../../../utils/studio-validation'
import { recordCampaignPublication } from '../../../../utils/studio-workflows'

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
  const approvedArchive = assertCampaignPublicationAuthorizedByArchive(
    current,
    await repository.listCampaignArchives(user.uid, campaignId),
    platform,
  )

  const { expectedRevision, ...publicationInput } = input
  const update = recordCampaignPublication(current, expectedRevision, platform, publicationInput, new Date(), { archiveAuthorized: true })
  const campaign = await repository.updateCampaign(user.uid, campaignId, expectedRevision, update)
  const archive = recordArchiveDeliverablePublished(approvedArchive, `platform:${platform}`, {
    publishedAt: input.publishedAt,
    url: input.url,
  })
  await repository.updateCampaignArchive(user.uid, archive.archiveId, approvedArchive.status, archive)
  const publication = campaign.publications.find(candidate => candidate.platform === platform)
  const receipt = await repository.createReceipt(user.uid, createStudioReceipt({
    campaignId,
    kind: 'publication_recorded',
    outputs: [
      { label: PLATFORM_LABELS[platform], url: input.url, value: input.url },
      { label: 'Archive ID', value: approvedArchive.archiveId },
      ...(publication?.approval
        ? [{ label: 'Approval ID', value: publication.approval.approvalId }]
        : []),
    ],
    summary: `已登记 ${PLATFORM_LABELS[platform]} 发布链接`,
  }))

  return { archive, campaign, receipt }
})
