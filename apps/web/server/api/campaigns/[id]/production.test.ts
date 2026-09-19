import type { H3Event } from 'h3'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import adopt from './content/adopt.post'
import measurements from './measurements.post'
import reviewNotes from './review-notes.post'
import resolveNote from './review-notes/[noteId].patch'

const state = vi.hoisted(() => ({ user: vi.fn(), origin: vi.fn(), get: vi.fn(), update: vi.fn(), input: {} as unknown }))
vi.mock('../../../utils/studio-auth', () => ({ requireStudioUser: state.user, assertStudioSameOrigin: state.origin }))
vi.mock('../../../utils/studio-repository', () => ({ getStudioRepository: () => ({ repository: { getCampaign: state.get, updateCampaign: state.update } }) }))
vi.mock('../../../utils/studio-validation', () => ({ readStudioBody: async () => state.input }))
beforeEach(() => {
  vi.clearAllMocks()
  state.user.mockResolvedValue({ uid: 'owner' })
  state.origin.mockImplementation(() => {})
  state.get.mockResolvedValue(undefined)
  state.input = { mode: 'preview' }
})

const event = { context: { params: { id: 'test', noteId: 'note' } } } as unknown as H3Event
describe.each([['adoption', adopt], ['measurements', measurements], ['review notes', reviewNotes], ['note resolution', resolveNote]] as const)('%s access boundaries', (_name, handler) => {
  it('rejects cross-origin writes before reading or changing state', async () => {
    state.origin.mockImplementation(() => {
      throw new Error('cross-origin')
    })
    await expect(handler(event)).rejects.toThrow('cross-origin')
    expect(state.get).not.toHaveBeenCalled()
    expect(state.update).not.toHaveBeenCalled()
  })
  it('requires a session and limits lookup to the session owner', async () => {
    state.user.mockRejectedValueOnce(new Error('unauthorized'))
    await expect(handler(event)).rejects.toThrow('unauthorized')
    expect(state.get).not.toHaveBeenCalled()
    await expect(handler(event)).rejects.toMatchObject({ statusCode: 404 })
    expect(state.get).toHaveBeenCalledWith('owner', 'test')
    expect(state.update).not.toHaveBeenCalled()
  })
})
