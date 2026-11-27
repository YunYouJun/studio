import type { AddressInfo } from 'node:net'
import { Buffer } from 'node:buffer'
import { access, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { buildHyperFramesProject } from './compiler'
import { DEFAULT_DIRECTOR } from './constants'
import { sha256 } from './project'
import { parseDirector, parseRig } from './schema'
import { createPreviewServer } from './server'

// Minimal valid 1x1 transparent PNG
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
)

const tempDirs: string[] = []

async function createTempRigFixture() {
  const dir = await mkdtemp(join(tmpdir(), 'still-motion-test-'))
  tempDirs.push(dir)

  await writeFile(join(dir, 'bg_far.png'), TINY_PNG)
  await writeFile(join(dir, 'staff.png'), TINY_PNG)
  await writeFile(join(dir, 'head.png'), TINY_PNG)

  const rig = parseRig({
    version: 'still-motion-rig/v2',
    theme: 'overdrive',
    charFit: 'cover',
    charSize: [1024, 1536],
    faceFocusY: 0.35,
    scene: {
      bg_far: 'bg_far.png',
    },
    pivots: {
      hips: [0.5, 0.85],
      neck: [0.55, 0.49],
      staffPivot: [0.24, 0.58],
    },
    layers: [
      {
        id: 'staff_complete',
        file: 'staff.png',
        parent: 'staff',
        renderOrder: 25,
        zOffset: 8,
        kParallax: 0.35,
      },
      {
        id: 'head_cool',
        file: 'head.png',
        parent: 'head',
        renderOrder: 30,
        zOffset: 16,
        kParallax: 0.7,
      },
    ],
  })

  const rigPath = join(dir, 'rig.json')
  await writeFile(rigPath, `${JSON.stringify(rig, null, 2)}\n`, 'utf8')
  return { dir, rig, rigPath }
}

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map(dir => rm(dir, { recursive: true, force: true })))
})

describe('still-motion schema', () => {
  it('accepts valid defaults and rejects non-increasing beat timestamps', () => {
    expect(parseDirector(DEFAULT_DIRECTOR).preset).toBe('mozuya-overdrive')
    expect(() => parseDirector({
      ...DEFAULT_DIRECTOR,
      beats: {
        ...DEFAULT_DIRECTOR.beats,
        drop1: DEFAULT_DIRECTOR.beats.shot2End - 0.1,
      },
    })).toThrow(/shot2End/u)
  })
})

describe('still-motion server & compiler', () => {
  it('serves state, enforces host/header/hash-conflict guards, and rejects asset traversal', async () => {
    const { rigPath, dir } = await createTempRigFixture()
    const server = await createPreviewServer({ rigPath, assetRoot: dir })
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', () => resolve()))
    const port = (server.address() as AddressInfo).port
    const base = `http://127.0.0.1:${port}`

    try {
      const stateRes = await fetch(`${base}/state`)
      expect(stateRes.status).toBe(200)
      const state = await stateRes.json() as { director: typeof DEFAULT_DIRECTOR, directorHash: string }
      expect(state.director.preset).toBe('mozuya-overdrive')

      // Missing header guard
      const noHdr = await fetch(`${base}/director`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ director: state.director, expectedHash: state.directorHash }),
      })
      expect(noHdr.status).toBe(403)

      // Path traversal rejection
      const esc = await fetch(`${base}/asset/..%2Fpackage.json`)
      expect([403, 404]).toContain(esc.status)

      // Valid save updates hash
      const nextDirector = { ...state.director, optics: { ...state.director.optics, aperture: 14.2 } }
      const saveRes = await fetch(`${base}/director`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'x-still-motion-preview': '1' },
        body: JSON.stringify({ director: nextDirector, expectedHash: state.directorHash }),
      })
      expect(saveRes.status).toBe(200)
      const saved = await saveRes.json() as { hash: string }
      expect(saved.hash).toBe(sha256(await readFile(join(dir, 'director.json'))))

      // Stale hash returns 409 Conflict
      const stale = await fetch(`${base}/director`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'x-still-motion-preview': '1' },
        body: JSON.stringify({ director: nextDirector, expectedHash: state.directorHash }),
      })
      expect(stale.status).toBe(409)
    }
    finally {
      await new Promise<void>((resolve, reject) => server.close(err => (err ? reject(err) : resolve())))
    }
  })

  it('builds a self-contained HyperFrames project with bundled engine runtime', async () => {
    const { dir, rigPath } = await createTempRigFixture()
    const outDir = join(dir, 'compiled')
    const receipt = await buildHyperFramesProject({
      rigPath,
      director: DEFAULT_DIRECTOR,
      outDir,
      assetRoot: dir,
    })

    expect(receipt.fps).toBe(60)
    expect(receipt.layerCount).toBe(2)
    await access(join(outDir, 'index.html'))
    await access(join(outDir, 'engine-runtime.js'))
    await access(join(outDir, 'rig.json'))
    await access(join(outDir, 'director.json'))
    await access(join(outDir, 'receipt.json'))
    await access(join(outDir, 'assets/gsap.min.js'))
    await access(join(outDir, 'staff.png'))
  })
})
