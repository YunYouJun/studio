import { beforeEach, describe, expect, it, vi } from 'vitest'
import handler from './publish.post'

const state = vi.hoisted(() => ({
  dispatch: undefined as undefined | { archiveId: string, attemptId: string, state: 'unknown' },
  issueLease: vi.fn(async () => ({ leaseId: 'lease' })),
  consumeLease: vi.fn(async () => ({})),
  revision: 1,
  startTurn: vi.fn(async () => ({ runs: [] })),
  available: vi.fn(async () => {}),
}))
vi.mock('#imports', () => ({ useRuntimeConfig: () => ({ studioAutomationToken: 'test-token', studioAutomationUserId: 'owner' }) }))
vi.mock('../../../../../../utils/local-codex-access', () => ({ requireLocalCodexAccess: async () => ({ uid: 'owner' }) }))
vi.mock('../../../../../../utils/studio-validation', () => ({ readStudioBody: async () => ({ platform: 'douyin' }) }))
vi.mock('../../../../../../utils/studio-repository', () => ({ getStudioRepository: () => ({ repository: {
  getCampaign: async () => ({ id: 'campaign', revision: state.revision, publications: state.dispatch ? [{ platform: 'douyin', status: 'publishing', dispatch: state.dispatch }] : [] }),
  listCampaignArchives: async () => [],
  updateCampaign: async (_owner: string, _id: string, revision: number) => {
    if (revision !== state.revision)
      throw new Error('revision conflict')
    state.revision++
    return { id: 'campaign', revision: state.revision }
  },
} }) }))
vi.mock('../../../../../../utils/campaign-archive-workflows', () => ({ assertCampaignPublicationAuthorizedByArchive: () => ({ archiveId: 'archive' }) }))
vi.mock('../../../../../../utils/publication-automation', () => ({ getAutomaticPublication: vi.fn(), buildPublicationInstruction: (input: { reconcileOnly?: boolean }) => input.reconcileOnly ? 'Reconcile only existing submission' : 'exact approved content' }))
vi.mock('../../../../../../utils/local-codex-manager', () => ({ getLocalCodexManager: () => ({ assertAvailable: state.available, startTurn: state.startTurn }) }))
vi.mock('../../../../../../utils/campaign-archive-references', () => ({ readArchiveBundle: async () => ({ manifest: {}, files: [] }) }))
vi.mock('../../../../../../utils/campaign-archive-review', () => ({ createArchiveReview: () => ({ items: [{ platform: 'douyin' }] }) }))
vi.mock('../../../../../../utils/campaign-archive-lease-service', () => ({ issueAuthorizedArchiveExecutionLease: state.issueLease, consumeAuthorizedArchiveExecutionLease: state.consumeLease }))
vi.mock('../../../../../../utils/drive-consumer', () => ({ getStudioDriveConsumer: () => ({}) }))
vi.mock('../../../../../../utils/studio-workflows', () => ({ beginCampaignPublicationDispatch: () => ({}) }))

const event = { context: { params: { id: 'campaign', archiveId: 'archive' } } } as never

describe('automatic publish startup', () => {
  beforeEach(() => {
    state.dispatch = undefined
    state.revision = 1
    vi.clearAllMocks()
  })

  it('starts only one executor when two requests race for the same campaign revision', async () => {
    const results = await Promise.allSettled([handler(event), handler(event)])
    expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(1)
    expect(state.startTurn).toHaveBeenCalledOnce()
    expect(state.startTurn).toHaveBeenCalledWith(expect.objectContaining({ publication: true, instruction: 'exact approved content' }))
  })

  it('does not claim a publication when the executor is unavailable', async () => {
    const revision = state.revision
    state.available.mockRejectedValueOnce(new Error('Codex unavailable'))
    await expect(handler(event)).rejects.toThrow('Codex unavailable')
    expect(state.revision).toBe(revision)
    expect(state.startTurn).not.toHaveBeenCalled()
  })

  it('does not leave an in-progress dispatch when lease setup fails', async () => {
    state.consumeLease.mockRejectedValueOnce(new Error('lease storage unavailable'))
    await expect(handler(event)).rejects.toThrow('lease storage unavailable')
    expect(state.revision).toBe(1)
    expect(state.startTurn).not.toHaveBeenCalled()
  })

  it('reopens an unknown attempt for reconciliation without claiming a new revision', async () => {
    state.dispatch = { archiveId: 'archive', attemptId: 'codex-existing', state: 'unknown' }
    const result = await handler(event)
    expect(result).toMatchObject({ attemptId: 'codex-existing', reconciliation: true })
    expect(state.revision).toBe(1)
    expect(state.startTurn).toHaveBeenCalledWith(expect.objectContaining({
      publication: true,
      instruction: expect.stringContaining('Reconcile only'),
    }))
  })
})
