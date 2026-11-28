import type { H3Event } from 'h3'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { getCampaignWorkspaceStore } from './campaign-workspace-resolver'

const state = vi.hoisted(() => ({
  config: {
    studioContentDriver: 'local',
    studioStorageDriver: 'local',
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

  it('rejects unsupported content drivers', () => {
    state.config.studioStorageDriver = 'local'
    state.config.studioContentDriver = 'unknown'
    expect(() => getCampaignWorkspaceStore({} as H3Event)).toThrow(/Studio content driver "unknown" is invalid/u)
  })

  it('uses Nitro studio storage when local or memory driver is configured', () => {
    state.config.studioStorageDriver = 'local'
    state.config.studioContentDriver = 'local'

    const resolved = getCampaignWorkspaceStore({} as H3Event)
    expect(resolved.driver).toBe('local')
    expect(state.useStorage).toHaveBeenCalledWith('studio')

    state.config.studioContentDriver = 'memory'
    expect(getCampaignWorkspaceStore({} as H3Event).driver).toBe('memory')
  })
})
