import { describe, expect, it } from 'vitest'
import {
  createCampaignArchiveVersion,
  createCampaignArchiveZipName,
  getCampaignArchiveDay,
  getNextCampaignArchiveVersion,
  parseCampaignArchiveVersion,
} from './campaign-archive-version'

describe('campaign archive calendar versions', () => {
  it('uses the Asia/Shanghai calendar day', () => {
    expect(getCampaignArchiveDay(new Date('2026-08-16T16:00:00.000Z'))).toBe('2026.08.17')
    expect(createCampaignArchiveVersion(3, new Date('2026-08-16T16:00:00.000Z'))).toBe('2026.08.17.3')
  })

  it('parses valid versions and rejects impossible dates', () => {
    expect(parseCampaignArchiveVersion('2026.08.17.12')).toEqual({ day: '2026.08.17', sequence: 12 })
    expect(() => parseCampaignArchiveVersion('2026.02.30.1')).toThrow('invalid calendar date')
    expect(() => createCampaignArchiveVersion(0)).toThrow('positive integer')
  })

  it('uses the same version in the portable ZIP filename', () => {
    expect(createCampaignArchiveZipName('campaign/example', '2026.08.17.2'))
      .toBe('campaign-campaign-example-2026.08.17.2.zip')
  })

  it('allocates the next per-Campaign sequence for the Shanghai day', () => {
    expect(getNextCampaignArchiveVersion(
      ['2026.08.16.9', '2026.08.17.1', '2026.08.17.3'],
      new Date('2026-08-17T02:00:00.000Z'),
    )).toBe('2026.08.17.4')
  })
})
