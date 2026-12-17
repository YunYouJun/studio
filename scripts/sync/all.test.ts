import { describe, expect, it } from 'vitest'
import { parseAllSyncArgs, runAllSync, runCli, SYNC_TARGETS } from './all.mjs'

function createMockHandlers(overrides = {}) {
  const calls = []
  const makeTarget = target => ({
    init: async (opts) => {
      calls.push([target, 'init', opts])
      return { dir: `.studio/${target}`, driveRootId: `${target}-root`, manifestState: 'unchanged' }
    },
    status: async (opts) => {
      calls.push([target, 'status', opts])
      return { unchanged: ['a'], newLocal: [], modifiedLocal: [], missingLocal: [] }
    },
    push: async (opts) => {
      calls.push([target, 'push', opts])
      return { dryRun: Boolean(opts.dryRun), uploaded: [], updated: [], skipped: ['a'], missingLocal: [] }
    },
    pull: async (opts) => {
      calls.push([target, 'pull', opts])
      return {
        dryRun: Boolean(opts.dryRun),
        downloaded: [],
        overwritten: [],
        skipped: ['a'],
        hasConflicts: Boolean(overrides[target]?.hasConflicts),
        conflicts: overrides[target]?.conflicts ?? [],
      }
    },
  })

  return {
    calls,
    handlers: {
      control: makeTarget('control'),
      assets: makeTarget('assets'),
      models: makeTarget('models'),
      references: makeTarget('references'),
    },
  }
}

describe('scripts/sync/all', () => {
  it('runs control, assets, models, and references sequentially and forwards options', async () => {
    expect(SYNC_TARGETS).toEqual(['control', 'assets', 'models', 'references'])

    const { calls, handlers } = createMockHandlers()
    const parsed = parseAllSyncArgs(['push', '--dry-run', '--timeout-ms', '15000', '--json'])
    expect(parsed.command).toBe('push')
    expect(parsed.flags.timeoutMs).toBe(15000)

    const result = await runAllSync(parsed.command, parsed.flags, handlers)
    expect(result.targets).toEqual(['control', 'assets', 'models', 'references'])
    expect(calls).toEqual([
      ['control', 'push', { dryRun: true, force: false, timeoutMs: 15000 }],
      ['assets', 'push', { dryRun: true, force: false, timeoutMs: 15000 }],
      ['models', 'push', { dryRun: true, force: false, timeoutMs: 15000 }],
      ['references', 'push', { dryRun: true, force: false, timeoutMs: 15000 }],
    ])
  })

  it('supports --only subset filtering and rejects invalid targets or timeouts', () => {
    const parsed = parseAllSyncArgs(['status', '--only', 'references,control,references'])
    expect(parsed.flags.only).toEqual(['references', 'control'])

    expect(() => parseAllSyncArgs(['status', '--only', 'unknown'])).toThrow(/Unknown sync target: unknown/u)
    expect(() => parseAllSyncArgs(['push', '--timeout-ms', '0'])).toThrow(/Invalid value for --timeout-ms/u)
  })

  it('returns exit code 1 from runCli when any target reports pull conflicts', async () => {
    const { handlers } = createMockHandlers({
      assets: {
        hasConflicts: true,
        conflicts: [{ path: 'psd/demo.psd', localSha256: 'a'.repeat(64), remoteSha256: 'b'.repeat(64) }],
      },
    })

    const code = await runCli(['pull', '--only', 'control,assets'], handlers)
    expect(code).toBe(1)

    const cleanCode = await runCli(['status', '--only', 'control'], handlers)
    expect(cleanCode).toBe(0)
  })
})
