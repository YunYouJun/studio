import { describe, expect, it } from 'vitest'
import { getCampaignProgress } from './campaigns'

describe('getCampaignProgress', () => {
  it('maps the first stage to the first progress step', () => {
    expect(getCampaignProgress('draft')).toBe(20)
  })

  it('maps the final stage to completion', () => {
    expect(getCampaignProgress('measuring')).toBe(100)
  })
})
