import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { FOLDER_MIME_TYPE, MANIFEST_FILENAME } from '../references/constants.mjs'
import { CONTROL_MANIFEST_KIND } from './constants.mjs'
import {
  getControlStoreStatus,
  initControlStore,
  pullControlStore,
  pushControlStore,
} from './sync.mjs'

function sha256(content) {
  return createHash('sha256').update(content).digest('hex')
}

function createMockDrive() {
  let seq = 1
  const items = new Map()
  const contents = new Map()

  const videosId = 'drive-videos-root'
  items.set(videosId, {
    id: videosId,
    name: 'YunYouJun-Videos',
    mimeType: FOLDER_MIME_TYPE,
    parents: ['root'],
  })

  async function runner(args) {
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

  return { runner, items, contents }
}

const tempRoots = []

async function makeTempDir(prefix = 'studio-control-sync-test-') {
  const dir = await mkdtemp(join(tmpdir(), prefix))
  tempRoots.push(dir)
  return dir
}

afterEach(async () => {
  await Promise.all(tempRoots.splice(0).map(dir => rm(dir, { recursive: true, force: true })))
})

describe('scripts/control/sync', () => {
  it('initializes YunYouJun-Videos/_shared/control, pushes control state ignoring lock dirs, and pulls cleanly', async () => {
    const srcDir = join(await makeTempDir(), 'control-src')
    const dstDir = join(await makeTempDir(), 'control-dst')
    const drive = createMockDrive()

    const initRes = await initControlStore({ dir: srcDir }, drive.runner)
    expect(initRes.manifestState).toBe('created_and_uploaded')
    expect(initRes.createdFolders).toEqual([
      'YunYouJun-Videos/_shared',
      'YunYouJun-Videos/_shared/control',
      'YunYouJun-Videos/_shared/control/campaign-controls',
      'YunYouJun-Videos/_shared/control/campaign-workspace-head',
      'YunYouJun-Videos/_shared/control/campaign-workspace-revision',
      'YunYouJun-Videos/_shared/control/projects',
      'YunYouJun-Videos/_shared/control/series',
      'YunYouJun-Videos/_shared/control/campaign-archives',
      'YunYouJun-Videos/_shared/control/campaign-archive-tombstones',
      'YunYouJun-Videos/_shared/control/archive-execution-leases',
      'YunYouJun-Videos/_shared/control/receipts',
    ])

    await mkdir(join(srcDir, 'campaign-controls'), { recursive: true })
    await writeFile(join(srcDir, 'campaign-controls/studio-local-user'), '[{"id":"c1"}]')
    await mkdir(join(srcDir, '.studio-control.lock.d/epochs'), { recursive: true })
    await writeFile(join(srcDir, '.studio-control.lock.d/epochs/epoch-1.lock'), '{"state":"released"}')

    const statusBefore = await getControlStoreStatus({ dir: srcDir })
    expect(statusBefore.newLocal).toEqual(['campaign-controls/studio-local-user'])

    const pushRes = await pushControlStore({ dir: srcDir }, drive.runner)
    expect(pushRes.uploaded).toEqual(['campaign-controls/studio-local-user'])
    expect(pushRes.manifestUpdated).toBe(true)

    const manifest = JSON.parse(await readFile(join(srcDir, MANIFEST_FILENAME), 'utf8'))
    expect(manifest.kind).toBe(CONTROL_MANIFEST_KIND)
    expect(manifest.driveRootName).toBe('YunYouJun-Videos/_shared/control')
    expect(manifest.entries).toHaveLength(1)
    expect(manifest.entries[0].category).toBe('campaign-controls')
    expect(manifest.entries[0].sha256).toBe(sha256('[{"id":"c1"}]'))

    const statusAfter = await getControlStoreStatus({ dir: srcDir })
    expect(statusAfter.unchanged).toEqual(['campaign-controls/studio-local-user'])
    expect(statusAfter.newLocal).toEqual([])

    const pullRes = await pullControlStore({ dir: dstDir, driveRootId: initRes.driveRootId }, drive.runner)
    expect(pullRes.downloaded).toEqual(['campaign-controls/studio-local-user'])
    expect(await readFile(join(dstDir, 'campaign-controls/studio-local-user'), 'utf8')).toBe('[{"id":"c1"}]')
  })
})
