import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { STUDIO_THEME_COLORS } from '../apps/web/shared/theme'

const repoRoot = resolve(fileURLToPath(new URL('..', import.meta.url)))

function readRepoFile(relativePath: string): string {
  return readFileSync(join(repoRoot, relativePath), 'utf8')
}

function listTrackedFiles(): string[] {
  return execFileSync('git', ['ls-files'], { cwd: repoRoot, encoding: 'utf8' })
    .split(/\r?\n/u)
    .filter(file => file.length > 0 && existsSync(join(repoRoot, file)))
}

function getWorkspacePackagePaths(): string[] {
  const paths = ['package.json']
  for (const parent of ['apps', 'packages']) {
    const parentDir = join(repoRoot, parent)
    if (!existsSync(parentDir))
      continue
    for (const entry of readdirSync(parentDir, { withFileTypes: true })) {
      if (!entry.isDirectory())
        continue
      const pkgPath = join(parent, entry.name, 'package.json')
      if (existsSync(join(repoRoot, pkgPath)))
        paths.push(pkgPath)
    }
  }
  if (existsSync(join(repoRoot, 'docs/package.json')))
    paths.push('docs/package.json')
  return paths.sort()
}

function getPublishedDocsMarkdownFiles(): string[] {
  const vitepressConfig = readRepoFile('docs/.vitepress/config.ts')
  const excludeMatch = vitepressConfig.match(/srcExclude:\s*\[([\s\S]*?)\]/u)
  const excludedGlobs = excludeMatch
    ? [...excludeMatch[1]!.matchAll(/['"]([^'"]+)['"]/gu)].map(match => match[1]!)
    : []

  const isExcluded = (relFromDocs: string): boolean => {
    return excludedGlobs.some((pattern) => {
      if (pattern.endsWith('/**'))
        return relFromDocs.startsWith(pattern.slice(0, -2))
      return relFromDocs === pattern
    })
  }

  const docsRoot = join(repoRoot, 'docs')
  const results: string[] = []
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === '.vitepress' || entry.name === 'node_modules')
        continue
      const fullPath = join(dir, entry.name)
      if (entry.isDirectory()) {
        walk(fullPath)
      }
      else if (entry.name.endsWith('.md')) {
        const relFromDocs = relative(docsRoot, fullPath).replaceAll('\\', '/')
        if (!isExcluded(relFromDocs))
          results.push(join('docs', relFromDocs).replaceAll('\\', '/'))
      }
    }
  }
  walk(docsRoot)
  return results.sort()
}

describe('repository policy guardrails', () => {
  const workspacePackages = getWorkspacePackagePaths()
  const trackedFiles = listTrackedFiles()

  it('enforces ESM-only, catalog:/workspace:* dependencies, and zero React/Remotion in workspace packages', () => {
    const forbiddenPackages = new Set(['react', 'react-dom', 'remotion'])
    for (const pkgPath of workspacePackages) {
      const pkg = JSON.parse(readRepoFile(pkgPath)) as {
        dependencies?: Record<string, string>
        devDependencies?: Record<string, string>
        type?: string
      }
      expect(pkg.type, `${pkgPath} must set "type": "module"`).toBe('module')

      for (const section of ['dependencies', 'devDependencies'] as const) {
        for (const [depName, spec] of Object.entries(pkg[section] ?? {})) {
          expect(
            forbiddenPackages.has(depName) || depName.startsWith('@remotion/'),
            `${pkgPath} must not declare ${depName} in root workspace`,
          ).toBe(false)

          const validSpec = depName.startsWith('@yunyoujun/')
            ? spec === 'workspace:*'
            : spec.startsWith('catalog:')
          expect(validSpec, `${pkgPath} ${section}.${depName} must use catalog: or workspace:* (got ${spec})`).toBe(true)
        }
      }
    }
  })

  it('enforces strict TypeScript across root and package tsconfigs', () => {
    const rootTsconfig = JSON.parse(readRepoFile('tsconfig.json')) as { compilerOptions?: { strict?: boolean } }
    expect(rootTsconfig.compilerOptions?.strict).toBe(true)

    for (const pkgPath of workspacePackages) {
      if (!pkgPath.startsWith('packages/'))
        continue
      const tsconfigPath = pkgPath.replace(/package\.json$/u, 'tsconfig.json')
      if (!existsSync(join(repoRoot, tsconfigPath)))
        continue
      const tsconfig = JSON.parse(readRepoFile(tsconfigPath)) as { compilerOptions?: { strict?: boolean }, extends?: string }
      const keepsStrict = tsconfig.compilerOptions?.strict === true
        || (tsconfig.extends === '../../tsconfig.json' && tsconfig.compilerOptions?.strict !== false)
      expect(keepsStrict, `${tsconfigPath} must enable strict TypeScript`).toBe(true)
    }
  })

  it('keeps Nuxt component, app, and Nitro auto-imports disabled', () => {
    const nuxtConfig = readRepoFile('apps/web/nuxt.config.ts')
    expect(nuxtConfig).toMatch(/components:\s*\{\s*dirs:\s*\[\]/u)
    expect(nuxtConfig).toMatch(/imports:\s*\{\s*autoImport:\s*false/u)
    expect(nuxtConfig).toMatch(/nitro:\s*\{[\s\S]*?imports:\s*\{\s*autoImport:\s*false/u)
  })

  it('keeps JS/TS test files colocated with their modules instead of __tests__/ or tests/ folders', () => {
    const jsTestFiles = trackedFiles.filter(file => /\.(?:test|spec)\.(?:ts|mts|js|mjs)$/u.test(file))
    expect(jsTestFiles.length).toBeGreaterThan(0)
    const nonColocated = jsTestFiles.filter(file => file.includes('/__tests__/') || file.includes('/tests/'))
    expect(nonColocated).toEqual([])
  })

  it('never tracks binary video, audio, or PSD/AEP project files in Git', () => {
    const forbiddenExtensions = /\.(?:mp4|mov|mkv|webm|avi|wav|mp3|m4a|aac|flac|ogg|psd|aep|prproj)$/iu
    const trackedBinaries = trackedFiles.filter(file => forbiddenExtensions.test(file))
    expect(trackedBinaries).toEqual([])
  })

  it('keeps public VitePress documentation free of Feishu links, personal paths, bucket IDs, and credentials', () => {
    const publishedDocs = getPublishedDocsMarkdownFiles()
    expect(publishedDocs.length).toBeGreaterThan(0)

    const violations: string[] = []
    const checks: Array<[string, RegExp]> = [
      ['feishu_url', /https?:\/\/[^\s)]*(?:feishu\.cn|larkoffice\.com)/iu],
      ['personal_path', /(?:\/Users\/|\/home\/|[A-Za-z]:\\)/u],
      ['cos_bucket_id', /-\d{10}\b/u],
      ['credential_token', /\b(?:ghp_[A-Za-z0-9]{12,}|sk-[A-Za-z0-9]{16,})\b/u],
    ]

    for (const docPath of publishedDocs) {
      const content = readRepoFile(docPath)
      for (const [label, pattern] of checks) {
        const match = content.match(pattern)
        if (match)
          violations.push(`${docPath}: ${label} (${match[0]})`)
      }
    }

    expect(violations).toEqual([])
  })

  it('keeps STUDIO_THEME_COLORS synchronized with --paper in tokens.css', () => {
    const tokensCss = readRepoFile('apps/web/app/assets/tokens.css')
    const paperMatch = tokensCss.match(/--paper:\s*(?:var\(--ylf-c-bg,\s*)?light-dark\(\s*(#[0-9a-fA-F]{6})\s*,\s*(#[0-9a-fA-F]{6})\s*\)/u)
    expect(paperMatch).not.toBeNull()
    expect(STUDIO_THEME_COLORS.light.toLowerCase()).toBe(paperMatch![1]!.toLowerCase())
    expect(STUDIO_THEME_COLORS.dark.toLowerCase()).toBe(paperMatch![2]!.toLowerCase())
  })

  it('keeps xiaoyun-motion compiler/runtime isolated from interactive preview modules', () => {
    const srcFiles = trackedFiles.filter(file => file.startsWith('packages/xiaoyun-motion/src/') && file.endsWith('.ts'))
    expect(srcFiles.length).toBeGreaterThan(0)
    const leakingFiles = srcFiles.filter(file => /from\s+['"][^'"]*preview\//u.test(readRepoFile(file)))
    expect(leakingFiles).toEqual([])
  })

  it('keeps tokens.css semantic color and spacing primitives defined', () => {
    const tokensCss = readRepoFile('apps/web/app/assets/tokens.css')
    for (const token of ['--paper', '--surface', '--ink', '--line', '--interactive', '--space-1', '--space-2', '--space-3', '--space-4', '--radius-panel', '--text-base'])
      expect(tokensCss, `tokens.css must define ${token}`).toContain(`${token}:`)
  })

  it('keeps Studio status aliases one-way so CSS variables resolve in both themes', () => {
    const tokens = readRepoFile('apps/web/app/assets/tokens.css')
    const assets = join(repoRoot, 'apps/web/app/assets')
    for (const status of ['success', 'warning', 'danger', 'info', 'draft']) {
      expect(tokens).toContain(`--${status}: var(--ylf-status-${status}-text)`)
    }
    for (const file of readdirSync(assets).filter(name => name.endsWith('.css'))) {
      expect(readFileSync(join(assets, file), 'utf8'), file).not.toMatch(/--ylf-status-[\w-]+-text\s*:\s*var\(--(?:success|warning|danger|info|draft)\)/u)
    }
  })

  it('keeps active agent instructions free of retired CloudBase, EdgeOne, and studio-content instructions', () => {
    const retiredPattern = /\b(?:cloudbase|edgeone|studio-content)\b/iu
    const agentFiles = [
      'AGENTS.md',
      'CLAUDE.md',
      ...trackedFiles.filter(file => file.startsWith('.agents/skills/') && file.endsWith('.md')),
    ].filter(file => existsSync(join(repoRoot, file)))

    const staleFiles = agentFiles.filter(file => retiredPattern.test(readRepoFile(file)))
    expect(staleFiles).toEqual([])
  })
})
