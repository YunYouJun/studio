import { spawn, spawnSync } from 'node:child_process'
import { createConnection } from 'node:net'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

const repositoryRoot = fileURLToPath(new URL('..', import.meta.url))
const defaultPort = 3000
const localAutomationToken = 'studio-local-automation-token-only-not-a-secret'

const { values: options } = parseArgs({
  args: process.argv.slice(2).filter(argument => argument !== '--'),
  options: {
    'port': { type: 'string', default: String(defaultPort) },
    'campaign': { type: 'string' },
    'project': { type: 'string' },
    'recording': { type: 'boolean' },
    'no-open': { type: 'boolean' },
    'help': { type: 'boolean' },
  },
})

function printHelp() {
  process.stdout.write('Project shortcut: --project <id-or-name> opens all project campaigns (exclusive with --campaign and --recording).\n\n')
  process.stdout.write(`Usage: pnpm studio -- [options]\n\nOptions:\n  --port <port>    Listen on a fixed port (default: 3000)\n  --campaign <id> Open a campaign by its unique ID\n  --recording     Open the campaign's recording script (requires --campaign)\n  --no-open       Do not open the browser automatically\n  --help          Show this help\n`)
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

if (options.project !== undefined && (!options.project.trim() || options.campaign !== undefined || options.recording)) {
  process.stderr.write('--project requires a non-empty project ID or name and cannot be combined with --campaign or --recording.\n')
  process.exit(1)
}

if ((options.campaign !== undefined && !/^[a-z0-9][a-z0-9-]{0,95}$/u.test(options.campaign)) || (options.recording && !options.campaign)) {
  process.stderr.write('Provide a valid --campaign <id>; --recording requires --campaign.\n')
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

const origin = `http://localhost:${port}`
const targetUrl = options.campaign
  ? options.recording
    ? `${origin}/recordings/${encodeURIComponent(options.campaign)}`
    : `${origin}/?campaign=${encodeURIComponent(options.campaign)}`
  : options.project
    ? `${origin}/projects/${encodeURIComponent(options.project.trim())}`
    : `${origin}/`
const childEnvironment = {
  ...process.env,
  CLOUDBASE_APIKEY: '',
  NUXT_PUBLIC_APP_ORIGIN: origin,
  NUXT_PUBLIC_SSO_REDIRECT_URI: `${origin}/`,
  NUXT_STUDIO_ALLOWED_USER_IDS: 'studio-local-user',
  NUXT_STUDIO_AUTOMATION_TOKEN: localAutomationToken,
  NUXT_STUDIO_AUTOMATION_USER_ID: 'studio-local-user',
  NUXT_STUDIO_CONTENT_DRIVER: 'local',
  NUXT_STUDIO_CONTENT_OWNER_UID: 'studio-local-user',
  NUXT_STUDIO_CONTENT_REPOSITORY: 'studio-local-content',
  NUXT_STUDIO_CONTENT_REPOSITORY_PATH: `${repositoryRoot}/.studio/content`,
  NUXT_STUDIO_DEV_AUTH: 'true',
  NUXT_STUDIO_DEV_USER_ID: 'studio-local-user',
  NUXT_STUDIO_DRIVE_CONSUMER_CREDENTIAL: '',
  NUXT_STUDIO_FEISHU_BOT_WEBHOOK_URL: '',
  NUXT_STUDIO_GITHUB_APP_ID: '',
  NUXT_STUDIO_GITHUB_INSTALLATION_ID: '',
  NUXT_STUDIO_GITHUB_PRIVATE_KEY: '',
  NUXT_STUDIO_GITHUB_PRIVATE_KEY_PART1: '',
  NUXT_STUDIO_GITHUB_PRIVATE_KEY_PART2: '',
  NUXT_STUDIO_GITHUB_TOKEN: '',
  NUXT_STUDIO_GITHUB_WEBHOOK_SECRET: '',
  NUXT_STUDIO_LOCAL_CODEX: 'true',
  NUXT_STUDIO_LOCAL_ORIGIN: origin,
  NUXT_STUDIO_REPOSITORY_ROOT: repositoryRoot,
  NUXT_STUDIO_STORAGE_DRIVER: 'memory',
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
]

process.stdout.write(`Starting local Studio at ${origin}\n`)
process.stdout.write(`Page: ${targetUrl}\n`)
process.stdout.write('Data: .studio/control state + .studio/content Git repository\n')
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
if (!options['no-open'])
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
