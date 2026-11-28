import type { CampaignWorkspace } from '@yunyoujun/studio-core'
import type { StudioWorkspaceStorage } from './campaign-workspace-store'
import { CAMPAIGN_WORKSPACE_SCHEMA_VERSION } from '@yunyoujun/studio-core'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createStorageCampaignWorkspaceStore } from './memory-workspace'

const items = new Map<string, unknown>()
let failNextRevisionWrite = false
let testStorage: StudioWorkspaceStorage

function workspace(overrides: Partial<CampaignWorkspace> = {}): CampaignWorkspace {
  return {
    assets: [],
    campaignId: 'storage-test',
    handoffs: [],
    publications: [],
    schemaVersion: CAMPAIGN_WORKSPACE_SCHEMA_VERSION,
    updatedAt: '2026-11-28T00:00:00.000Z',
    ...overrides,
  }
}

beforeEach(() => {
  items.clear()
  failNextRevisionWrite = false
  testStorage = {
    getItem: async <T>(key: string): Promise<T | null> => {
      await Promise.resolve()
      return structuredClone(items.get(key) ?? null) as T | null
    },
    setItem: async (key: string, value: unknown) => {
      await Promise.resolve()
      if (failNextRevisionWrite && key.startsWith('campaign-workspace-revision:')) {
        failNextRevisionWrite = false
        throw new Error('Injected revision write failure')
      }
      items.set(key, structuredClone(value))
    },
  }
})

afterEach(() => {
  items.clear()
  failNextRevisionWrite = false
})

describe('createStorageCampaignWorkspaceStore', () => {
  it('persists revisions across store instances and enforces expectedContentRef', async () => {
    const storeA = createStorageCampaignWorkspaceStore(testStorage)
    const first = await storeA.checkpoint({
      message: 'feat(content): add storage-test',
      ownerUid: 'owner',
      workspace: workspace(),
    })
    expect(first.contentRef.provider).toBe('memory')

    const second = await storeA.checkpoint({
      expectedContentRef: first.contentRef,
      message: 'feat(content): update storage-test',
      ownerUid: 'owner',
      workspace: workspace({
        handoffs: [{ assetIds: [], body: 'note', destinationUrl: 'https://example.com', id: 'h1', title: 'H1' }],
        updatedAt: '2026-11-28T01:00:00.000Z',
      }),
    })

    // Fresh store instance reads persisted revisions from Nitro storage.
    const storeB = createStorageCampaignWorkspaceStore(testStorage)
    expect((await storeB.read('owner', first.contentRef)).workspace.handoffs).toEqual([])
    expect((await storeB.readHead('owner', 'storage-test')).contentRef).toEqual(second.contentRef)
    await expect(storeB.checkpoint({
      expectedContentRef: { ...first.contentRef, commitSha: '0'.repeat(40) },
      message: 'feat(content): unknown ref',
      ownerUid: 'owner',
      workspace: workspace(),
    })).rejects.toMatchObject({ statusCode: 409 })
  })

  it('serializes concurrent checkpoints across separate request store instances', async () => {
    const store1 = createStorageCampaignWorkspaceStore(testStorage)
    const store2 = createStorageCampaignWorkspaceStore(testStorage)

    const [first, second] = await Promise.all([
      store1.checkpoint({
        message: 'feat(content): campaign-a',
        ownerUid: 'owner',
        workspace: workspace({ campaignId: 'campaign-a' }),
      }),
      store2.checkpoint({
        message: 'feat(content): campaign-b',
        ownerUid: 'owner',
        workspace: workspace({ campaignId: 'campaign-b' }),
      }),
    ])

    expect((await store1.read('owner', first.contentRef)).workspace.campaignId).toBe('campaign-a')
    expect((await store2.read('owner', second.contentRef)).workspace.campaignId).toBe('campaign-b')
  })

  it('never advances head or corrupts other campaigns when writing revision history fails', async () => {
    const store = createStorageCampaignWorkspaceStore(testStorage)
    const first = await store.checkpoint({
      message: 'feat(content): initial',
      ownerUid: 'owner',
      workspace: workspace(),
    })
    const sibling = await store.checkpoint({
      message: 'feat(content): sibling',
      ownerUid: 'owner',
      workspace: workspace({ campaignId: 'other-campaign' }),
    })

    failNextRevisionWrite = true
    await expect(store.checkpoint({
      expectedContentRef: first.contentRef,
      message: 'feat(content): failed write',
      ownerUid: 'owner',
      workspace: workspace({
        handoffs: [{ assetIds: [], body: 'fail', destinationUrl: 'https://example.com', id: 'h2', title: 'H2' }],
        updatedAt: '2026-11-28T02:00:00.000Z',
      }),
    })).rejects.toThrow('Injected revision write failure')

    expect((await store.readHead('owner', 'storage-test')).contentRef).toEqual(first.contentRef)
    expect((await store.read('owner', first.contentRef)).workspace.handoffs).toEqual([])
    expect((await store.readHead('owner', 'other-campaign')).contentRef).toEqual(sibling.contentRef)
    expect(items.has(`campaign-workspace-revision:owner:${first.contentRef.commitSha}`)).toBe(true)
    expect(items.has(`campaign-workspace-revision:owner:${sibling.contentRef.commitSha}`)).toBe(true)
  })

  it('reads legacy aggregate owner maps and writes individual immutable keys on subsequent checkpoint', async () => {
    const legacyStore = createStorageCampaignWorkspaceStore(testStorage)
    const legacyRev = {
      contentRef: {
        branch: 'main',
        commitSha: '1'.repeat(40),
        path: 'campaigns/legacy-map',
        provider: 'memory' as const,
        repository: 'memory',
        treeSha: '2'.repeat(40),
      },
      workspace: workspace({ campaignId: 'legacy-map' }),
    }
    items.set('campaign-workspace-heads:owner', { 'legacy-map': legacyRev })
    items.set('campaign-workspace-revisions:owner', { [legacyRev.contentRef.commitSha]: legacyRev })

    expect((await legacyStore.readHead('owner', 'legacy-map')).contentRef.commitSha).toBe('1'.repeat(40))
    expect((await legacyStore.read('owner', legacyRev.contentRef)).workspace.campaignId).toBe('legacy-map')

    const next = await legacyStore.checkpoint({
      expectedContentRef: legacyRev.contentRef,
      message: 'feat(content): upgrade legacy-map',
      ownerUid: 'owner',
      workspace: workspace({
        campaignId: 'legacy-map',
        handoffs: [{ assetIds: [], body: 'upgraded', destinationUrl: 'https://example.com', id: 'h-up', title: 'Up' }],
        updatedAt: '2026-11-28T03:00:00.000Z',
      }),
    })
    expect(items.has(`campaign-workspace-revision:owner:${next.contentRef.commitSha}`)).toBe(true)
    expect(items.has('campaign-workspace-head:owner:legacy-map')).toBe(true)
  })
})
