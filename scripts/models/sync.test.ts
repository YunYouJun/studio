import { Buffer } from 'node:buffer'
import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { FOLDER_MIME_TYPE, MANIFEST_FILENAME } from '../references/constants.mjs'
import { MODELS_DRIVE_FOLDER_NAME, MODELS_MANIFEST_KIND } from './constants.mjs'
import {
  getModelsStatus,
  initModels,
  pullModels,
  pushModels,
} from './sync.mjs'

function sha256(content) {
  return createHash('sha256').update(content).digest('hex')
}

function createMockDrive() {
  let seq = 1
  const items = new Map()
  const contents = new Map()
  const calls = []

  const modelsRootId = 'drive-models-root'
  items.set(modelsRootId, {
    id: modelsRootId,
    name: MODELS_DRIVE_FOLDER_NAME,
    mimeType: FOLDER_MIME_TYPE,
    parents: ['root'],
  })

  async function runner(args) {
    calls.push(args)
    const [ns, cmd, ...rest] = args

    if (ns === 'readonly' && cmd === 'search') {
      const exactIdx = rest.indexOf('--name-exact')
      const exactName = exactIdx >= 0 ? rest[exactIdx + 1] : undefined
      return JSON.stringify([...items.values()].filter(item => !exactName || item.name === exactName))
    }

    if (ns === 'readonly' && cmd === 'ls') {
      const folderId = rest[0]
      return JSON.stringify([...items.values()].filter(item => item.parents.includes(folderId)))
    }

    if (ns === 'readonly' && cmd === 'download') {
      const fileId = rest[0]
      const outIdx = rest.indexOf('--out')
      const outPath = rest[outIdx + 1]
      const payload = contents.get(fileId)
      if (!payload)
        throw new Error(`Mock file ${fileId} not found`)
      await writeFile(outPath, payload)
      return ''
    }

    if (ns === 'mutate' && cmd === 'mkdir') {
      const name = rest[0]
      const parentIdx = rest.indexOf('--parent')
      const parentId = rest[parentIdx + 1]
      const id = `folder-${seq++}`
      items.set(id, { id, name, mimeType: FOLDER_MIME_TYPE, parents: [parentId] })
      return JSON.stringify({ id, name, mimeType: FOLDER_MIME_TYPE })
    }

    if (ns === 'mutate' && cmd === 'upload') {
      const filePath = rest[0]
      const parentIdx = rest.indexOf('--parent')
      const parentId = rest[parentIdx + 1]
      const id = `file-${seq++}`
      const name = filePath.split('/').pop()
      const data = await readFile(filePath)
      items.set(id, { id, name, mimeType: 'application/octet-stream', parents: [parentId] })
      contents.set(id, data)
      return JSON.stringify({ id, name })
    }

    if (ns === 'mutate' && cmd === 'trash') {
      const fileId = rest[0]
      items.delete(fileId)
      contents.delete(fileId)
      return JSON.stringify({ id: fileId, trashed: true })
    }

    throw new Error(`Unexpected mock gdrive command: ${args.join(' ')}`)
  }

  return { runner, items, contents, calls, modelsRootId }
}

const tempRoots = []

async function makeTempDir(prefix = 'studio-models-test-') {
  const dir = await mkdtemp(join(tmpdir(), prefix))
  tempRoots.push(dir)
  return dir
}

afterEach(async () => {
  await Promise.all(tempRoots.splice(0).map(dir => rm(dir, { recursive: true, force: true })))
})

describe('scripts/models/sync', () => {
  it('initializes top-level YunLeFun-Models categories, pushes nested models and CATALOG.json, and pulls cleanly', async () => {
    const srcDir = join(await makeTempDir(), 'models-src')
    const dstDir = join(await makeTempDir(), 'models-dst')
    const drive = createMockDrive()

    const initRes = await initModels({ dir: srcDir }, drive.runner)
    expect(initRes.manifestState).toBe('created_and_uploaded')
    expect(initRes.driveRootId).toBe(drive.modelsRootId)
    expect(initRes.createdFolders).toEqual([
      'YunLeFun-Models/characters',
      'YunLeFun-Models/vehicles',
      'YunLeFun-Models/buildings',
      'YunLeFun-Models/scenes',
      'YunLeFun-Models/props',
    ])

    await mkdir(join(srcDir, 'vehicles/yunbot-01'), { recursive: true })
    const assetJson = '{"version":2}\n'
    const catalogJson = '{"schemaVersion":1,"models":[]}\n'
    await writeFile(join(srcDir, 'vehicles/yunbot-01/asset.json'), assetJson)
    await writeFile(join(srcDir, 'CATALOG.json'), catalogJson)

    const statusBefore = await getModelsStatus({ dir: srcDir })
    expect(statusBefore.newLocal).toEqual([
      'CATALOG.json',
      'vehicles/yunbot-01/asset.json',
    ])

    const pushRes = await pushModels({ dir: srcDir }, drive.runner)
    expect(pushRes.uploaded).toEqual([
      'CATALOG.json',
      'vehicles/yunbot-01/asset.json',
    ])
    expect(pushRes.manifestUpdated).toBe(true)

    const manifest = JSON.parse(await readFile(join(srcDir, MANIFEST_FILENAME), 'utf8'))
    expect(manifest.kind).toBe(MODELS_MANIFEST_KIND)
    expect(manifest.driveRootName).toBe('YunLeFun-Models')
    expect(manifest.categories).toEqual(['characters', 'vehicles', 'buildings', 'scenes', 'props'])
    expect(manifest.entries).toEqual([
      expect.objectContaining({
        path: 'CATALOG.json',
        category: 'root',
        sha256: sha256(catalogJson),
      }),
      expect.objectContaining({
        path: 'vehicles/yunbot-01/asset.json',
        category: 'vehicles',
        sha256: sha256(assetJson),
      }),
    ])

    const statusAfter = await getModelsStatus({ dir: srcDir })
    expect(statusAfter.unchanged).toEqual([
      'CATALOG.json',
      'vehicles/yunbot-01/asset.json',
    ])
    expect(statusAfter.newLocal).toEqual([])

    const pullRes = await pullModels({ dir: dstDir, driveRootId: initRes.driveRootId }, drive.runner)
    expect(pullRes.downloaded).toEqual([
      'CATALOG.json',
      'vehicles/yunbot-01/asset.json',
    ])
    expect(await readFile(join(dstDir, 'CATALOG.json'), 'utf8')).toBe(catalogJson)
    expect(await readFile(join(dstDir, 'vehicles/yunbot-01/asset.json'), 'utf8')).toBe(assetJson)
  })

  it('ignores transient Blender backups and Python caches, and prunes legacy manifest entries', async () => {
    const srcDir = join(await makeTempDir(), 'models-prune')
    const drive = createMockDrive()

    const initRes = await initModels({ dir: srcDir }, drive.runner)
    await mkdir(join(srcDir, 'scenes/keynote-studio'), { recursive: true })
    await mkdir(join(srcDir, 'characters/xiaoyun-chibi/__pycache__'), { recursive: true })
    await writeFile(join(srcDir, 'scenes/keynote-studio/stage.blend'), 'blend-bytes')
    await writeFile(join(srcDir, 'scenes/keynote-studio/stage.blend1'), 'backup-bytes')
    await writeFile(join(srcDir, 'characters/xiaoyun-chibi/__pycache__/retarget.cpython-313.pyc'), 'pyc-bytes')
    await writeFile(join(srcDir, 'characters/xiaoyun-chibi/build.py'), 'print("ok")')

    const legacyBlend1Id = 'legacy-blend1-file'
    const legacyPycId = 'legacy-pyc-file'
    drive.items.set(legacyBlend1Id, {
      id: legacyBlend1Id,
      name: 'stage.blend1',
      mimeType: 'application/octet-stream',
      parents: [initRes.driveRootId],
    })
    drive.items.set(legacyPycId, {
      id: legacyPycId,
      name: 'retarget.cpython-313.pyc',
      mimeType: 'application/octet-stream',
      parents: [initRes.driveRootId],
    })

    const legacyManifest = {
      schemaVersion: 1,
      kind: MODELS_MANIFEST_KIND,
      driveRootName: 'YunLeFun-Models',
      driveRootId: initRes.driveRootId,
      categories: ['characters', 'vehicles'],
      updatedAt: '2026-12-17T00:00:00.000Z',
      entries: [
        {
          path: 'scenes/keynote-studio/stage.blend1',
          category: 'scenes',
          driveFileId: legacyBlend1Id,
          sha256: sha256('backup-bytes'),
          sizeBytes: 12,
          updatedAt: '2026-12-17T00:00:00.000Z',
        },
        {
          path: 'characters/xiaoyun-chibi/__pycache__/retarget.cpython-313.pyc',
          category: 'characters',
          driveFileId: legacyPycId,
          sha256: sha256('pyc-bytes'),
          sizeBytes: 9,
          updatedAt: '2026-12-17T00:00:00.000Z',
        },
      ],
    }

    const remoteManifestEntry = [...drive.items.values()].find(item => item.name === MANIFEST_FILENAME)
    expect(remoteManifestEntry).toBeDefined()
    drive.contents.set(remoteManifestEntry.id, Buffer.from(`${JSON.stringify(legacyManifest, null, 2)}\n`, 'utf8'))
    await writeFile(join(srcDir, MANIFEST_FILENAME), `${JSON.stringify(legacyManifest, null, 2)}\n`, 'utf8')

    const statusBefore = await getModelsStatus({ dir: srcDir })
    expect(statusBefore.newLocal).toEqual([
      'characters/xiaoyun-chibi/build.py',
      'scenes/keynote-studio/stage.blend',
    ])
    expect(statusBefore.ignoredInManifest).toEqual([
      'characters/xiaoyun-chibi/__pycache__/retarget.cpython-313.pyc',
      'scenes/keynote-studio/stage.blend1',
    ])

    const pushRes = await pushModels({ dir: srcDir }, drive.runner)
    expect(pushRes.uploaded).toEqual([
      'characters/xiaoyun-chibi/build.py',
      'scenes/keynote-studio/stage.blend',
    ])
    expect(pushRes.prunedIgnored).toEqual([
      'characters/xiaoyun-chibi/__pycache__/retarget.cpython-313.pyc',
      'scenes/keynote-studio/stage.blend1',
    ])
    expect(drive.items.has(legacyBlend1Id)).toBe(false)
    expect(drive.items.has(legacyPycId)).toBe(false)

    const updatedManifest = JSON.parse(await readFile(join(srcDir, MANIFEST_FILENAME), 'utf8'))
    expect(updatedManifest.categories).toEqual(['characters', 'vehicles', 'buildings', 'scenes', 'props'])
    expect(updatedManifest.entries.map(entry => entry.path)).toEqual([
      'characters/xiaoyun-chibi/build.py',
      'scenes/keynote-studio/stage.blend',
    ])
  })
})
