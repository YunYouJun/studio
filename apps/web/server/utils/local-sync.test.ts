import { describe, expect, it } from 'vitest'
import { LocalSyncError, normalizeSyncTargets, parseSyncCliPayload, runLocalSync } from './local-sync'

describe('local sync helpers', () => {
  it('validates and deduplicates sync targets', () => {
    expect(normalizeSyncTargets()).toEqual(['control', 'assets', 'models', 'references'])
    expect(normalizeSyncTargets('control,assets,control')).toEqual(['control', 'assets'])
    expect(normalizeSyncTargets(['references'])).toEqual(['references'])
    expect(() => normalizeSyncTargets(['unknown'])).toThrow(LocalSyncError)
  })

  it('never expands an invalid or omitted write selection to all libraries', async () => {
    for (const targets of [undefined, [], '', [''], ['control', null], 2])
      await expect(runLocalSync('', { command: 'push', dryRun: false, targets })).rejects.toMatchObject({ statusCode: 400 })
    expect(await runLocalSync('', { command: 'pull', targets: ['assets'] })).toMatchObject({ dryRun: true, available: false })
    expect(() => parseSyncCliPayload({ command: 'status', targets: ['control'], results: {} }, false)).toThrow(LocalSyncError)
  })

  it('parses scripts/sync/all.mjs JSON output including conflicts and dry-run', () => {
    const parsed = parseSyncCliPayload({
      command: 'pull',
      hasConflicts: true,
      results: {
        assets: {
          conflicts: [{ path: 'psd/demo.psd' }],
          downloaded: [],
          dryRun: true,
          missingLocal: [],
          modifiedLocal: ['psd/demo.psd'],
          newLocal: [],
          overwritten: [],
          skipped: ['psd/a.psd'],
          unchanged: ['psd/a.psd'],
        },
        control: {
          downloaded: ['campaigns/c1.json'],
          dryRun: true,
          missingLocal: [],
          modifiedLocal: [],
          newLocal: [],
          overwritten: [],
          skipped: [],
          unchanged: ['index.json'],
        },
      },
      targets: ['control', 'assets'],
    }, true)

    expect(parsed.available).toBe(true)
    expect(parsed.dryRun).toBe(true)
    expect(parsed.hasConflicts).toBe(true)
    expect(parsed.items[0]?.changes).toEqual([{ label: '下载', paths: ['campaigns/c1.json'] }])
    expect(parsed.items).toEqual([
      expect.objectContaining({ downloaded: 1, target: 'control', unchanged: 1 }),
      expect.objectContaining({ conflicts: ['psd/demo.psd'], modifiedLocal: 1, target: 'assets' }),
    ])
  })
})
