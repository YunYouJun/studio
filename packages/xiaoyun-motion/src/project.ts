import type { CharacterAssets, XiaoyunMotion } from './types'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { sha256 } from './assets'
import { buildComposition } from './compiler'
import { parseMotion } from './schema'

const require = createRequire(import.meta.url)

export async function loadMotion(path: string) {
  const text = await readFile(path, 'utf8')
  return { motion: parseMotion(JSON.parse(text)), hash: sha256(text) }
}

export async function gsapRuntime() {
  return readFile(require.resolve('gsap/dist/gsap.min.js'), 'utf8')
}

export async function buildProject(assets: CharacterAssets, motion: XiaoyunMotion, output: string) {
  const compiled = buildComposition(assets, motion)
  const motionText = `${JSON.stringify(motion, null, 2)}\n`
  const runtime = await gsapRuntime()
  await mkdir(join(output, 'assets'), { recursive: true })
  await writeFile(join(output, 'index.html'), compiled.html)
  await writeFile(join(output, 'assets/gsap.min.js'), runtime)
  const gsapReadme = await readFile(join(dirname(require.resolve('gsap/package.json')), 'README.md'), 'utf8')
  await writeFile(join(output, 'assets/GSAP-README.md'), gsapReadme)
  for (const [name, content] of Object.entries(compiled.maps))
    await writeFile(join(output, `assets/${name}-map.svg`), content)
  await writeFile(join(output, 'motion.json'), motionText)
  const receipt = {
    version: 'xiaoyun-build/v1',
    sourceSha256: assets.sourceSha256,
    rigSha256: assets.rigSha256,
    motionSha256: sha256(motionText),
    compositionSha256: sha256(compiled.html),
    duration: compiled.duration,
    plannedFps: 30,
    pathCount: compiled.pathCount,
    duplicatedFeatureGeometry: false,
    gsap: '3.14.2',
    gsapSha256: sha256(runtime),
    appearance: 'accepted-source',
    motion: 'experimental',
    audio: 'silent-mouth-beats-not-lip-sync',
  }
  await writeFile(join(output, 'receipt.json'), `${JSON.stringify(receipt, null, 2)}\n`)
  await writeFile(join(output, 'index.motion.json'), `${JSON.stringify({ duration: compiled.duration, assertions: [{ kind: 'staysInFrame', selector: '#animated-stage' }] }, null, 2)}\n`)
  return receipt
}
