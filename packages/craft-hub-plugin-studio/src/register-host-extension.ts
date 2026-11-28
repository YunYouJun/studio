import { randomUUID } from 'node:crypto'
import { access, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { STUDIO_CRAFT_HUB_PLUGIN_ID, STUDIO_CRAFT_HUB_PLUGIN_NAME } from './types.js'

export interface HostExtensionEntry {
  id: string
  name: string
  manifestPath: string
  modules: string[]
  enabled: boolean
}

export interface HostExtensionsState {
  schemaVersion: 1
  extensions: HostExtensionEntry[]
  bundled?: Record<string, boolean>
}

export interface RegisterHostExtensionOptions {
  dataDir?: string
  pluginRoot?: string
  applicationName?: string
  allowMissingBuild?: boolean
  dryRun?: boolean
  env?: NodeJS.ProcessEnv
  platform?: NodeJS.Platform
}

/** Resolve Craft Hub's OS-specific application data directory. */
export function resolveCraftHubDataDir(options: {
  dataDir?: string
  applicationName?: string
  env?: NodeJS.ProcessEnv
  platform?: NodeJS.Platform
} = {}): string {
  if (options.dataDir)
    return resolve(options.dataDir)
  const env = options.env ?? process.env
  if (env.CRAFT_HUB_DATA_DIR)
    return resolve(env.CRAFT_HUB_DATA_DIR)

  const applicationName = options.applicationName ?? 'Craft Hub'
  const platform = options.platform ?? process.platform
  if (platform === 'darwin')
    return join(homedir(), 'Library', 'Application Support', applicationName)
  if (platform === 'win32')
    return join(env.APPDATA ?? join(homedir(), 'AppData', 'Roaming'), applicationName)
  return join(
    env.XDG_DATA_HOME ?? join(homedir(), '.local', 'share'),
    applicationName.toLowerCase().replaceAll(/[^a-z0-9]+/g, '-').replaceAll(/^-|-$/g, ''),
  )
}

function defaultPluginRoot(): string {
  return resolve(dirname(fileURLToPath(import.meta.url)), '..')
}

async function readHostExtensionsState(filePath: string): Promise<HostExtensionsState> {
  try {
    const parsed = JSON.parse(await readFile(filePath, 'utf8')) as Partial<HostExtensionsState>
    if (parsed.schemaVersion !== 1 || !Array.isArray(parsed.extensions))
      throw new Error(`Invalid host-extensions.json schema at ${filePath}`)
    return {
      schemaVersion: 1,
      extensions: parsed.extensions,
      ...(parsed.bundled ? { bundled: parsed.bundled } : {}),
    }
  }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT')
      return { schemaVersion: 1, extensions: [] }
    throw error
  }
}

async function writeFileAtomic(filePath: string, content: string): Promise<void> {
  await mkdir(dirname(filePath), { recursive: true })
  const temporary = `${filePath}.${randomUUID()}.tmp`
  try {
    await writeFile(temporary, content, { encoding: 'utf8', mode: 0o600 })
    await rename(temporary, filePath)
  }
  finally {
    await rm(temporary, { force: true })
  }
}

/** Register `@yunyoujun/craft-hub-plugin-studio` into Craft Hub's `host-extensions.json`. */
export async function registerStudioHostExtension(options: RegisterHostExtensionOptions = {}): Promise<{
  configPath: string
  entry: HostExtensionEntry
  state: HostExtensionsState
}> {
  const pluginRoot = resolve(options.pluginRoot ?? defaultPluginRoot())
  const manifestPath = join(pluginRoot, 'package.json')
  const modulePath = join(pluginRoot, 'dist', 'index.js')

  if (!options.allowMissingBuild) {
    try {
      await access(modulePath)
    }
    catch {
      throw new Error(`Built plugin module not found at ${modulePath}. Run "pnpm --filter @yunyoujun/craft-hub-plugin-studio build" first.`)
    }
  }

  const dataDir = resolveCraftHubDataDir(options)
  const configPath = join(dataDir, 'host-extensions.json')
  const current = await readHostExtensionsState(configPath)
  const entry: HostExtensionEntry = {
    id: STUDIO_CRAFT_HUB_PLUGIN_ID,
    name: STUDIO_CRAFT_HUB_PLUGIN_NAME,
    manifestPath,
    modules: [modulePath],
    enabled: true,
  }
  const state: HostExtensionsState = {
    schemaVersion: 1,
    extensions: [...current.extensions.filter(item => item.id !== entry.id), entry],
    ...(current.bundled && Object.keys(current.bundled).length ? { bundled: current.bundled } : {}),
  }

  if (!options.dryRun)
    await writeFileAtomic(configPath, `${JSON.stringify(state, null, 2)}\n`)

  return { configPath, entry, state }
}

/** Remove `@yunyoujun/craft-hub-plugin-studio` from Craft Hub's `host-extensions.json`. */
export async function unregisterStudioHostExtension(options: Pick<RegisterHostExtensionOptions, 'dataDir' | 'applicationName' | 'dryRun' | 'env' | 'platform'> = {}): Promise<{
  configPath: string
  removed: boolean
  state: HostExtensionsState
}> {
  const dataDir = resolveCraftHubDataDir(options)
  const configPath = join(dataDir, 'host-extensions.json')
  const current = await readHostExtensionsState(configPath)
  const nextExtensions = current.extensions.filter(item => item.id !== STUDIO_CRAFT_HUB_PLUGIN_ID)
  const removed = nextExtensions.length !== current.extensions.length
  const state: HostExtensionsState = {
    schemaVersion: 1,
    extensions: nextExtensions,
    ...(current.bundled && Object.keys(current.bundled).length ? { bundled: current.bundled } : {}),
  }

  if (removed && !options.dryRun)
    await writeFileAtomic(configPath, `${JSON.stringify(state, null, 2)}\n`)

  return { configPath, removed, state }
}

function parseCliArgs(argv: string[]): { unregister: boolean, dryRun: boolean, dataDir?: string } {
  let unregister = false
  let dryRun = false
  let dataDir: string | undefined

  for (let index = 0; index < argv.length; index++) {
    const arg = argv[index]
    if (arg === '--unregister') {
      unregister = true
    }
    else if (arg === '--dry-run') {
      dryRun = true
    }
    else if (arg === '--data-dir') {
      dataDir = argv[++index]
      if (!dataDir)
        throw new Error('--data-dir requires a directory argument')
    }
    else if (arg?.startsWith('--data-dir=')) {
      dataDir = arg.slice('--data-dir='.length)
    }
  }
  return { unregister, dryRun, dataDir }
}

async function runCli(): Promise<void> {
  const args = parseCliArgs(process.argv.slice(2))
  if (args.unregister) {
    const result = await unregisterStudioHostExtension(args)
    process.stdout.write(`${JSON.stringify({ action: 'unregister', ...result }, null, 2)}\n`)
    return
  }
  const result = await registerStudioHostExtension(args)
  process.stdout.write(`${JSON.stringify({ action: 'register', ...result }, null, 2)}\n`)
}

const isMainModule = Boolean(process.argv[1]) && resolve(process.argv[1]!) === fileURLToPath(import.meta.url)

if (isMainModule) {
  runCli().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error))
    process.exitCode = 1
  })
}
