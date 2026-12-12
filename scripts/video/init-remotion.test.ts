import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { parseDesignTokensFromMarkdown, scaffoldRemotionProject } from './init-remotion.mjs'

const REPO_ROOT = resolve(import.meta.dirname, '../..')
const tempDirs = []

async function createTempDir() {
  const dir = await mkdtemp(join(tmpdir(), 'studio-remotion-init-'))
  tempDirs.push(dir)
  return dir
}

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map(dir => rm(dir, { recursive: true, force: true })))
})

describe('init-remotion', () => {
  it('parses Studio DESIGN.md frontmatter tokens', async () => {
    const markdown = await readFile(join(REPO_ROOT, 'DESIGN.md'), 'utf8')
    const tokens = parseDesignTokensFromMarkdown(markdown)

    expect(tokens.name).toBe('小云梦工坊')
    expect(tokens.revision).toBe('1.2.1')
    expect(tokens.canvas).toEqual({ width: 1920, height: 1080 })
    expect(tokens.colors.primary).toBe('#2578B8')
    expect(tokens.colors.canvas).toBe('#F7FBFF')
    expect(tokens.typography.fontFamily).toContain('PingFang SC')
  })

  it('scaffolds an isolated Remotion starter with synced motion-kit and design tokens', async () => {
    const dir = await createTempDir()
    const outDir = join(dir, '2026-11-demo')

    const result = await scaffoldRemotionProject({
      outDir,
      title: '演示视频',
      compositionId: 'demo-launch',
      fps: 60,
      durationSeconds: 12,
      repoRoot: REPO_ROOT,
    })

    expect(result.compositionIds).toEqual(['demo-launch-16x9', 'demo-launch-9x16'])
    expect(result.fps).toBe(60)
    expect(result.durationInFrames).toBe(720)
    expect(result.designRevision).toBe('1.2.1')

    const pkg = JSON.parse(await readFile(join(outDir, 'package.json'), 'utf8'))
    expect(pkg.dependencies.remotion).toBe('4.0.547')
    expect(pkg.devDependencies['@remotion/cli']).toBe('4.0.547')
    expect(pkg.scripts['render:16x9']).toContain('demo-launch-16x9')
    expect(pkg.scripts['render:9x16:2k']).toContain('--scale=1.3333333333333333')

    const tsconfig = JSON.parse(await readFile(join(outDir, 'tsconfig.json'), 'utf8'))
    expect(tsconfig.compilerOptions.jsx).toBe('react-jsx')
    expect(tsconfig.compilerOptions.strict).toBe(true)

    const [repoMotionKit, copiedMotionKit, motionKitDts, tokensTs, rootTsx, remotionConfig, safeAreaTs, safeAreaOverlayTsx, starterTsx] = await Promise.all([
      readFile(join(REPO_ROOT, 'scripts/video/motion-kit.mjs'), 'utf8'),
      readFile(join(outDir, 'src/lib/motion-kit.mjs'), 'utf8'),
      readFile(join(outDir, 'src/lib/motion-kit.d.ts'), 'utf8'),
      readFile(join(outDir, 'src/design-tokens.ts'), 'utf8'),
      readFile(join(outDir, 'src/Root.tsx'), 'utf8'),
      readFile(join(outDir, 'remotion.config.ts'), 'utf8'),
      readFile(join(outDir, 'src/lib/safe-area.ts'), 'utf8'),
      readFile(join(outDir, 'src/components/SafeAreaOverlay.tsx'), 'utf8'),
      readFile(join(outDir, 'src/compositions/StudioStarter.tsx'), 'utf8'),
    ])

    expect(copiedMotionKit).toBe(repoMotionKit)
    expect(tokensTs).toContain('#2578B8')
    expect(rootTsx).toContain('demo-launch-16x9')
    expect(rootTsx).toContain('demo-launch-9x16')
    expect(rootTsx).toContain('durationInFrames={720}')
    expect(remotionConfig).toContain('setVideoImageFormat(\'png\')')
    expect(remotionConfig).toContain('setCrf(15)')
    expect(remotionConfig).toContain('setGopSize(60)')
    expect(remotionConfig).toContain('setColorSpace(\'bt709\')')
    expect(remotionConfig).toContain('setPixelFormat(\'yuv420p\')')
    expect(safeAreaTs).toContain('PORTRAIT_SAFE_AREA')
    expect(safeAreaTs).toContain('upperSide')
    expect(safeAreaTs).toContain('leftRailStartY')
    expect(safeAreaTs).toContain('captionCeilingY')
    expect(safeAreaTs).toContain('getPortraitZoneBox')
    expect(safeAreaTs).toContain('getPortraitStagePadding')
    expect(safeAreaOverlayTsx).toContain('SafeAreaOverlay')
    expect(safeAreaOverlayTsx).toContain('Caption Ceiling y=1330')
    expect(starterTsx).toContain('PORTRAIT_SAFE_AREA')
    expect(starterTsx).toContain('zone: \'upper\'')
    expect(starterTsx).toContain('SafeAreaOverlay')

    const safeAreaMod = await import(new URL(`file://${join(outDir, 'src/lib/safe-area.ts')}`).href)
    expect(safeAreaMod.getPortraitZoneBox('upper')).toEqual({ top: 240, right: 96, bottom: 1100, left: 96 })
    expect(safeAreaMod.getPortraitZoneBox('lower-safe')).toEqual({ top: 1185, right: 220, bottom: 590, left: 220 })

    const exportedNames = [...repoMotionKit.matchAll(/^export (?:const|function) (\w+)/gmu)].map(m => m[1])
    expect(exportedNames.length).toBeGreaterThan(10)
    for (const name of exportedNames)
      expect(motionKitDts).toContain(name)
  })

  it('refuses to overwrite non-empty directory unless force is true', async () => {
    const dir = await createTempDir()
    await writeFile(join(dir, 'existing.txt'), 'keep', 'utf8')

    await expect(
      scaffoldRemotionProject({ outDir: dir, repoRoot: REPO_ROOT }),
    ).rejects.toThrow(/not empty/iu)

    const forced = await scaffoldRemotionProject({ outDir: dir, force: true, repoRoot: REPO_ROOT })
    expect(forced.files).toContain('package.json')
  })
})
