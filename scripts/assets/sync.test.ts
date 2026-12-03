import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { FOLDER_MIME_TYPE, MANIFEST_FILENAME } from '../references/constants.mjs'
import { SHARED_ASSET_MANIFEST_KIND } from './constants.mjs'
import {
  getSharedAssetsStatus,
  initSharedAssets,
  pullSharedAssets,
  pushSharedAssets,
} from './sync.mjs'

function sha256(content) {
  return createHash('sha256').update(content).digest('hex')
}

function createMockDrive() {
  let seq = 1
  const items = new Map()
  const contents = new Map()
  const calls = []

  const videosId = 'drive-videos-root'
  items.set(videosId, {
    id: videosId,
    name: 'YunYouJun-Videos',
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

  return { runner, items, contents, calls }
}

const tempRoots = []

async function makeTempDir(prefix = 'studio-assets-test-') {
  const dir = await mkdtemp(join(tmpdir(), prefix))
  tempRoots.push(dir)
  return dir
}

afterEach(async () => {
  await Promise.all(tempRoots.splice(0).map(dir => rm(dir, { recursive: true, force: true })))
})

describe('scripts/assets/sync', () => {
  it('initializes YunYouJun-Videos/_shared/assets, pushes PSDs incrementally, and pulls cleanly', async () => {
    const srcDir = join(await makeTempDir(), 'shared-assets-src')
    const dstDir = join(await makeTempDir(), 'shared-assets-dst')
    const drive = createMockDrive()

    const initRes = await initSharedAssets({ dir: srcDir }, drive.runner)
    expect(initRes.manifestState).toBe('created_and_uploaded')
    expect(initRes.createdFolders).toEqual([
      'YunYouJun-Videos/_shared',
      'YunYouJun-Videos/_shared/assets',
      'YunYouJun-Videos/_shared/assets/psd',
      'YunYouJun-Videos/_shared/assets/3d',
    ])

    await mkdir(join(srcDir, 'psd/fairy-tale-xiaowu'), { recursive: true })
    await writeFile(join(srcDir, 'psd/fairy-tale-xiaowu/sample.psd'), 'mock-psd-bytes')

    const statusBefore = await getSharedAssetsStatus({ dir: srcDir })
    expect(statusBefore.newLocal).toEqual(['psd/fairy-tale-xiaowu/sample.psd'])

    const pushRes = await pushSharedAssets({ dir: srcDir }, drive.runner)
    expect(pushRes.uploaded).toEqual(['psd/fairy-tale-xiaowu/sample.psd'])
    expect(pushRes.manifestUpdated).toBe(true)

    const manifest = JSON.parse(await readFile(join(srcDir, MANIFEST_FILENAME), 'utf8'))
    expect(manifest.kind).toBe(SHARED_ASSET_MANIFEST_KIND)
    expect(manifest.driveRootName).toBe('YunYouJun-Videos/_shared/assets')
    expect(manifest.entries[0].category).toBe('psd')
    expect(manifest.entries[0].sha256).toBe(sha256('mock-psd-bytes'))

    const statusAfter = await getSharedAssetsStatus({ dir: srcDir })
    expect(statusAfter.unchanged).toEqual(['psd/fairy-tale-xiaowu/sample.psd'])
    expect(statusAfter.newLocal).toEqual([])

    const pullRes = await pullSharedAssets({ dir: dstDir, driveRootId: initRes.driveRootId }, drive.runner)
    expect(pullRes.downloaded).toEqual(['psd/fairy-tale-xiaowu/sample.psd'])
    expect(await readFile(join(dstDir, 'psd/fairy-tale-xiaowu/sample.psd'), 'utf8')).toBe('mock-psd-bytes')
  })
})
