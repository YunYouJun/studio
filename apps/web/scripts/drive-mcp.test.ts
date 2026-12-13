import { spawn } from 'node:child_process'
import process from 'node:process'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { expect, it } from 'vitest'

it('serves Drive tools over stdio, rejects invalid writes and never forwards credentials off localhost', async () => {
  const script = fileURLToPath(new URL('./drive-mcp.ts', import.meta.url))
  const token = 'test-only'.repeat(5)
  const child = spawn(process.execPath, [script], {
    env: { STUDIO_URL: 'https://example.invalid', STUDIO_AUTOMATION_TOKEN: token },
  })
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]()
  function send(id: number | undefined, method: string, params: object) {
    child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`)
  }
  async function receive(id: number) {
    const line = (await lines.next()).value
    if (line === undefined)
      throw new Error('Drive MCP closed before responding')
    expect(line).not.toContain(token)
    const response = JSON.parse(line)
    expect(response.id).toBe(id)
    return response
  }

  try {
    send(1, 'initialize', { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'test', version: '1.0.0' } })
    expect((await receive(1)).result.serverInfo.name).toBe('studio-drive')
    send(undefined, 'notifications/initialized', {})
    send(2, 'tools/list', {})
    const tools = (await receive(2)).result.tools
    expect(tools.map((tool: { name: string }) => tool.name).sort()).toEqual([
      'studio_commands',
      'studio_drive_apply',
      'studio_drive_list',
      'studio_drive_pause',
      'studio_drive_preview',
      'studio_projects',
      'studio_review',
      'studio_trace',
    ])
    send(3, 'tools/call', { name: 'studio_drive_list', arguments: {} })
    const blocked = (await receive(3)).result
    expect(blocked.isError).toBe(true)
    expect(blocked.content[0].text).toContain('本机 STUDIO_URL')
    send(4, 'tools/call', { name: 'studio_drive_apply', arguments: { projectId: 'demo', keep: 3, automatic: false } })
    const invalid = await receive(4)
    expect(invalid.error?.message ?? invalid.result.content[0].text).toContain('planId')
  }
  finally {
    child.stdin.end()
    child.kill()
  }
})
