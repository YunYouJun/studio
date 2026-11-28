import type { CampaignWorkspace } from '@yunyoujun/studio-core'
import type { CloudbaseWorkspaceDatabase } from './cloudbase-workspace-types'
import { CAMPAIGN_WORKSPACE_SCHEMA_VERSION } from '@yunyoujun/studio-core'
import { describe, expect, it } from 'vitest'
import { CloudBaseCampaignWorkspaceStore } from './cloudbase-workspace'
import { WORKSPACE_COLLECTION } from './cloudbase-workspace-types'

function createFakeCloudbaseDatabase(options: { rejectDuplicateForever?: boolean, throwDuplicateError?: boolean } = {}): CloudbaseWorkspaceDatabase {
  const collections = new Map<string, Array<Record<string, unknown>>>()

  return {
    collection(name: string) {
      if (!collections.has(name))
        collections.set(name, [])
      const rows = collections.get(name)!

      function buildQuery(
        filters: Record<string, unknown>,
        sortSpec?: { direction: 'asc' | 'desc', field: string },
        limitSize?: number,
      ) {
        return {
          where(nextFilter: Record<string, unknown>) {
            return buildQuery({ ...filters, ...nextFilter }, sortSpec, limitSize)
          },
          orderBy(field: string, direction: 'asc' | 'desc') {
            return buildQuery(filters, { direction, field }, limitSize)
          },
          limit(size: number) {
            return buildQuery(filters, sortSpec, size)
          },
          async get() {
            let matched = rows.filter(row => Object.entries(filters).every(([key, value]) => row[key] === value))
            if (sortSpec) {
              matched = [...matched].sort((left, right) => {
                const a = Number(left[sortSpec.field] ?? 0)
                const b = Number(right[sortSpec.field] ?? 0)
                return sortSpec.direction === 'desc' ? b - a : a - b
              })
            }
            if (limitSize !== undefined)
              matched = matched.slice(0, limitSize)
            return { data: matched.map(row => structuredClone(row)) }
          },
        }
      }

      const root = buildQuery({})
      return {
        ...root,
        async add(document: Record<string, unknown>) {
          if (options.throwDuplicateError)
            throw Object.assign(new Error('E11000 duplicate key error collection: studio_campaign_workspaces'), { code: 'DATABASE_DUPLICATE_KEY' })
          if (options.rejectDuplicateForever)
            return { code: 'DUPLICATE_SEQUENCE', message: 'Duplicate sequence' }
          const duplicateSequence = rows.some(row => (
            row.ownerUid === document.ownerUid
            && row.campaignId === document.campaignId
            && row.sequence === document.sequence
          ))
          if (duplicateSequence)
            return { code: 'DUPLICATE_SEQUENCE', message: 'Duplicate sequence' }
          rows.push(structuredClone(document))
          return {}
        },
      }
    },
  }
}

function makeWorkspace(overrides: Partial<CampaignWorkspace> = {}): CampaignWorkspace {
  return {
    assets: [],
    campaignId: 'demo-campaign',
    handoffs: [],
    publications: [{
      pack: {
        assetIds: [],
        body: 'Initial pack body',
        contentHash: 'a'.repeat(64),
        preparedAt: '2026-11-28T00:00:00.000Z',
        sourceRevision: 1,
        summary: 'Summary',
        tags: ['studio'],
        title: 'Title',
      },
      platform: 'x',
    }],
    schemaVersion: CAMPAIGN_WORKSPACE_SCHEMA_VERSION,
    updatedAt: '2026-11-28T00:00:00.000Z',
    ...overrides,
  }
}

describe('cloudBaseCampaignWorkspaceStore', () => {
  it('stores immutable snapshots, allows recovery past orphan snapshots, and isolates owners', async () => {
    const db = createFakeCloudbaseDatabase()
    const store = new CloudBaseCampaignWorkspaceStore(db)
    const initial = makeWorkspace()

    const first = await store.checkpoint({
      message: 'feat(content): add demo-campaign',
      ownerUid: 'owner-1',
      workspace: initial,
    })
    expect(first.contentRef.provider).toBe('cloudbase')
    expect(first.contentRef.repository).toBe('cloudbase')
    expect(first.contentRef.commitSha).toMatch(/^[a-f\d]{40}$/u)

    // Idempotent retry on create returns the same revision without inserting a second row.
    const retry = await store.checkpoint({
      message: 'feat(content): add demo-campaign',
      ownerUid: 'owner-1',
      workspace: initial,
    })
    expect(retry.contentRef).toEqual(first.contentRef)

    // Conflicting create without expectedContentRef rejects with 409.
    await expect(store.checkpoint({
      message: 'feat(content): conflicting create',
      ownerUid: 'owner-1',
      workspace: makeWorkspace({ handoffs: [{ assetIds: [], body: 'b', destinationUrl: 'https://example.com', id: 'h1', title: 'H1' }] }),
    })).rejects.toMatchObject({ statusCode: 409 })

    // Sequential update succeeds and increments snapshot sequence.
    const orphanWorkspace = makeWorkspace({
      handoffs: [{ assetIds: [], body: 'Orphan note', destinationUrl: 'https://example.com', id: 'orphan', title: 'Orphan' }],
      updatedAt: '2026-11-28T01:00:00.000Z',
    })
    const orphan = await store.checkpoint({
      expectedContentRef: first.contentRef,
      message: 'feat(content): orphan update',
      ownerUid: 'owner-1',
      workspace: orphanWorkspace,
    })
    expect(orphan.contentRef.commitSha).not.toBe(first.contentRef.commitSha)

    // Even if an earlier snapshot was never published to studio_campaigns (orphan), a writer holding the published ref can recover.
    const recoveredWorkspace = makeWorkspace({
      handoffs: [{ assetIds: [], body: 'Group note', destinationUrl: 'https://example.com', id: 'qq', title: 'QQ' }],
      updatedAt: '2026-11-28T02:00:00.000Z',
    })
    const recovered = await store.checkpoint({
      expectedContentRef: first.contentRef,
      message: 'feat(content): recovered update',
      ownerUid: 'owner-1',
      workspace: recoveredWorkspace,
    })
    expect(recovered.contentRef.commitSha).not.toBe(orphan.contentRef.commitSha)

    // Missing expectedContentRef rejects with 409.
    await expect(store.checkpoint({
      expectedContentRef: { ...first.contentRef, commitSha: '0'.repeat(40) },
      message: 'feat(content): missing base',
      ownerUid: 'owner-1',
      workspace: recoveredWorkspace,
    })).rejects.toMatchObject({ statusCode: 409 })

    // Historical revisions remain readable by pinned contentRef, and head points to recovered.
    expect((await store.read('owner-1', first.contentRef)).workspace).toEqual(initial)
    expect((await store.readHead('owner-1', 'demo-campaign')).contentRef).toEqual(recovered.contentRef)

    // Another owner cannot read owner-1 snapshots.
    await expect(store.read('owner-2', first.contentRef)).rejects.toMatchObject({ statusCode: 404 })
    await expect(store.readHead('owner-2', 'demo-campaign')).rejects.toMatchObject({ statusCode: 404 })

    const storedRows = await db.collection(WORKSPACE_COLLECTION).where({ ownerUid: 'owner-1' }).get()
    expect(storedRows.data).toHaveLength(3)
  })

  it('retries concurrent sequence collisions and maps persistent collisions to 409 instead of 502', async () => {
    const db = createFakeCloudbaseDatabase()
    const store = new CloudBaseCampaignWorkspaceStore(db)
    const base = await store.checkpoint({
      message: 'feat(content): add demo-campaign',
      ownerUid: 'owner-1',
      workspace: makeWorkspace(),
    })

    const [a, b] = await Promise.all([
      store.checkpoint({
        expectedContentRef: base.contentRef,
        message: 'feat(content): edit A',
        ownerUid: 'owner-1',
        workspace: makeWorkspace({ updatedAt: '2026-11-28T01:00:00.000Z' }),
      }),
      store.checkpoint({
        expectedContentRef: base.contentRef,
        message: 'feat(content): edit B',
        ownerUid: 'owner-1',
        workspace: makeWorkspace({ updatedAt: '2026-11-28T02:00:00.000Z' }),
      }),
    ])
    expect(a.contentRef.commitSha).not.toBe(b.contentRef.commitSha)

    const alwaysFailingStore = new CloudBaseCampaignWorkspaceStore(createFakeCloudbaseDatabase({ rejectDuplicateForever: true }))
    await expect(alwaysFailingStore.checkpoint({
      message: 'feat(content): always collides',
      ownerUid: 'owner-1',
      workspace: makeWorkspace(),
    })).rejects.toMatchObject({ statusCode: 409 })

    const throwingSdkStore = new CloudBaseCampaignWorkspaceStore(createFakeCloudbaseDatabase({ throwDuplicateError: true }))
    await expect(throwingSdkStore.checkpoint({
      message: 'feat(content): sdk throws duplicate error',
      ownerUid: 'owner-1',
      workspace: makeWorkspace(),
    })).rejects.toMatchObject({ statusCode: 409 })
  })
})
