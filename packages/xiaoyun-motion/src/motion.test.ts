import type { AddressInfo } from 'node:net'
import type { CharacterAssets, XiaoyunMotion } from './types'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { get } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { sha256 } from './assets'
import { buildComposition } from './compiler'
import { SOURCE_SHA256 } from './constants'
import { buildProject } from './project'
import { parseMotion } from './schema'
import { createPreviewServer } from './server'

function fixture(): { assets: CharacterAssets, motion: XiaoyunMotion } {
  const region = { mask: 'M0 0 L10 0 L10 10 Z', origin: '5 5', closed: 'M0 5 L10 5', indices: [0] }
  return {
    assets: { source: '<svg xmlns="http://www.w3.org/2000/svg" width="1144" height="1375"><path d="M0 0 L10 10"/></svg>', sourceSha256: SOURCE_SHA256, rigSha256: 'test', rig: {
      version: 'xiaoyun-rig/v1',
      sourceSha256: SOURCE_SHA256,
      sourceOpacity: 0.9960784314,
      sourceScale: 0.5,
      pivot: '600 1324',
      features: { left: region, right: region, mouth: region },
      hairOcclusion: { mask: region.mask, indices: [0] },
      hair: [],
    } },
    motion: {
      version: 'xiaoyun-motion/v1',
      asset: { id: 'xiaoyun-flat-v2', sha256: SOURCE_SHA256 },
      name: '动作测试',
      intent: '',
      duration: 9,
      speed: 1,
      sway: { enabled: true, intensity: 1, ease: 'sine.inOut', poses: [{ at: 0.5, duration: 0.5, rotation: 4, x: 10, y: 0, scaleX: 1, scaleY: 1 }] },
      hair: { enabled: false, intensity: 1, ease: 'sine.inOut', stops: [] },
      blink: { enabled: true, times: [1, 3], close: 0.075, hold: 0.058, open: 0.142, rightDelay: 0.008, closeEase: 'power2.in', openEase: 'power2.out' },
      mouth: { enabled: false, ease: 'sine.inOut', windows: [], stops: [], closed: [], audioAlignment: false },
    },
  }
}

describe('motion input contract', () => {
  it('rejects overlapping blinks and movements beyond the final frame', () => {
    const { motion } = fixture()
    motion.blink.times = [1, 1.1]
    expect(() => parseMotion(motion)).toThrow('overlap')
    motion.blink.times = [8.9]
    expect(() => parseMotion(motion)).toThrow('beyond')
  })

  it('rejects mouth poses outside speech and unknown easing/code fields', () => {
    const { motion } = fixture()
    motion.mouth.stops = [{ at: 2, duration: 0.1, scaleX: 1, scaleY: 0.5 }]
    expect(() => parseMotion(motion)).toThrow('speaking window')
    expect(() => parseMotion({ ...fixture().motion, script: 'alert(1)' })).toThrow()
    expect(() => parseMotion({ ...fixture().motion, speed: Number.NaN })).toThrow()
    motion.mouth.stops = []
    motion.mouth.windows = [{ start: 1, end: 2 }]
    motion.mouth.closed = [{ start: 1.3, end: 1.31 }]
    expect(() => parseMotion(motion)).toThrow('transitions cannot overlap')
  })

  it('keeps duration consistent when speeding up, without changing source geometry', () => {
    const { motion, assets } = fixture()
    motion.speed = 2
    const built = buildComposition(assets, motion)
    expect(built.duration).toBe(4.5)
    expect(built.html).toContain('data-duration="4.5"')
    expect(built.html).toContain('d="M0 0 L10 10"')
    expect(built.html.match(/d="M0 0 L10 10"/gu)).toHaveLength(1)
    expect(built.html).not.toContain('tl.play(')
    motion.asset.sha256 = '0'.repeat(64)
    expect(() => buildComposition(assets, motion)).toThrow('hashes do not match')
  })
})

describe('preview saves', () => {
  const cleanups: (() => Promise<unknown>)[] = []
  afterEach(async () => {
    for (const cleanup of cleanups.splice(0))
      await cleanup()
  })

  it('binds the build receipt to the exact files it writes', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'xiaoyun-build-'))
    cleanups.push(() => rm(directory, { recursive: true, force: true }))
    const { motion, assets } = fixture()
    const receipt = await buildProject(assets, motion, directory)
    expect(receipt.motionSha256).toBe(sha256(await readFile(join(directory, 'motion.json'))))
    expect(receipt.compositionSha256).toBe(sha256(await readFile(join(directory, 'index.html'))))
    expect(receipt.gsapSha256).toBe(sha256(await readFile(join(directory, 'assets/gsap.min.js'))))
  })

  async function start() {
    const directory = await mkdtemp(join(tmpdir(), 'xiaoyun-motion-'))
    const path = join(directory, 'motion.json')
    const { assets, motion } = fixture()
    const original = `${JSON.stringify(motion, null, 2)}\n`
    await writeFile(path, original)
    const server = await createPreviewServer(assets, path, new Map([
      ['/', { content: '<div id="app"></div>', contentType: 'text/html; charset=utf-8' }],
      ['/preview-assets/viewer.js', { content: 'export const viewer = true', contentType: 'text/javascript; charset=utf-8' }],
    ]))
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
    cleanups.push(async () => {
      await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()))
      await rm(directory, { recursive: true, force: true })
    })
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
    const save = (data: unknown) => fetch(`${url}/config`, { method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-Xiaoyun-Preview': '1' }, body: JSON.stringify(data) })
    return { path, motion, original, save, url }
  }

  it('serves only the built viewer assets without exposing local files', async () => {
    const { url } = await start()
    const page = await fetch(url)
    expect(page.headers.get('content-type')).toContain('text/html')
    expect(await page.text()).toContain('id="app"')
    const script = await fetch(`${url}/preview-assets/viewer.js`)
    expect(script.headers.get('content-type')).toContain('text/javascript')
    expect(await script.text()).toContain('export const viewer')
    expect((await fetch(`${url}/preview-assets/missing.js`)).status).toBe(404)
    expect((await fetch(`${url}/preview-assets/..%2F..%2Fpackage.json`)).status).toBe(404)
    const untrustedHost = await new Promise<number | undefined>((resolve, reject) => {
      get(url, { headers: { Host: 'untrusted.example' } }, (response) => {
        response.resume()
        resolve(response.statusCode)
      }).on('error', reject)
    })
    expect(untrustedHost).toBe(403)
  })

  it('preserves a newer Codex edit when a stale preview saves', async () => {
    const { path, motion, original, save } = await start()
    const newer = `${JSON.stringify({ ...motion, name: 'Codex 刚刚修改的动作' })}\n`
    await writeFile(path, newer)
    const response = await save({ motion, expectedHash: sha256(original) })
    expect(response.status).toBe(409)
    expect(await readFile(path, 'utf8')).toBe(newer)
  })

  it('saves valid edits and rejects invalid or cross-origin writes', async () => {
    const { path, motion, original, save, url } = await start()
    motion.sway.intensity = 0.5
    const response = await save({ motion, expectedHash: sha256(original) })
    expect(response.status).toBe(200)
    const saved = await readFile(path, 'utf8')
    expect(JSON.parse(saved).sway.intensity).toBe(0.5)
    expect((await response.json()).hash).toBe(sha256(saved))
    motion.speed = 0
    expect((await save({ motion, expectedHash: sha256(saved) })).status).toBe(400)
    expect(await readFile(path, 'utf8')).toBe(saved)
    expect((await fetch(`${url}/config`, { method: 'PUT', headers: { 'Origin': 'https://example.com', 'X-Xiaoyun-Preview': '1' }, body: '{}' })).status).toBe(403)
  })
})
