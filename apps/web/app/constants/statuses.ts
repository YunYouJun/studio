import type { CampaignStage, PublicationStatus } from '@yunyoujun/studio-core'

export type SemanticBadgeVariant = 'danger' | 'draft' | 'info' | 'muted' | 'signal' | 'success' | 'warning'

export const CAMPAIGN_STAGE_BADGE_VARIANTS: Record<CampaignStage, SemanticBadgeVariant> = {
  archived: 'muted',
  candidate: 'draft',
  draft: 'draft',
  measuring: 'warning',
  prepared: 'info',
  published: 'success',
  queued: 'warning',
  recorded: 'signal',
}

export const PUBLICATION_STATUS_BADGE_VARIANTS: Record<PublicationStatus, SemanticBadgeVariant> = {
  scheduled: 'muted',
  approved: 'signal',
  failed: 'danger',
  planned: 'draft',
  published: 'success',
  publishing: 'info',
  ready: 'warning',
}
