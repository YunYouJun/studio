import type { Campaign, CampaignArchiveRecord } from '@yunyoujun/studio-core'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import handler from './[platform].patch'

const state = vi.hoisted(() => ({
  campaign: undefined as Campaign | undefined,
  archives: [] as CampaignArchiveRecord[],
  createReceipt: vi.fn(),
  input: {
    expectedRevision: 4,
    publishedAt: '2026-08-07T01:00:00.000Z',
    url: 'https://www.xiaohongshu.com/explore/note-123',
  },
  updateCampaign: vi.fn(),
  updateCampaignArchive: vi.fn(),
}))

vi.mock('../../../../utils/studio-auth', () => ({
  assertStudioSameOrigin: vi.fn(),
  requireStudioUser: vi.fn(async () => ({ uid: 'owner-uid' })),
}))

vi.mock('../../../../utils/studio-repository', () => ({
  getStudioRepository: () => ({
    repository: {
      createReceipt: state.createReceipt,
      getCampaign: vi.fn(async () => state.campaign),
      listCampaignArchives: vi.fn(async () => state.archives),
      updateCampaign: state.updateCampaign,
      updateCampaignArchive: state.updateCampaignArchive,
    },
  }),
}))

vi.mock('../../../../utils/studio-validation', () => ({
  readStudioBody: vi.fn(async () => state.input),
}))

function createCampaign(status: 'approved' | 'ready'): Campaign {
  const contentHash = 'a'.repeat(64)
  return {
    assets: [{
      assetId: 'drive-cover',
      kind: 'cover',
      label: 'Xiaohongshu cover',
      provider: 'drive',
      sha256: 'b'.repeat(64),
    }],
    createdAt: '2026-08-07T00:00:00.000Z',
    id: 'xiaohongshu-launch',
    nextAction: 'Publish the approved note',
    projectUrl: 'https://github.com/YunYouJun/studio',
    publications: [{
      ...(status === 'approved'
        ? {
            approval: {
              approvalId: 'approval-1',
              approvedAt: '2026-08-07T00:30:00.000Z',
              approvedBy: 'owner-uid',
              assetHashes: { 'drive-cover': 'b'.repeat(64) },
              campaignRevision: 4,
              expiresAt: '2099-08-07T02:00:00.000Z',
              packHash: contentHash,
              platform: 'xiaohongshu' as const,
            },
          }
        : {}),
      pack: {
        assetIds: ['drive-cover'],
        body: 'A complete Xiaohongshu note.',
        contentHash,
        coverText: 'First image copy',
        ctaText: 'Which workflow should I share next?',
        format: 'note',
        preparedAt: '2026-08-07T00:20:00.000Z',
        sourceRevision: 3,
        summary: 'Review the selected note',
        tags: ['creator-tools'],
        title: 'A searchable title',
      },
      platform: 'xiaohongshu',
      status,
    }],
    revision: 4,
    stage: 'recorded',
    summary: 'A creator operations workbench.',
    targetPlatforms: ['xiaohongshu'],
    title: 'Studio launch',
    updatedAt: '2026-08-07T00:30:00.000Z',
  }
}

function createEvent(): never {
  return {
    context: {
      params: {
        id: 'xiaohongshu-launch',
        platform: 'xiaohongshu',
      },
    },
  } as never
}

beforeEach(() => {
  vi.clearAllMocks()
  state.campaign = undefined
  state.archives = []
  state.createReceipt.mockImplementation(async (_ownerUid, receipt) => receipt)
  state.updateCampaign.mockImplementation(async (_ownerUid, _campaignId, expectedRevision, update) => ({
    ...state.campaign,
    ...update,
    revision: expectedRevision + 1,
  }))
  state.updateCampaignArchive.mockImplementation(async (_ownerUid, _archiveId, _expectedStatus, archive) => archive)
})

describe('publication recording API', () => {
  it('rejects a publication that has not passed the human approval gate', async () => {
    state.campaign = createCampaign('ready')

    await expect(handler(createEvent())).rejects.toMatchObject({
      statusCode: 409,
      statusMessage: 'The current publication pack is not covered by an approved archive',
    })
    expect(state.updateCampaign).not.toHaveBeenCalled()
    expect(state.createReceipt).not.toHaveBeenCalled()
  })

  it('records an archive-approved publication and its archive audit reference', async () => {
    state.campaign = createCampaign('ready')
    state.archives = [{
      approval: { approvedAt: '2026-08-07T00:30:00.000Z', approvedBy: 'owner-uid' },
      archiveId: 'archive-1',
      archiveVersion: '2026.08.07.1',
      bundleAssetId: 'bundle-1',
      bundleSha256: 'c'.repeat(64),
      campaignId: state.campaign.id,
      createdAt: '2026-08-07T00:30:00.000Z',
      deliverables: [{
        assetHashes: { 'drive-cover': 'b'.repeat(64) },
        contentHash: 'a'.repeat(64),
        id: 'platform:xiaohongshu',
        kind: 'platform',
        platform: 'xiaohongshu',
        status: 'approved',
      }],
      inputHash: 'd'.repeat(64),
      manifestHash: 'e'.repeat(64),
      provider: 'drive',
      schemaVersion: 1,
      status: 'approved',
    }]

    const result = await handler(createEvent())

    expect(state.updateCampaign).toHaveBeenCalledWith(
      'owner-uid',
      'xiaohongshu-launch',
      4,
      expect.objectContaining({
        publications: [expect.objectContaining({ platform: 'xiaohongshu', status: 'published' })],
      }),
    )
    expect(result.receipt.outputs).toContainEqual({ label: 'Archive ID', value: 'archive-1' })
    expect(state.updateCampaignArchive).toHaveBeenCalledWith(
      'owner-uid',
      'archive-1',
      'approved',
      expect.objectContaining({ status: 'published' }),
    )
  })
})
