import type { CampaignWorkspace } from '@yunyoujun/studio-core'
import { describe, expect, it } from 'vitest'
import { MemoryCampaignWorkspaceStore } from './memory-workspace'

function workspace(updatedAt = '2026-08-18T12:00:00.000Z'): CampaignWorkspace {
  return {
    assets: [],
    campaignId: 'memory-content',
    handoffs: [],
    publications: [],
    schemaVersion: 1,
    updatedAt,
  }
}

describe('memoryCampaignWorkspaceStore', () => {
  it('keeps create retries idempotent without overwriting existing content', async () => {
    const store = new MemoryCampaignWorkspaceStore()
    const first = await store.checkpoint({ message: 'feat(content): add workspace', ownerUid: 'owner', workspace: workspace() })

    expect(await store.checkpoint({ message: 'feat(content): retry workspace', ownerUid: 'owner', workspace: workspace() })).toEqual(first)
    await expect(store.checkpoint({
      message: 'feat(content): replace workspace',
      ownerUid: 'owner',
      workspace: workspace('2026-08-18T13:00:00.000Z'),
    })).rejects.toThrow('already exists')
  })
})
