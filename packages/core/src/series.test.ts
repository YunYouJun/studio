import type { Campaign } from './types'
import { describe, expect, it } from 'vitest'
import { defaultContentSeries, getNextSeriesEpisodeNumber, getSeriesCampaigns, getSeriesVoiceoverProfile } from './series'

function createCampaign(id: string, episodeNumber?: number): Campaign {
  return {
    assets: [],
    createdAt: '2026-08-10T00:00:00+08:00',
    id,
    nextAction: 'Prepare the episode',
    projectUrl: `https://example.com/${id}`,
    publications: [{ platform: 'bilibili', status: 'planned' }],
    revision: 1,
    ...(episodeNumber
      ? { series: { episodeNumber, seriesId: 'xiaoyun-dream-workshop' } }
      : {}),
    stage: 'draft',
    summary: id,
    targetPlatforms: ['bilibili'],
    title: id,
    updatedAt: '2026-08-10T00:00:00+08:00',
  }
}

describe('content series', () => {
  it('configures the Xiaoyun default and long-form voice direction', () => {
    expect(defaultContentSeries[0]?.voiceoverProfile).toEqual({
      defaultVoice: {
        label: '小云·俏皮萌妹',
        speed: 1,
        voiceId: 'qiaopi_mengmei',
        voiceKind: 'preset',
      },
      longFormVoice: {
        label: '小云·甜美女性',
        speed: 1,
        voiceId: 'female-tianmei',
        voiceKind: 'preset',
      },
      model: 'speech-2.8-hd',
      provider: 'minimax',
    })

    const seededSeries = defaultContentSeries[0]
    expect(seededSeries).toBeDefined()
    if (!seededSeries)
      return
    const legacySeries = { ...seededSeries, voiceoverProfile: undefined }
    expect(getSeriesVoiceoverProfile(legacySeries)?.defaultVoice.voiceId).toBe('qiaopi_mengmei')
  })

  it('sorts episodes and derives the next episode number', () => {
    const campaigns = [createCampaign('second', 2), createCampaign('standalone'), createCampaign('first', 1)]

    expect(getSeriesCampaigns(campaigns, 'xiaoyun-dream-workshop').map(campaign => campaign.id)).toEqual(['first', 'second'])
    expect(getNextSeriesEpisodeNumber(campaigns, 'xiaoyun-dream-workshop')).toBe(3)
  })
})
