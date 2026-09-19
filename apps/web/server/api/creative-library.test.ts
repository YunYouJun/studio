import type { H3Event } from 'h3'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import getLibrary from './creative-library.get'
import saveRecord from './creative-library.post'

const state = vi.hoisted(() => ({
  config: { studioReadOnly: 'false' },
  user: vi.fn(async () => ({ uid: 'owner' })),
  origin: vi.fn(),
  resolver: vi.fn(),
  save: vi.fn(async () => ({ id: 'saved' })),
  list: vi.fn(async () => ({ writable: true })),
  input: { kind: 'topics', fields: {} },
}))
vi.mock('#imports', () => ({ useRuntimeConfig: () => state.config }))
vi.mock('../utils/studio-auth', () => ({ requireStudioUser: state.user, assertStudioSameOrigin: state.origin }))
vi.mock('../utils/creative-library-resolver', () => ({ resolveCreativeLibrary: state.resolver }))
vi.mock('../utils/studio-validation', () => ({ readStudioBody: async () => state.input }))

beforeEach(() => {
  vi.clearAllMocks()
  state.config.studioReadOnly = 'false'
  state.user.mockResolvedValue({ uid: 'owner' })
  state.origin.mockImplementation(() => {})
  state.resolver.mockReturnValue({ save: state.save, list: state.list })
})
const event = {} as H3Event

describe('creative library API gates', () => {
  it('requires authentication before reading', async () => {
    state.user.mockRejectedValueOnce(new Error('unauthorized'))
    await expect(getLibrary(event)).rejects.toThrow('unauthorized')
    expect(state.resolver).not.toHaveBeenCalled()
  })
  it('returns an explicit disabled state and rejects saving when not configured', async () => {
    state.resolver.mockReturnValue(undefined)
    expect(await getLibrary(event)).toMatchObject({ configured: false, writable: false })
    await expect(saveRecord(event)).rejects.toMatchObject({ statusCode: 503 })
    expect(state.save).not.toHaveBeenCalled()
  })
  it('blocks cross-origin writes before accessing data', async () => {
    state.origin.mockImplementationOnce(() => {
      throw new Error('cross-origin')
    })
    await expect(saveRecord(event)).rejects.toThrow('cross-origin')
    expect(state.resolver).not.toHaveBeenCalled()
  })
  it('keeps read-only mode enforced on the server and in the snapshot', async () => {
    state.config.studioReadOnly = 'true'
    expect(await getLibrary(event)).toMatchObject({ writable: false })
    await expect(saveRecord(event)).rejects.toMatchObject({ statusCode: 403 })
    expect(state.save).not.toHaveBeenCalled()
  })
  it('passes an authorized save only to the creative library', async () => {
    expect(await saveRecord(event)).toEqual({ id: 'saved' })
    expect(state.resolver).toHaveBeenCalledWith(event, 'owner')
    expect(state.save).toHaveBeenCalledWith(state.input)
  })
})
