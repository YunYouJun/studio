import type { BuiltProject, StillMotionDirector, StillMotionRig } from './types'
import { copyFile, mkdir, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build as viteBuild } from 'vite'
import { gsapRuntime, loadRigFile, resolveSafeAsset, sha256 } from './project'

export interface BuildCompositionOptions {
  rigPath: string
  director: StillMotionDirector
  outDir: string
  assetRoot?: string
}

function buildHtml(rig: StillMotionRig, director: StillMotionDirector): string {
  const duration = director.beats.duration
  const compositionId = `still-motion-${director.preset}`
  const preloadImgs = [
    rig.scene.bg_far,
    ...(rig.scene.bg_mid ? [rig.scene.bg_mid] : []),
    ...(rig.scene.fg_shards ? [rig.scene.fg_shards] : []),
    ...rig.layers.map(l => l.file),
  ].map(rel => `      <img src="./${rel}" alt="">`).join('\n')

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=1080,height=1440">
  <title>Still Motion · ${director.preset}</title>
  <script src="./assets/gsap.min.js"></script>
  <style>
    * { box-sizing: border-box; }
    html, body { margin: 0; width: 1080px; height: 1440px; overflow: hidden; background: #04070f; }
    #stage, #clip, canvas { position: relative; width: 1080px; height: 1440px; overflow: hidden; display: block; }
    .preload { position: absolute; width: 1px; height: 1px; opacity: 0; pointer-events: none; }
  </style>
</head>
<body>
  <div id="stage" data-composition-id="${compositionId}" data-start="0" data-duration="${duration}" data-fps="60" data-width="1080" data-height="1440">
    <div id="clip" class="clip" data-start="0" data-duration="${duration}" data-track-index="0">
      <canvas id="gl" width="1080" height="1440"></canvas>
    </div>
    <div class="preload" aria-hidden="true">
${preloadImgs}
    </div>
  </div>
  <script type="module">
    import { createStillMotionEngine } from './engine-runtime.js'

    const DURATION = ${duration}
    const COMPOSITION_ID = '${compositionId}'
    const canvas = document.getElementById('gl')
    const state = { t: 0 }

    const [rigRes, dirRes] = await Promise.all([fetch('./rig.json'), fetch('./director.json')])
    const [rig, director] = await Promise.all([rigRes.json(), dirRes.json()])
    const engine = await createStillMotionEngine(canvas, rig, director, '.')
    engine.renderAt(0)

    const tl = gsap.timeline({ paused: true })
    tl.to(state, { t: DURATION, duration: DURATION, ease: 'none', onUpdate: () => engine.renderAt(state.t) }, 0)

    window.__timelines = window.__timelines || {}
    window.__timelines[COMPOSITION_ID] = tl
  </script>
</body>
</html>
`
}

/** Compile a portable HyperFrames 60fps project sharing the exact WebGL2 runtime. */
export async function buildHyperFramesProject(options: BuildCompositionOptions): Promise<BuiltProject> {
  const outDir = resolve(options.outDir)
  const { rig, rigHash, assetRoot } = await loadRigFile(options.rigPath, options.assetRoot)

  await mkdir(join(outDir, 'assets'), { recursive: true })

  // Bundle engine.ts -> standalone ESM engine-runtime.js
  await viteBuild({
    configFile: false,
    logLevel: 'silent',
    build: {
      outDir,
      emptyOutDir: false,
      lib: {
        entry: fileURLToPath(new URL('./runtime-entry.ts', import.meta.url)),
        formats: ['es'],
        fileName: () => 'engine-runtime.js',
      },
      rollupOptions: {
        output: {
          entryFileNames: 'engine-runtime.js',
        },
      },
    },
  })

  // Copy gsap runtime
  const gsapCode = await gsapRuntime()
  await writeFile(join(outDir, 'assets/gsap.min.js'), gsapCode, 'utf8')

  // Copy all referenced scene & layer assets cleanly into outDir keeping relative paths
  const relPaths = [
    rig.scene.bg_far,
    ...(rig.scene.bg_mid ? [rig.scene.bg_mid] : []),
    ...(rig.scene.fg_shards ? [rig.scene.fg_shards] : []),
    ...rig.layers.map(l => l.file),
  ]
  for (const rel of relPaths) {
    const src = resolveSafeAsset(assetRoot, rel)
    const dst = resolveSafeAsset(outDir, rel)
    await mkdir(dirname(dst), { recursive: true })
    await copyFile(src, dst)
  }

  const rigText = `${JSON.stringify(rig, null, 2)}\n`
  const directorText = `${JSON.stringify(options.director, null, 2)}\n`
  const htmlText = buildHtml(rig, options.director)

  await Promise.all([
    writeFile(join(outDir, 'rig.json'), rigText, 'utf8'),
    writeFile(join(outDir, 'director.json'), directorText, 'utf8'),
    writeFile(join(outDir, 'index.html'), htmlText, 'utf8'),
  ])

  const receipt: BuiltProject = {
    version: 'still-motion-build/v1',
    outDir,
    duration: options.director.beats.duration,
    fps: 60,
    preset: options.director.preset,
    rigSha256: rigHash,
    directorSha256: sha256(directorText),
    compositionSha256: sha256(htmlText),
    layerCount: rig.layers.length,
  }
  await writeFile(join(outDir, 'receipt.json'), `${JSON.stringify(receipt, null, 2)}\n`, 'utf8')
  return receipt
}
