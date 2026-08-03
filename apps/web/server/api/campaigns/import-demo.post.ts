import { demoCampaigns } from '@yunyoujun/studio-core'
import { defineEventHandler } from 'h3'
import { assertStudioSameOrigin, requireStudioUser } from '../../utils/studio-auth'
import { createStudioReceipt } from '../../utils/studio-factories'
import { getStudioRepository } from '../../utils/studio-repository'

export default defineEventHandler(async (event) => {
  assertStudioSameOrigin(event)
  const user = await requireStudioUser(event)
  const { repository } = getStudioRepository(event)
  const imported: string[] = []

  for (const campaign of demoCampaigns) {
    const existing = await repository.getCampaign(user.uid, campaign.id)
    if (existing)
      continue
    await repository.createCampaign(user.uid, campaign)
    await repository.createReceipt(user.uid, createStudioReceipt({
      campaignId: campaign.id,
      kind: 'campaign_created',
      summary: `导入示例项目：${campaign.title}`,
    }))
    imported.push(campaign.id)
  }

  return { imported, total: imported.length }
})
