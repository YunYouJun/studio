import type { Campaign, Publication } from './types'

export function getCampaignSourceRevision(campaign: Campaign): number {
  return campaign.content?.sourceRevision ?? campaign.revision
}

export function isPublicationPackCurrent(campaign: Campaign, publication: Publication): boolean {
  if (!publication.pack)
    return false
  if (!campaign.content)
    return true
  return publication.pack.sourceRevision === campaign.content.sourceRevision
}

export function hasAlignedCampaignContent(campaign: Campaign): boolean {
  const content = campaign.content
  if (!content)
    return false

  const sourceRevision = content.sourceRevision
  return [content.brief, content.script, content.storyboard, ...content.videoPreviews, ...content.variants]
    .every(artifact => artifact.sourceRevision === sourceRevision)
}
