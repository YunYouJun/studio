import { CAMPAIGN_STAGES, PUBLICATION_STATUS_LABELS } from '@yunyoujun/studio-core'
import { describe, expect, it } from 'vitest'
import { CAMPAIGN_STAGE_BADGE_VARIANTS, PUBLICATION_STATUS_BADGE_VARIANTS } from './statuses'

describe('semantic status colors', () => {
  it('maps every campaign and publication status to a badge variant', () => {
    expect(Object.keys(CAMPAIGN_STAGE_BADGE_VARIANTS).sort()).toEqual([...CAMPAIGN_STAGES, 'archived'].sort())
    expect(Object.keys(PUBLICATION_STATUS_BADGE_VARIANTS).sort()).toEqual(Object.keys(PUBLICATION_STATUS_LABELS).sort())
  })

  it('distinguishes planning, active and completed campaign stages', () => {
    expect(CAMPAIGN_STAGE_BADGE_VARIANTS.candidate).toBe('draft')
    expect(CAMPAIGN_STAGE_BADGE_VARIANTS.prepared).toBe('info')
    expect(CAMPAIGN_STAGE_BADGE_VARIANTS.published).toBe('success')
  })
})
