import type { StillMotionDirector, StillMotionRig, StillMotionState } from './types'
import { createHash } from 'node:crypto'
import { accessSync, constants } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, isAbsolute, join, relative, resolve } from 'node:path'
import { defaultDirectorForRig, parseDirector, parseRig } from './schema'

const require = createRequire(import.meta.url)

export function sha256(content: string | Uint8Array): string {
  return createHash('sha256').update(content).digest('hex')
}

function fileExists(path: string): boolean {
  try {
    accessSync(path, constants.R_OK)
    return true
  }
  catch {
    return false
  }
}

/** Resolve the root directory containing the asset paths referenced inside `rig.json`. */
export function resolveAssetRoot(rigPath: string, rig: StillMotionRig, explicitRoot?: string): string {
  if (explicitRoot)
    return resolve(explicitRoot)

  const sampleRel = rig.scene.bg_far || rig.layers[0]?.file
  let current = dirname(resolve(rigPath))
  for (let i = 0; i < 6; i++) {
    if (sampleRel && fileExists(resolve(current, sampleRel)))
      return current
    const parent = dirname(current)
    if (parent === current)
      break
    current = parent
  }
  return dirname(resolve(rigPath))
}

/** Resolve a relative asset path strictly within `assetRoot` without traversal escape. */
export function resolveSafeAsset(assetRoot: string, relPath: string): string {
  const root = resolve(assetRoot)
  const target = resolve(root, relPath)
  const rel = relative(root, target)
  if (!rel || rel.startsWith('..') || isAbsolute(rel))
    throw new Error(`非法资源路径（超出资产根目录）: ${relPath}`)
  return target
}

/** Verify every scene and layer file referenced by `rig.json` exists safely on disk. */
export function validateProjectAssets(rig: StillMotionRig, assetRoot: string): string[] {
  const paths = [
    rig.scene.bg_far,
    ...(rig.scene.bg_mid ? [rig.scene.bg_mid] : []),
    ...(rig.scene.fg_shards ? [rig.scene.fg_shards] : []),
    ...rig.layers.map(layer => layer.file),
  ]
  const resolved: string[] = []
  for (const rel of paths) {
    const abs = resolveSafeAsset(assetRoot, rel)
    if (!fileExists(abs))
      throw new Error(`缺少材质文件：${abs}（对应 rig 中的 "${rel}"）`)
    resolved.push(abs)
  }
  return resolved
}

export async function loadRigFile(rigPath: string, explicitRoot?: string): Promise<{ rig: StillMotionRig, rigText: string, rigHash: string, assetRoot: string }> {
  const absRig = resolve(rigPath)
  const rigText = await readFile(absRig, 'utf8')
  const rig = parseRig(JSON.parse(rigText))
  const assetRoot = resolveAssetRoot(absRig, rig, explicitRoot)
  validateProjectAssets(rig, assetRoot)
  return { rig, rigText, rigHash: sha256(rigText), assetRoot }
}

export async function loadProjectState(
  rigPath: string,
  directorPath?: string,
  explicitRoot?: string,
  hasAudio = false,
): Promise<StillMotionState> {
  const absRig = resolve(rigPath)
  const { rig, assetRoot } = await loadRigFile(absRig, explicitRoot)
  const targetDirectorPath = resolve(directorPath || join(dirname(absRig), 'director.json'))

  let director: StillMotionDirector
  let directorText: string
  if (fileExists(targetDirectorPath)) {
    directorText = await readFile(targetDirectorPath, 'utf8')
    director = parseDirector(JSON.parse(directorText))
  }
  else {
    director = defaultDirectorForRig(rig)
    directorText = `${JSON.stringify(director, null, 2)}\n`
    await writeFile(targetDirectorPath, directorText, 'utf8')
  }

  return {
    rig,
    director,
    rigPath: absRig,
    directorPath: targetDirectorPath,
    directorHash: sha256(directorText),
    assetRoot,
    hasAudio,
  }
}

export async function gsapRuntime(): Promise<string> {
  return readFile(require.resolve('gsap/dist/gsap.min.js'), 'utf8')
}
