import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  createPortraitSimulatorServer,
  discoverStudioMedia,
  getMediaKind,
  resolveSafeMediaPath,
} from './portrait-simulator.mjs'

const REPO_ROOT = resolve(import.meta.dirname, '../..')
const tempDirs = []
const servers = []

async function createTempDir() {
  const dir = await mkdtemp(join(tmpdir(), 'studio-portrait-sim-'))
  tempDirs.push(dir)
  return dir
}

afterEach(async () => {
  await Promise.all(servers.splice(0).map(server => new Promise(resolveClose => server.close(() => resolveClose()))))
  await Promise.all(tempDirs.splice(0).map(dir => rm(dir, { recursive: true, force: true })))
})

describe('portrait-simulator', () => {
  it('classifies allowed video and image formats and rejects traversal paths', () => {
    expect(getMediaKind('master.mp4')).toBe('video')
    expect(getMediaKind('still.png')).toBe('image')
    expect(getMediaKind('script.ts')).toBeNull()

    expect(resolveSafeMediaPath('/repo', '.studio/videos/demo/renders/a.mp4')).toBe('/repo/.studio/videos/demo/renders/a.mp4')
    expect(resolveSafeMediaPath('/repo', '../../etc/passwd')).toBeNull()
    expect(resolveSafeMediaPath('/repo', '')).toBeNull()
  })

  it('discovers .studio renders and QA stills sorted with videos first', async () => {
    const dir = await createTempDir()
    await mkdir(join(dir, '.studio/videos/demo/renders'), { recursive: true })
    await mkdir(join(dir, '.studio/publish/demo/qa'), { recursive: true })
    await writeFile(join(dir, '.studio/videos/demo/renders/out.mp4'), 'fake-mp4')
    await writeFile(join(dir, '.studio/publish/demo/qa/frame.png'), 'fake-png')

    const items = await discoverStudioMedia(dir)
    expect(items.map(item => [item.kind, item.label])).toEqual([
      ['video', '.studio/videos/demo/renders/out.mp4'],
      ['image', '.studio/publish/demo/qa/frame.png'],
    ])
  })

  it('serves the simulator HTML, /api/media, and HTTP 206 byte ranges for video files', async () => {
    const dir = await createTempDir()
    await mkdir(join(dir, 'tools/portrait-preview'), { recursive: true })
    await mkdir(join(dir, '.studio/videos/demo/renders'), { recursive: true })
    const htmlSource = await import('node:fs/promises').then(fs => fs.readFile(join(REPO_ROOT, 'tools/portrait-preview/index.html'), 'utf8'))
    await writeFile(join(dir, 'tools/portrait-preview/index.html'), htmlSource)
    await writeFile(join(dir, '.studio/videos/demo/renders/sample.mp4'), '0123456789abcdef')
    await writeFile(join(dir, 'unlisted.mp4'), 'not a render')
    await symlink(join(dir, 'unlisted.mp4'), join(dir, '.studio/videos/demo/renders/link.mp4'))

    const server = createPortraitSimulatorServer({ repoRoot: dir })
    servers.push(server)
    await new Promise(resolveListen => server.listen(0, '127.0.0.1', () => resolveListen()))
    const addr = server.address()
    const baseUrl = `http://127.0.0.1:${addr.port}`

    const htmlRes = await fetch(`${baseUrl}/`)
    expect(htmlRes.status).toBe(200)
    const htmlText = await htmlRes.text()
    expect(htmlText).toContain('Studio 竖屏遮挡模拟器')

    const apiRes = await fetch(`${baseUrl}/api/media`)
    expect(apiRes.status).toBe(200)
    const mediaList = await apiRes.json()
    expect(mediaList).toHaveLength(1)

    const rangeRes = await fetch(`${baseUrl}${mediaList[0].url}`, {
      headers: { Range: 'bytes=2-7' },
    })
    expect(rangeRes.status).toBe(206)
    expect(rangeRes.headers.get('content-range')).toBe('bytes 2-7/16')
    expect(await rangeRes.text()).toBe('234567')

    for (const path of ['../../etc/passwd', 'unlisted.mp4', '.studio/videos/demo/renders/link.mp4']) {
      const blockedRes = await fetch(`${baseUrl}/media?path=${encodeURIComponent(path)}`)
      expect(blockedRes.status).toBe(403)
    }
  })
})
