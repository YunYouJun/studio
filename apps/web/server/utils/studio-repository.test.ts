import type { Campaign } from '@yunyoujun/studio-core'
import type { H3Event } from 'h3'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryCampaignWorkspaceStore } from './memory-workspace'
import { getStudioRepository } from './studio-repository'

const state = vi.hoisted(() => ({
  storage: {
    getItem: async (_key: string) => null as unknown,
    setItem: async (_key: string, _value: unknown) => {},
  },
  workspace: undefined as unknown,
}))
vi.mock('#imports', () => ({
  useRuntimeConfig: () => ({ studioStorageDriver: 'memory' }),
}))
vi.mock('nitropack/runtime', () => ({
  useStorage: () => state.storage,
}))
vi.mock('./campaign-workspace-resolver', () => ({ getCampaignWorkspaceStore: () => ({ store: state.workspace }) }))

beforeEach(() => {
  state.workspace = new MemoryCampaignWorkspaceStore()
  const items = new Map<string, unknown>()
  state.storage = {
    getItem: async (key: string) => structuredClone(items.get(key) ?? null),
    setItem: async (key: string, value: unknown) => { items.set(key, structuredClone(value)) },
  }
})

describe('operational updates and content checkpoints', () => {
  it('keeps the exact Git pointer across successive control-only edits and still checkpoints content changes', async () => {
    const repository = getStudioRepository({} as H3Event).repository
    const campaign: Campaign = {
      id: 'control-test',
      title: 'Test',
      summary: 'Verified facts',
      nextAction: 'Prepare',
      projectUrl: 'https://example.com',
      revision: 1,
      stage: 'draft',
      targetPlatforms: ['x'],
      publications: [{ platform: 'x', status: 'planned' }],
      assets: [],
      createdAt: '2026-09-01T00:00:00Z',
      updatedAt: '2026-09-01T00:00:00Z',
    }
    await repository.createCampaign('owner', campaign)
    const initial = await repository.getCampaignWorkspace('owner', campaign.id)
    await repository.updateCampaign('owner', campaign.id, 1, { nextAction: 'Review' })
    await repository.updateCampaign('owner', campaign.id, 2, { measurements: [], reviewNotes: [] })
    expect((await repository.getCampaignWorkspace('owner', campaign.id))?.contentRef).toEqual(initial?.contentRef)
    expect((await repository.getCampaign('owner', campaign.id))?.revision).toBe(3)
    await expect(repository.updateCampaign('owner', campaign.id, 1, { nextAction: 'Stale' })).rejects.toMatchObject({ statusCode: 409 })
    await repository.updateCampaign('owner', campaign.id, 3, { assets: [{ assetId: 'image', provider: 'drive', kind: 'image', label: 'Image', sha256: 'a'.repeat(64) }] })
    expect((await repository.getCampaignWorkspace('owner', campaign.id))?.contentRef.commitSha).not.toBe(initial?.contentRef.commitSha)
    expect(await repository.getCampaign('other-owner', campaign.id)).toBeUndefined()
  })

  it('does not block future content edits when an earlier content update loses control CAS', async () => {
    const storageItems = new Map<string, unknown>()
    let simulateLostRaceOnce = false
    state.storage = {
      getItem: async (key: string) => structuredClone(storageItems.get(key) ?? null),
      setItem: async (key: string, value: unknown) => {
        if (simulateLostRaceOnce && key.startsWith('campaign-controls:')) {
          simulateLostRaceOnce = false
          throw Object.assign(new Error('Simulated concurrent control CAS loss'), { statusCode: 409 })
        }
        storageItems.set(key, structuredClone(value))
      },
    }

    const repository = getStudioRepository({} as H3Event).repository
    const campaign: Campaign = {
      id: 'orphan-recovery',
      title: 'Test',
      summary: 'Verified facts',
      nextAction: 'Prepare',
      projectUrl: 'https://example.com',
      revision: 1,
      stage: 'draft',
      targetPlatforms: ['x'],
      publications: [{ platform: 'x', status: 'planned' }],
      assets: [],
      createdAt: '2026-09-01T00:00:00Z',
      updatedAt: '2026-09-01T00:00:00Z',
    }
    await repository.createCampaign('owner', campaign)

    // Control-only edit advances revision from 1 to 2 while keeping original contentRef.
    await repository.updateCampaign('owner', campaign.id, 1, { nextAction: 'Control won' })

    // Next content edit succeeds in workspaces.checkpoint(...) (writing an orphan snapshot),
    // then loses at controls.updateCampaignControl(...).
    simulateLostRaceOnce = true
    await expect(repository.updateCampaign('owner', campaign.id, 2, {
      assets: [{ assetId: 'orphan', provider: 'drive', kind: 'image', label: 'Orphan', sha256: 'b'.repeat(64) }],
    })).rejects.toMatchObject({ statusCode: 409 })

    // Subsequent valid content edit at revision 2 must recover cleanly without getting stuck on 409.
    const updated = await repository.updateCampaign('owner', campaign.id, 2, {
      assets: [{ assetId: 'winner', provider: 'drive', kind: 'image', label: 'Winner', sha256: 'c'.repeat(64) }],
    })
    expect(updated.revision).toBe(3)
    expect(updated.assets[0]?.assetId).toBe('winner')
  })

  it('rejects reading legacy git-backed campaign controls with an actionable 503 error', async () => {
    const storageItems = new Map<string, unknown>([
      ['campaign-controls:owner', [{
        contentRef: {
          branch: 'main',
          commitSha: 'a'.repeat(40),
          path: 'campaigns/legacy-git',
          provider: 'git',
          repository: 'YunYouJun/studio-content',
          treeSha: 'b'.repeat(40),
        },
        createdAt: '2026-09-01T00:00:00Z',
        id: 'legacy-git',
        nextAction: 'Migrate',
        projectUrl: 'https://example.com',
        publications: [{ platform: 'x', status: 'planned' }],
        revision: 1,
        stage: 'draft',
        summary: 'Legacy',
        targetPlatforms: ['x'],
        title: 'Legacy',
        updatedAt: '2026-09-01T00:00:00Z',
      }]],
    ])
    state.storage = {
      getItem: async (key: string) => structuredClone(storageItems.get(key) ?? null),
      setItem: async (key: string, value: unknown) => { storageItems.set(key, structuredClone(value)) },
    }
    const repository = getStudioRepository({} as H3Event).repository
    await expect(repository.getCampaign('owner', 'legacy-git')).rejects.toMatchObject({
      statusCode: 503,
      statusMessage: expect.stringContaining('retired Git snapshot'),
    })
  })

  it('serializes parallel updateCampaign, createCampaign, handoff updates, and control mutations against delayed storage', async () => {
    const storageItems = new Map<string, unknown>()
    state.storage = {
      getItem: async (key: string) => {
        await Promise.resolve()
        return structuredClone(storageItems.get(key) ?? null)
      },
      setItem: async (key: string, value: unknown) => {
        await Promise.resolve()
        storageItems.set(key, structuredClone(value))
      },
    }

    const repository = getStudioRepository({} as H3Event).repository
    const campaign: Campaign = {
      id: 'race-test',
      title: 'Test',
      summary: 'Verified facts',
      nextAction: 'Initial',
      projectUrl: 'https://example.com',
      revision: 1,
      stage: 'draft',
      targetPlatforms: ['x'],
      publications: [{ platform: 'x', status: 'planned' }],
      assets: [],
      createdAt: '2026-09-01T00:00:00Z',
      updatedAt: '2026-09-01T00:00:00Z',
    }
    const [createFirst, createSecond] = await Promise.allSettled([
      repository.createCampaign('owner', campaign),
      repository.createCampaign('owner', campaign),
    ])
    expect(createFirst.status).toBe('fulfilled')
    expect(createSecond.status).toBe('rejected')
    expect((createSecond as PromiseRejectedResult).reason).toMatchObject({ statusCode: 409 })

    const [first, second] = await Promise.allSettled([
      repository.updateCampaign('owner', campaign.id, 1, { nextAction: 'First' }),
      repository.updateCampaign('owner', campaign.id, 1, { nextAction: 'Second' }),
    ])
    expect(first.status).toBe('fulfilled')
    expect(second.status).toBe('rejected')
    expect((first as PromiseFulfilledResult<Campaign>).value.revision).toBe(2)
    expect((second as PromiseRejectedResult).reason).toMatchObject({ statusCode: 409 })
    expect((await repository.getCampaign('owner', campaign.id))?.revision).toBe(2)

    const [handoffResult, updateResult] = await Promise.allSettled([
      repository.updateCampaignHandoffs('owner', campaign.id, 2, [{
        assetIds: [],
        body: 'QQ handoff',
        destinationUrl: 'https://example.com/qq',
        id: 'handoff-1',
        title: 'QQ Group',
      }]),
      repository.updateCampaign('owner', campaign.id, 2, { nextAction: 'Compete with handoff' }),
    ])
    expect(handoffResult.status).toBe('fulfilled')
    expect(updateResult.status).toBe('rejected')
    expect((handoffResult as PromiseFulfilledResult<Campaign>).value.revision).toBe(3)
    expect((updateResult as PromiseRejectedResult).reason).toMatchObject({ statusCode: 409 })
    expect((await repository.getCampaign('owner', campaign.id))?.revision).toBe(3)

    await Promise.all([
      repository.createReceipt('owner', {
        artifacts: [],
        createdAt: '2026-09-01T00:01:00Z',
        id: 'receipt-1',
        invocationId: 'inv-1',
        kind: 'campaign_updated',
        outputs: [],
        requiresApproval: false,
        retryable: false,
        status: 'succeeded',
        summary: 'First receipt',
        warnings: [],
      }),
      repository.createReceipt('owner', {
        artifacts: [],
        createdAt: '2026-09-01T00:02:00Z',
        id: 'receipt-2',
        invocationId: 'inv-2',
        kind: 'campaign_updated',
        outputs: [],
        requiresApproval: false,
        retryable: false,
        status: 'succeeded',
        summary: 'Second receipt',
        warnings: [],
      }),
    ])
    expect(await repository.listReceipts('owner', 10)).toHaveLength(2)
  })
})
