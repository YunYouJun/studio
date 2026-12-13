import process from 'node:process'
import { agentCommands } from '../shared/agent.ts'
import { projectKey } from '../shared/drive-releases.ts'
import { studioRequest } from './agent-client.ts'

async function main() {
  const [action, projectId, ...rest] = process.argv.slice(2)
  if (rest.length === 0) {
    if (!projectId && (!action || action === '--help' || action === 'commands'))
      return { commands: agentCommands }
    if (action === 'projects' && !projectId)
      return studioRequest('CLI', { action })
    if ((action === 'review' || action === 'trace') && projectId && projectKey.safeParse(projectId).success)
      return studioRequest('CLI', { action, projectId })
  }
  throw new Error('用法 pnpm --silent studio:agent commands | projects | review <projectId> | trace <projectId>')
}

try {
  process.stdout.write(`${JSON.stringify(await main(), null, 2)}\n`)
}
catch (error) {
  process.stderr.write(`${JSON.stringify({ error: error instanceof Error ? error.message : 'Studio 请求失败' })}\n`)
  process.exitCode = 1
}
