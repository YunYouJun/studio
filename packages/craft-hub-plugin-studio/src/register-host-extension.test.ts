import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  registerStudioHostExtension,
  resolveCraftHubDataDir,
  unregisterStudioHostExtension,
} from './register-host-extension.js'
import { STUDIO_CRAFT_HUB_PLUGIN_ID } from './types.js'

const tempDirs: string[] = []

async function createTempDir(prefix: string): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), prefix))
  tempDirs.push(dir)
  return dir
}

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map(dir => rm(dir, { recursive: true, force: true })))
})

describe('registerStudioHostExtension', () => {
  it('registers and unregisters idempotently while preserving existing extensions and bundled choices', async () => {
    const root = await createTempDir('studio-host-ext-')
    const dataDir = join(root, 'craft-hub-data')
    const pluginRoot = join(root, 'plugin')
    await mkdir(join(pluginRoot, 'dist'), { recursive: true })
    await writeFile(join(pluginRoot, 'package.json'), '{"name":"@yunyoujun/craft-hub-plugin-studio"}\n', 'utf8')
    await writeFile(join(pluginRoot, 'dist', 'index.js'), 'export default {}\n', 'utf8')

    await mkdir(dataDir, { recursive: true })
    await writeFile(join(dataDir, 'host-extensions.json'), JSON.stringify({
      schemaVersion: 1,
      extensions: [{
        id: '@other/craft-hub-plugin-demo',
        name: 'Demo',
        manifestPath: '/tmp/demo/package.json',
        modules: ['/tmp/demo/index.js'],
        enabled: true,
      }],
      bundled: { 'sample-extension': false },
    }), 'utf8')

    const registered = await registerStudioHostExtension({ dataDir, pluginRoot })
    expect(registered.entry.id).toBe(STUDIO_CRAFT_HUB_PLUGIN_ID)
    expect(registered.state.extensions.map(item => item.id)).toEqual([
      '@other/craft-hub-plugin-demo',
      STUDIO_CRAFT_HUB_PLUGIN_ID,
    ])
    expect(registered.state.bundled).toEqual({ 'sample-extension': false })

    // Re-running registration should remain idempotent.
    const reregistered = await registerStudioHostExtension({ dataDir, pluginRoot })
    expect(reregistered.state.extensions).toHaveLength(2)

    const removed = await unregisterStudioHostExtension({ dataDir })
    expect(removed.removed).toBe(true)
    const saved = JSON.parse(await readFile(join(dataDir, 'host-extensions.json'), 'utf8')) as {
      extensions: Array<{ id: string }>
      bundled?: Record<string, boolean>
    }
    expect(saved.extensions.map(item => item.id)).toEqual(['@other/craft-hub-plugin-demo'])
    expect(saved.bundled).toEqual({ 'sample-extension': false })
  })

  it('respects CRAFT_HUB_DATA_DIR override', () => {
    expect(resolveCraftHubDataDir({ env: { CRAFT_HUB_DATA_DIR: '/tmp/custom-craft-hub' } }))
      .toBe('/tmp/custom-craft-hub')
  })
})
