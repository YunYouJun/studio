#!/usr/bin/env node
import { spawnSync } from 'node:child_process'
import { access } from 'node:fs/promises'
import { resolve } from 'node:path'
import process from 'node:process'
import { pathToFileURL } from 'node:url'

const SUPPORTED_NODE_MAJORS = new Set([24, 26])
const MIN_PYTHON_VERSION = [3, 11]

export function parseVersionNumber(text) {
  if (!text || typeof text !== 'string')
    return undefined
  const match = text.match(/v?(\d+\.\d+(?:\.\d+)?)/u)
  return match?.[1]
}

export function checkNodeVersion(versionString) {
  const version = parseVersionNumber(versionString)
  if (!version)
    return { supported: false, version: String(versionString ?? '') }
  const major = Number(version.split('.')[0])
  return { supported: SUPPORTED_NODE_MAJORS.has(major), version }
}

export function checkPythonVersion(versionString) {
  const version = parseVersionNumber(versionString)
  if (!version)
    return { supported: false, version: String(versionString ?? '') }
  const [major, minor = 0] = version.split('.').map(Number)
  const supported = major > MIN_PYTHON_VERSION[0]
    || (major === MIN_PYTHON_VERSION[0] && minor >= MIN_PYTHON_VERSION[1])
  return { supported, version }
}

function defaultProbeCommand(command, args) {
  const result = spawnSync(command, args, { encoding: 'utf8', timeout: 5000 })
  if (result.error)
    return { available: false, output: result.error.message }
  const output = `${result.stdout ?? ''}\n${result.stderr ?? ''}`.trim()
  return { available: result.status === 0, output }
}

async function defaultPathExists(targetPath) {
  try {
    await access(targetPath)
    return true
  }
  catch {
    return false
  }
}

const TOOL_CHECKS = [
  {
    id: 'pnpm',
    label: 'pnpm',
    level: 'required',
    command: 'pnpm',
    args: ['--version'],
    purpose: 'Workspace package management and scripts',
    hint: 'Enable Corepack (`corepack enable`) or install pnpm 12+',
  },
  {
    id: 'ffmpeg',
    label: 'FFmpeg',
    level: 'recommended',
    command: 'ffmpeg',
    args: ['-version'],
    purpose: 'Recording processing, stillness diagnostics, and --qc checks',
    hint: 'Install via `brew install ffmpeg` (macOS) or your system package manager',
  },
  {
    id: 'ffprobe',
    label: 'ffprobe',
    level: 'recommended',
    command: 'ffprobe',
    args: ['-version'],
    purpose: 'Video export receipt media probing',
    hint: 'Bundled with FFmpeg (`brew install ffmpeg`)',
  },
  {
    id: 'python3',
    label: 'Python 3',
    level: 'optional',
    command: 'python3',
    args: ['--version'],
    purpose: 'Local offline MLX voiceover pipeline (`tools/voiceover`)',
    hint: 'Install Python 3.11+ when using `pnpm voiceover:mlx` (matches `tools/voiceover/pyproject.toml`)',
    checkVersion: checkPythonVersion,
  },
  {
    id: 'codex',
    label: 'Codex CLI',
    level: 'optional',
    command: 'codex',
    args: ['--version'],
    purpose: 'In-workbench Codex collaboration panel',
    hint: 'Install Codex CLI and run `codex login` to enable the Studio Codex panel',
  },
  {
    id: 'rclone',
    label: 'rclone',
    level: 'optional',
    command: 'rclone',
    args: ['version'],
    purpose: 'Cross-device `.studio/` sync (`pnpm studio:sync`)',
    hint: 'Install via `brew install rclone` when syncing `.studio/` to Google Drive',
  },
]

export async function runPreflight(options = {}) {
  const probeCommand = options.probeCommand ?? defaultProbeCommand
  const pathExists = options.pathExists ?? defaultPathExists
  const nodeVersion = options.nodeVersion ?? process.version
  const cwd = options.cwd ?? process.cwd()

  const checks = []

  const nodeResult = checkNodeVersion(nodeVersion)
  checks.push({
    id: 'node',
    label: 'Node.js',
    level: 'required',
    status: nodeResult.supported ? 'pass' : 'fail',
    version: nodeResult.version || undefined,
    purpose: 'Studio web workbench and engineering scripts',
    ...(nodeResult.supported ? {} : { hint: 'Use Node.js 24.x (24.18+) or 26.x (26.13+) per package.json engines' }),
  })

  for (const tool of TOOL_CHECKS) {
    const probed = probeCommand(tool.command, tool.args)
    const version = probed.available ? parseVersionNumber(probed.output) : undefined
    const versionSupported = !probed.available || !tool.checkVersion
      ? true
      : tool.checkVersion(probed.output).supported
    let status = 'pass'
    if (!probed.available || !versionSupported)
      status = tool.level === 'required' ? 'fail' : 'warn'
    checks.push({
      id: tool.id,
      label: tool.label,
      level: tool.level,
      status,
      ...(version ? { version } : {}),
      purpose: tool.purpose,
      ...(status === 'pass' ? {} : { hint: tool.hint }),
    })
  }

  const controlDir = resolve(cwd, '.studio/control')
  const hasControlDir = await pathExists(controlDir)
  checks.push({
    id: 'studio-control',
    label: '.studio/control',
    level: 'info',
    status: hasControlDir ? 'pass' : 'info',
    purpose: hasControlDir
      ? 'Local control state directory is ready'
      : 'Will be initialized automatically on first `pnpm studio` run',
  })

  const summary = {
    passed: checks.filter(item => item.status === 'pass').length,
    warned: checks.filter(item => item.status === 'warn').length,
    failed: checks.filter(item => item.status === 'fail').length,
    info: checks.filter(item => item.status === 'info').length,
  }

  return {
    ok: summary.failed === 0,
    checkedAt: new Date().toISOString(),
    summary,
    checks,
  }
}

export function formatPreflightReport(report) {
  const badges = {
    pass: '[ ok ]',
    warn: '[warn]',
    fail: '[miss]',
    info: '[info]',
  }
  const lines = [
    'YunYouJun Studio — Preflight Check',
    '',
  ]
  for (const check of report.checks) {
    const versionText = check.version ? ` v${check.version}` : ''
    lines.push(`${badges[check.status]} ${check.label}${versionText} (${check.level}) — ${check.purpose}`)
    if (check.hint)
      lines.push(`       -> ${check.hint}`)
  }
  lines.push('')
  lines.push(
    `Result: ${report.ok ? 'READY' : 'MISSING REQUIRED TOOLS'} `
    + `(pass=${report.summary.passed}, warn=${report.summary.warned}, fail=${report.summary.failed})`,
  )
  return `${lines.join('\n')}\n`
}

async function cli() {
  const args = process.argv.slice(2)
  if (args.includes('--help')) {
    process.stdout.write('Usage: pnpm studio:preflight [-- --json]\n')
    return
  }
  const report = await runPreflight()
  if (args.includes('--json'))
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`)
  else
    process.stdout.write(formatPreflightReport(report))

  if (!report.ok)
    process.exitCode = 1
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  cli().catch((error) => {
    process.stderr.write(`${error.message}\n`)
    process.exitCode = 1
  })
}
