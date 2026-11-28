import type { H3Event } from 'h3'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { getCampaignWorkspaceStore } from './campaign-workspace-resolver'

const state = vi.hoisted(() => ({
  config: {
    studioCloudbaseEnvId: 'test-env',
    studioContentDriver: 'memory',
    studioStorageDriver: 'cloudbase',
  },
  useStorage: vi.fn((_name: string) => ({
    getItem: async () => null,
    setItem: async () => {},
  })),
}))

vi.mock('#imports', () => ({
  useRuntimeConfig: () => state.config,
}))
vi.mock('nitropack/runtime', () => ({
  useStorage: (name: string) => state.useStorage(name),
}))

describe('campaign-workspace-resolver', () => {
  afterEach(() => {
    vi.clearAllMocks()
  })

  it('rejects incompatible cloudbase control storage with memory workspace snapshots', () => {
    state.config.studioStorageDriver = 'cloudbase'
    state.config.studioContentDriver = 'memory'
    expect(() => getCampaignWorkspaceStore({} as H3Event)).toThrow(/CloudBase control storage cannot use memory workspace snapshots/u)
  })

  it('uses Nitro studio storage directly when both storage and content use memory driver', async () => {
    state.config.studioStorageDriver = 'memory'
    state.config.studioContentDriver = 'memory'

    const resolved = getCampaignWorkspaceStore({} as H3Event)
    expect(resolved.driver).toBe('memory')
    expect(state.useStorage).toHaveBeenCalledWith('studio')
  })
})
