import type { Campaign } from '@yunyoujun/studio-core'
import type { LocalCodexConversation } from '../../shared/local-codex'
import { demoCampaigns } from '@yunyoujun/studio-core'
import { describe, expect, it, vi } from 'vitest'
import { LocalCodexManager } from './local-codex-manager'

vi.mock('#imports', () => ({ useRuntimeConfig: () => ({}) }))

function managerFixture() {
  const manager = new LocalCodexManager({ automationToken: 'test', repositoryRoot: '/tmp', storageRoot: '/tmp', studioOrigin: 'http://localhost:3000' })
  const conversation: LocalCodexConversation = { campaignId: 'test', threadId: 'ordinary-thread', runs: [], updatedAt: new Date().toISOString() }
  const internals = manager as unknown as {
    probe: () => Promise<{ available: boolean }>
    ensureInitialized: () => Promise<void>
    loadConversation: () => Promise<{ conversation: LocalCodexConversation, ownerUid: string }>
    persist: () => Promise<void>
    request: (method: string, input: Record<string, unknown>) => Promise<Record<string, unknown>>
  }
  vi.spyOn(internals, 'probe').mockResolvedValue({ available: true })
  vi.spyOn(internals, 'ensureInitialized').mockResolvedValue()
  vi.spyOn(internals, 'loadConversation').mockResolvedValue({ conversation, ownerUid: 'owner' })
  vi.spyOn(internals, 'persist').mockResolvedValue()
  const request = vi.spyOn(internals, 'request').mockImplementation(async method => method === 'thread/start' ? { thread: { id: 'publication-thread' } } : { turn: { id: 'turn' } })
  return { manager, conversation, request }
}

describe('codex publication isolation', () => {
  it('uses a fresh scoped thread without replacing the ordinary development thread', async () => {
    const { manager, conversation, request } = managerFixture()
    await manager.startTurn({ campaign: demoCampaigns[0] as Campaign, instruction: 'approved publication', ownerUid: 'owner', publication: true })
    expect(request.mock.calls.find(([method]) => method === 'thread/start')?.[1].developerInstructions).toContain('only the exact Studio-approved publication')
    expect(request.mock.calls.some(([method]) => method === 'thread/resume')).toBe(false)
    expect(conversation.threadId).toBe('ordinary-thread')
    expect(conversation.runs[0]?.threadId).toBe('publication-thread')
  })

  it('serializes startup even before the first asynchronous probe completes', async () => {
    const { manager, request } = managerFixture()
    const input = { campaign: demoCampaigns[0] as Campaign, instruction: 'approved publication', ownerUid: 'owner', publication: true }
    const results = await Promise.allSettled([manager.startTurn(input), manager.startTurn(input)])
    expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(1)
    expect(request.mock.calls.filter(([method]) => method === 'turn/start')).toHaveLength(1)
  })
})
