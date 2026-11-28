#!/usr/bin/env node
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { basename, dirname, join, resolve } from 'node:path'
import process from 'node:process'
import { fileURLToPath, pathToFileURL } from 'node:url'

const DEFAULT_REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const REMOTION_VERSION = '4.0.547'
const REACT_VERSION = '19.2.7'
const DEFAULT_FPS = 30
const DEFAULT_DURATION_SECONDS = 9

function assert(condition, message) {
  if (!condition)
    throw new Error(message)
}

function sanitizeIdentifier(value, fallback = 'StudioVideo') {
  const cleaned = String(value || '')
    .trim()
    .replace(/[^a-z0-9-]+/gi, '-')
    .replace(/^-+|-+$/g, '')
  if (!cleaned)
    return fallback
  return /^[a-z]/i.test(cleaned) ? cleaned : `Video-${cleaned}`
}

function sanitizePackageName(value) {
  const cleaned = String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return cleaned || 'studio-remotion-video'
}

/** Extract DESIGN.md JSON frontmatter into structured visual tokens. */
export function parseDesignTokensFromMarkdown(markdown) {
  assert(typeof markdown === 'string' && markdown.trim().length > 0, 'DESIGN.md must be a non-empty string')
  const match = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---/u)
  assert(match, 'DESIGN.md must start with JSON frontmatter delimited by ---')
  const data = JSON.parse(match[1])
  const xVideo = data['x-video'] ?? {}
  const colors = data.colors ?? {}
  const typography = data.typography ?? {}
  assert(colors && typeof colors.canvas === 'string' && typeof colors.primary === 'string', 'DESIGN.md colors are missing')
  assert(typography && typeof typography.fontFamily === 'string', 'DESIGN.md typography.fontFamily is missing')

  return {
    name: typeof data.name === 'string' ? data.name : '小云梦工坊',
    description: typeof data.description === 'string' ? data.description : '',
    revision: typeof xVideo.revision === 'string' ? xVideo.revision : '1.0.0',
    direction: typeof xVideo.direction === 'string' ? xVideo.direction : '',
    canvas: {
      width: Number(xVideo.canvas?.width) || 1920,
      height: Number(xVideo.canvas?.height) || 1080,
    },
    colors,
    typography,
  }
}

function buildMotionKitDeclarations() {
  return `export type EasingFn = (progress: number) => number

export interface TimingKnot {
  time: number
  progress: number
  speed?: number
}

export interface TimingCurve {
  (time: number): number
  knots: Array<Required<Pick<TimingKnot, 'time' | 'progress' | 'speed'>>>
}

export interface DropResult {
  y: number
  squash: number
  contact: boolean
  follower: number
}

export interface GapWindow {
  start: number
  end: number
  duration: number
}

export interface ChainBeat {
  id: string
  at: number
  dur: number
}

export interface ChainResult {
  windows: Array<{ id: string, start: number, end: number }>
  gaps: GapWindow[]
}

export declare function clamp01(x: number): number
export declare function cubicBezier(x1: number, y1: number, x2: number, y2: number): EasingFn
export declare function smootherstep(p: number): number
export declare function createTiming(options: { start: number, end: number, knots?: TimingKnot[] }): TimingCurve
export declare function window01(t: number, start: number, end: number): number

export declare const ease: {
  camera: EasingFn
  push: EasingFn
  reveal: EasingFn
  travel: EasingFn
  process: EasingFn
  leave: EasingFn
  fall: EasingFn
}

export declare const LAG: {
  near: number
  mid: number
  far: number
}

export declare function seg(t: number, start: number, end: number, e?: EasingFn): number
export declare function bump(t: number, start: number, dur: number): number
export declare function dampedStep(dt: number, options?: { zeta?: number, omega?: number }): number
export declare function sway(dt: number, options?: { hz?: number, decay?: number, span?: number }): number
export declare function press(dt: number, options?: { rise?: number, tau?: number, span?: number }): number
export declare function shake(dt: number, options?: { hz?: number, decay?: number, span?: number }): number
export declare function respond<T extends { t: number }>(
  t: number,
  events: T[],
  fn: (dt: number, event: T) => number,
  options?: { lag?: number },
): number
export declare function actionEnvelope(
  t: number,
  start: number,
  options?: { anticipation?: number, release?: number, squash?: number, stretch?: number, settle?: number },
): number
export declare function drop(t: number, t0: number, t1: number, height: number): DropResult
export declare function findGaps(
  windows: Array<{ start: number, end: number }>,
  options?: { minGap?: number, from?: number | null, to?: number | null },
): GapWindow[]
export declare function chain(
  beats: ChainBeat[],
  options?: { overlap?: number, lead?: number, minGap?: number },
): ChainResult
export declare function cameraTiming(start: number, end: number, e?: EasingFn): (t: number) => number
`
}

function buildDesignTokensTs(tokens) {
  return `// Synced from YunYouJun/studio DESIGN.md (revision ${tokens.revision}).
export const DESIGN_TOKENS = ${JSON.stringify(tokens, null, 2)} as const

export type StudioDesignTokens = typeof DESIGN_TOKENS
`
}

function buildRootTsx({ title, compositionId, fps, durationInFrames, description }) {
  return `import type { StudioStarterProps } from './compositions/StudioStarter'
import { Composition } from 'remotion'
import { StudioStarter } from './compositions/StudioStarter'

const defaultProps: StudioStarterProps = {
  eyebrow: '小云梦工坊 / Remotion Starter',
  title: ${JSON.stringify(title)},
  subtitle: ${JSON.stringify(description || '用独立 Remotion 工程沉淀系列化组件与长视频时间轴。')},
}

export function RemotionRoot() {
  return (
    <>
      <Composition
        id="${compositionId}-16x9"
        component={StudioStarter}
        durationInFrames={${durationInFrames}}
        fps={${fps}}
        width={1920}
        height={1080}
        defaultProps={defaultProps}
      />
      <Composition
        id="${compositionId}-9x16"
        component={StudioStarter}
        durationInFrames={${durationInFrames}}
        fps={${fps}}
        width={1080}
        height={1920}
        defaultProps={defaultProps}
      />
    </>
  )
}
`
}

function buildStarterComponentTsx() {
  return `import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion'
import { DESIGN_TOKENS } from '../design-tokens'
import { actionEnvelope, ease, seg } from '../lib/motion-kit.mjs'

export interface StudioStarterProps {
  eyebrow: string
  title: string
  subtitle: string
}

export function StudioStarter({ eyebrow, title, subtitle }: StudioStarterProps) {
  const frame = useCurrentFrame()
  const { fps, width, height } = useVideoConfig()
  const t = frame / fps
  const isVertical = height > width

  const cardEnter = seg(t, 0.2, 0.9, ease.reveal)
  const cardSquash = actionEnvelope(t, 0.25, { anticipation: 0.12, release: 0.18, squash: 0.04, stretch: 0.03, settle: 0.015 })
  const textEnter = seg(t, 0.55, 1.25, ease.reveal)

  const scaleY = 1 - cardSquash
  const scaleX = 1 + cardSquash * 0.5

  return (
    <AbsoluteFill
      style={{
        backgroundColor: DESIGN_TOKENS.colors.canvas,
        color: DESIGN_TOKENS.colors.ink,
        fontFamily: DESIGN_TOKENS.typography.fontFamily,
        padding: isVertical ? '140px 72px 220px' : '96px 128px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: isVertical ? 936 : 1440,
          backgroundColor: DESIGN_TOKENS.colors.surface,
          border: \`2px solid \${DESIGN_TOKENS.colors.line}\`,
          borderRadius: 32,
          padding: isVertical ? '72px 56px' : '84px 96px',
          boxShadow: '0 24px 60px rgba(23, 43, 67, 0.08)',
          opacity: cardEnter,
          transform: \`translateY(\${(1 - cardEnter) * 32}px) scale(\${scaleX}, \${scaleY})\`,
          transformOrigin: 'center bottom',
        }}
      >
        <div
          style={{
            display: 'inline-block',
            padding: '10px 20px',
            borderRadius: 999,
            backgroundColor: '#EAF4FC',
            color: DESIGN_TOKENS.colors.primary,
            fontSize: isVertical ? 28 : 24,
            fontWeight: 600,
            letterSpacing: '0.02em',
            marginBottom: 32,
          }}
        >
          {eyebrow}
        </div>
        <h1
          style={{
            margin: 0,
            fontSize: isVertical ? 76 : 84,
            lineHeight: 1.18,
            fontWeight: 700,
            color: DESIGN_TOKENS.colors.ink,
            opacity: textEnter,
            transform: \`translateY(\${(1 - textEnter) * 18}px)\`,
          }}
        >
          {title}
        </h1>
        <p
          style={{
            margin: '28px 0 0',
            fontSize: isVertical ? 36 : 34,
            lineHeight: 1.5,
            color: DESIGN_TOKENS.colors.muted,
            opacity: textEnter,
          }}
        >
          {subtitle}
        </p>
      </div>
    </AbsoluteFill>
  )
}
`
}

function buildProjectReadme({ title, compositionId, fps, durationSeconds }) {
  return `# ${title}

独立 Remotion 视频工程（与主仓库 Nuxt/pnpm workspace 隔离）。

- Composition IDs: \`${compositionId}-16x9\` (1920x1080), \`${compositionId}-9x16\` (1080x1920)
- 默认帧率 / 时长: ${fps} fps / ${durationSeconds} s
- 已同步: \`DESIGN.md\` 视觉 token (\`src/design-tokens.ts\`) 与 \`scripts/video/motion-kit.mjs\` (\`src/lib/motion-kit.mjs\`)

## 常用命令（在当前独立目录内执行）

\`\`\`bash
pnpm install
pnpm typecheck
pnpm studio
pnpm render:16x9
pnpm render:9x16
\`\`\`

## 渲染后接入 Studio 校验与回执

在 Studio 仓库根目录执行（注意替换实际路径与 Campaign 参数）：

\`\`\`bash
pnpm video:stillness --video <this-dir>/out/master-16x9.mp4 --out <this-dir>/snapshots/stillness
pnpm video:receipt verify --request <this-dir>/request.json --out <this-dir>/verification.json
pnpm video:receipt master --campaign <this-dir>/campaign.json --verification <this-dir>/verification.json --uploads <this-dir>/uploads.json --out <this-dir>/master.json
\`\`\`
`
}

/** Scaffold an isolated Remotion video starter synced with Studio's DESIGN.md and motion-kit.mjs. */
export async function scaffoldRemotionProject(options) {
  assert(options && typeof options === 'object', 'options must be an object')
  assert(typeof options.outDir === 'string' && options.outDir.trim().length > 0, 'outDir is required')

  const repoRoot = resolve(options.repoRoot || DEFAULT_REPO_ROOT)
  const targetDir = resolve(options.outDir)
  const fps = options.fps ?? DEFAULT_FPS
  const durationSeconds = options.durationSeconds ?? DEFAULT_DURATION_SECONDS
  assert(Number.isInteger(fps) && fps > 0 && fps <= 240, 'fps must be an integer in 1..240')
  assert(Number.isFinite(durationSeconds) && durationSeconds > 0 && durationSeconds <= 14400, 'durationSeconds must be positive')

  const force = Boolean(options.force)
  let existingEntries = []
  try {
    existingEntries = await readdir(targetDir)
  }
  catch (error) {
    if (error?.code !== 'ENOENT')
      throw error
  }
  if (existingEntries.length > 0 && !force)
    throw new Error(`Target directory is not empty: ${targetDir} (pass --force to overwrite)`)

  const [designMarkdown, motionKitSource] = await Promise.all([
    readFile(join(repoRoot, 'DESIGN.md'), 'utf8'),
    readFile(join(repoRoot, 'scripts/video/motion-kit.mjs'), 'utf8'),
  ])

  const tokens = parseDesignTokensFromMarkdown(designMarkdown)
  const folderName = basename(targetDir)
  const compositionId = sanitizeIdentifier(options.compositionId || folderName)
  const title = (typeof options.title === 'string' && options.title.trim()) ? options.title.trim() : tokens.name
  const durationInFrames = Math.max(1, Math.round(durationSeconds * fps))

  const packageJson = {
    name: sanitizePackageName(folderName),
    private: true,
    type: 'module',
    scripts: {
      'studio': 'remotion studio',
      'render:16x9': `remotion render ${compositionId}-16x9 out/master-16x9.mp4`,
      'render:9x16': `remotion render ${compositionId}-9x16 out/master-9x16.mp4`,
      'typecheck': 'tsc --noEmit',
    },
    dependencies: {
      'react': REACT_VERSION,
      'react-dom': REACT_VERSION,
      'remotion': REMOTION_VERSION,
    },
    devDependencies: {
      '@remotion/cli': REMOTION_VERSION,
      '@types/react': '^19.1.0',
      'typescript': '^5.8.0',
    },
  }

  const tsconfigJson = {
    compilerOptions: {
      target: 'ES2022',
      module: 'ESNext',
      moduleResolution: 'Bundler',
      jsx: 'react-jsx',
      strict: true,
      noEmit: true,
      allowJs: true,
      skipLibCheck: true,
      esModuleInterop: true,
    },
    include: ['src', 'remotion.config.ts'],
  }

  const remotionConfigTs = `import { Config } from '@remotion/cli/config'

Config.setVideoImageFormat('jpeg')
Config.setOverwriteOutput(true)
`

  const files = {
    'package.json': `${JSON.stringify(packageJson, null, 2)}\n`,
    'tsconfig.json': `${JSON.stringify(tsconfigJson, null, 2)}\n`,
    'remotion.config.ts': remotionConfigTs,
    '.gitignore': 'node_modules/\nout/\n.DS_Store\n',
    'README.md': buildProjectReadme({ title, compositionId, fps, durationSeconds }),
    'src/index.ts': `import { registerRoot } from 'remotion'\nimport { RemotionRoot } from './Root'\n\nregisterRoot(RemotionRoot)\n`,
    'src/design-tokens.ts': buildDesignTokensTs(tokens),
    'src/lib/motion-kit.mjs': motionKitSource,
    'src/lib/motion-kit.d.ts': buildMotionKitDeclarations(),
    'src/Root.tsx': buildRootTsx({ title, compositionId, fps, durationInFrames, description: tokens.description }),
    'src/compositions/StudioStarter.tsx': buildStarterComponentTsx(),
  }

  await mkdir(join(targetDir, 'src/compositions'), { recursive: true })
  await mkdir(join(targetDir, 'src/lib'), { recursive: true })
  await Promise.all(
    Object.entries(files).map(([rel, content]) => writeFile(join(targetDir, rel), content, 'utf8')),
  )

  return {
    outDir: targetDir,
    compositionIds: [`${compositionId}-16x9`, `${compositionId}-9x16`],
    fps,
    durationSeconds,
    durationInFrames,
    designRevision: tokens.revision,
    remotionVersion: REMOTION_VERSION,
    files: Object.keys(files),
  }
}

function parseCliArgs(argv) {
  const args = {}
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i]
    if (token === '--help' || token === '-h') {
      args.help = true
      continue
    }
    if (!token.startsWith('--'))
      throw new Error(`Unexpected argument: ${token}`)
    const key = token.slice(2)
    if (key === 'force') {
      args.force = true
      continue
    }
    const next = argv[i + 1]
    assert(next !== undefined && !next.startsWith('--'), `Missing value for --${key}`)
    args[key] = next
    i++
  }
  return args
}

function usage() {
  return [
    'Usage: pnpm video:remotion:init --out <dir> [--title <text>] [--id <compositionId>] [--fps 30] [--duration 9] [--force]',
  ].join('\n')
}

async function runCli(argv) {
  const args = parseCliArgs(argv)
  if (args.help) {
    console.log(usage())
    return
  }
  assert(args.out, `Missing --out\n${usage()}`)
  const result = await scaffoldRemotionProject({
    outDir: resolve(process.env.INIT_CWD || process.cwd(), args.out),
    title: args.title,
    compositionId: args.id,
    fps: args.fps ? Number(args.fps) : DEFAULT_FPS,
    durationSeconds: args.duration ? Number(args.duration) : DEFAULT_DURATION_SECONDS,
    force: Boolean(args.force),
  })
  console.log(JSON.stringify(result, null, 2))
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href
if (isMain) {
  runCli(process.argv.slice(2)).catch((error) => {
    console.error(error instanceof Error ? error.message : String(error))
    process.exit(1)
  })
}
