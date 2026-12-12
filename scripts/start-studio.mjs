import { spawn, spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { createConnection } from 'node:net'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { resolveStudioLaunchPath } from './studio-launch-options.mjs'

const repositoryRoot = fileURLToPath(new URL('..', import.meta.url))
const defaultPort = 3000

const { values: options } = parseArgs({
  args: process.argv.slice(2).filter(argument => argument !== '--'),
  options: {
    'port': { type: 'string', default: String(defaultPort) },
    'campaign': { type: 'string' },
    'project': { type: 'string' },
    'recording': { type: 'boolean' },
    'login': { type: 'boolean' },
    'no-open': { type: 'boolean' },
    'help': { type: 'boolean' },
  },
})

function printHelp() {
  process.stdout.write('Project shortcut: --project <id-or-name> opens all project campaigns (exclusive with --campaign and --recording).\n\n')
  process.stdout.write(`Usage: pnpm studio -- [options]\n\nOptions:\n  --port <port>    Listen on a fixed port (default: 3000)\n  --campaign <id> Open a campaign by its unique ID\n  --recording     Open recording setup; with --campaign, open its local script\n  --login         Require YunLeFun sign-in over HTTPS\n  --no-open       Do not open the browser automatically\n  --help          Show this help\n\nRecord: pnpm studio -- --recording\n`)
}

if (options.help) {
  printHelp()
  process.exit(0)
}

const portValue = options.port
const port = Number(portValue)
if (!/^\d+$/u.test(portValue) || !Number.isInteger(port) || port < 1 || port > 65535) {
  process.stderr.write(`Invalid Studio port: ${portValue}\n`)
  process.exit(1)
}

let entryPath
try {
  entryPath = resolveStudioLaunchPath(options)
}
catch (error) {
  process.stderr.write(`${error.message}\n`)
  process.exit(1)
}

function portIsOccupied(host) {
  return new Promise((resolve) => {
    const socket = createConnection({ host, port })
    const finish = (occupied) => {
      socket.destroy()
      resolve(occupied)
    }
    socket.once('connect', () => finish(true))
    socket.once('error', () => finish(false))
    socket.setTimeout(1000, () => finish(true))
  })
}

if ((await Promise.all(['127.0.0.1', '::1'].map(portIsOccupied))).some(Boolean)) {
  process.stderr.write(`Port ${port} is already in use. Choose a free port with --port <port>; Studio has not been started.\n`)
  process.exit(1)
}

const codexProbe = spawnSync('codex', ['--version'], { encoding: 'utf8' })
if (codexProbe.status !== 0) {
  process.stderr.write('Codex CLI was not found. Studio will start, but local Codex tasks will stay unavailable.\n')
}

const accountEnabled = options.login || process.env.NUXT_PUBLIC_STUDIO_AUTH_ENABLED === 'true'
const origin = `${accountEnabled ? 'https' : 'http'}://localhost:${port}`
const targetUrl = `${origin}${entryPath}`
const childEnvironment = {
  ...process.env,
  NUXT_PUBLIC_APP_ORIGIN: origin,
  NUXT_PUBLIC_STUDIO_AUTH_ENABLED: String(accountEnabled),
  NUXT_STUDIO_AUTOMATION_TOKEN: process.env.NUXT_STUDIO_AUTOMATION_TOKEN || randomBytes(32).toString('base64url'),
  NUXT_STUDIO_CONTENT_DRIVER: 'local',
  NUXT_STUDIO_FEISHU_BOT_WEBHOOK_URL: '',
  NUXT_STUDIO_GITHUB_TOKEN: '',
  NUXT_STUDIO_LOCAL_CODEX: 'true',
  NUXT_STUDIO_LOCAL_ORIGIN: origin,
  NUXT_STUDIO_REPOSITORY_ROOT: repositoryRoot,
  NUXT_STUDIO_STORAGE_DRIVER: 'local',
  NUXT_STUDIO_X_CLIENT_ID: '',
  NUXT_STUDIO_X_CLIENT_SECRET: '',
  NUXT_STUDIO_X_REFRESH_TOKEN: '',
}

const nuxtArguments = [
  '--filter',
  '@yunyoujun/studio-web',
  'run',
  'dev',
  '--port',
  String(port),
  '--host',
  'localhost',
  '--strictPort',
]
if (accountEnabled) {
  nuxtArguments.push('--https')
  if (!options['no-open'])
    nuxtArguments.push(`--open.url=${targetUrl}`)
}

process.stdout.write(`Starting local Studio at ${origin}\n`)
process.stdout.write(`Page: ${targetUrl}\n`)
process.stdout.write('Data: .studio/control state & workspace snapshots\n')
process.stdout.write(`Codex: ${codexProbe.status === 0 ? codexProbe.stdout.trim() : 'unavailable'}\n\n`)

const child = spawn('pnpm', nuxtArguments, {
  cwd: repositoryRoot,
  env: childEnvironment,
  stdio: 'inherit',
})

const startupController = new AbortController()
async function openWhenReady() {
  const deadline = Date.now() + 120_000
  while (!startupController.signal.aborted && Date.now() < deadline) {
    try {
      const response = await fetch(targetUrl, {
        signal: AbortSignal.any([startupController.signal, AbortSignal.timeout(2000)]),
      })
      await response.body?.cancel()
      if (response.ok) {
        const command = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'explorer.exe' : 'xdg-open'
        const opener = spawn(command, [targetUrl], { stdio: 'ignore' })
        opener.on('error', () => process.stderr.write(`Open this page manually: ${targetUrl}\n`))
        return
      }
    }
    catch {}
    await new Promise(resolve => setTimeout(resolve, 500))
  }
  if (!startupController.signal.aborted)
    process.stderr.write(`Browser opening timed out. Once Studio is ready, open: ${targetUrl}\n`)
}
if (!accountEnabled && !options['no-open'])
  void openWhenReady()

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    startupController.abort()
    child.kill(signal)
  })
}

child.on('error', (error) => {
  startupController.abort()
  process.stderr.write(`Unable to start Studio: ${error.message}\n`)
  process.exitCode = 1
})

child.on('exit', (code, signal) => {
  startupController.abort()
  process.exitCode = signal ? 1 : (code ?? 1)
})
