import type { H3Event } from 'h3'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { resolveCreativeLibrary } from './creative-library-resolver'

const state = vi.hoisted(() => ({
  config: {} as Record<string, string>,
  create: vi.fn(() => ({})),
}))
vi.mock('#imports', () => ({ useRuntimeConfig: () => state.config }))
vi.mock('./feishu-creative-client', () => ({ createFeishuCreativeClient: state.create }))
const event = {} as H3Event

beforeEach(() => {
  vi.clearAllMocks()
  state.config = {
    studioCreativeDriver: 'feishu',
    studioCreativeOwnerUid: 'owner',
    studioFeishuAppId: 'test-app',
    studioFeishuAppSecret: 'test-secret',
    studioFeishuBaseToken: 'test-base',
    studioFeishuProjectsTableId: 'tblProjects',
    studioFeishuTopicsTableId: 'tblTopics',
  }
})

describe('creative library configuration boundary', () => {
  it('does not initialize Feishu when disabled', () => {
    state.config.studioCreativeDriver = 'disabled'
    expect(resolveCreativeLibrary(event, 'owner')).toBeUndefined()
    expect(state.create).not.toHaveBeenCalled()
  })
  it('rejects other users and missing owner before making any provider call', () => {
    expect(() => resolveCreativeLibrary(event, 'other')).toThrowError(expect.objectContaining({ statusCode: 403 }))
    state.config.studioCreativeOwnerUid = ''
    expect(() => resolveCreativeLibrary(event, 'owner')).toThrowError(expect.objectContaining({ statusCode: 403 }))
    expect(state.create).not.toHaveBeenCalled()
  })
  it('rejects missing credentials and overlapping tables', () => {
    state.config.studioFeishuProjectsTableId = 'tblTopics'
    expect(() => resolveCreativeLibrary(event, 'owner')).toThrowError(expect.objectContaining({ statusCode: 503 }))
    state.config.studioFeishuProjectsTableId = 'tblProjects'
    state.config.studioFeishuAppSecret = ''
    expect(() => resolveCreativeLibrary(event, 'owner')).toThrowError(expect.objectContaining({ statusCode: 503 }))
    expect(state.create).not.toHaveBeenCalled()
  })
  it('reuses only the same owner and configuration', () => {
    const first = resolveCreativeLibrary(event, 'owner')
    expect(resolveCreativeLibrary(event, 'owner')).toBe(first)
    state.config.studioFeishuBaseToken = 'another-base'
    expect(resolveCreativeLibrary(event, 'owner')).not.toBe(first)
    expect(state.create).toHaveBeenCalledTimes(2)
  })
})
