import type { LocalCodexConversation } from '../../shared/local-codex'
import { describe, expect, it } from 'vitest'
import { cliLabel, codexCalls } from './agent-trace'

describe('agent trace projection', () => {
  it('keeps known operations and suppresses inline programs, pipelines, credentials and local paths', () => {
    expect(cliLabel('SECRET=private pnpm video:stillness --file /tmp/private.mp4')).toBe('pnpm video:stillness')
    expect(cliLabel('gdrive readonly info hidden-id | grep private')).toBe('gdrive readonly info')
    expect(cliLabel('/opt/bin/node -e "secret"')).toBe('node')
  })
  it('returns the call timeline without raw responses, output or chat history', () => {
    const conversation: LocalCodexConversation = {
      campaignId: 'first',
      updatedAt: '2026-12-01T00:00:01Z',
      runs: [{
        id: 'r',
        campaignId: 'first',
        debugEvents: [],
        instruction: 'private',
        status: 'completed',
        threadId: 'thread',
        turnId: 'turn',
        startedAt: '2026-12-01T00:00:00Z',
        completedAt: '2026-12-01T00:00:01Z',
        activities: [
          { id: 'a', kind: 'message', label: 'private' },
          { id: 'b', kind: 'command', label: 'git status; echo private', detail: 'private', exitCode: 1, status: 'completed', durationMs: 111 },
          { id: 'c', kind: 'tool', label: 'studio_review', detail: 'studio_drive', status: 'completed' },
          { id: 'd', kind: 'command', label: 'ffmpeg -i private', status: 'inProgress' },
        ],
      }],
    }
    const calls = codexCalls(conversation, 'demo')
    expect(calls).toMatchObject([
      { source: 'CLI', command: 'git status', durationMs: 111, status: 'failed' },
      { source: 'MCP', command: 'studio_drive / studio_review', status: 'ok' },
      { source: 'CLI', command: 'ffmpeg', status: 'interrupted' },
    ])
    expect(JSON.stringify(calls)).not.toContain('private')
  })
})
