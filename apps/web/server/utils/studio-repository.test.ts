import type { Campaign } from '@yunyoujun/studio-core'
import type { H3Event } from 'h3'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryCampaignWorkspaceStore } from './memory-workspace'
import { getStudioRepository } from './studio-repository'

const state = vi.hoisted(() => ({ workspace: undefined as unknown }))
vi.mock('#imports', () => ({ useRuntimeConfig: () => ({ studioStorageDriver: 'memory' }) }))
vi.mock('./campaign-workspace-resolver', () => ({ getCampaignWorkspaceStore: () => ({ store: state.workspace }) }))

beforeEach(() => {
  state.workspace = new MemoryCampaignWorkspaceStore()
  const items = new Map<string, unknown>()
  vi.stubGlobal('useStorage', () => ({
    getItem: async (key: string) => structuredClone(items.get(key)),
    setItem: async (key: string, value: unknown) => { items.set(key, structuredClone(value)) },
  }))
})
afterEach(() => {
  vi.unstubAllGlobals()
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
})
