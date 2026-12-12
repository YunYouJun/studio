import { describe, expect, it } from 'vitest'
import {
  checkNodeVersion,
  checkPythonVersion,
  formatPreflightReport,
  parseVersionNumber,
  runPreflight,
} from './preflight.mjs'

describe('studio preflight', () => {
  it('parses semantic version strings across common tool outputs', () => {
    expect(parseVersionNumber('v26.13.1')).toBe('26.13.1')
    expect(parseVersionNumber('ffmpeg version 7.1.1 Copyright (c) 2000-2024')).toBe('7.1.1')
    expect(parseVersionNumber('Python 3.12.8')).toBe('3.12.8')
    expect(parseVersionNumber('rclone v1.68.2')).toBe('1.68.2')
    expect(parseVersionNumber('no version here')).toBeUndefined()
  })

  it('validates supported Node.js major versions', () => {
    expect(checkNodeVersion('v24.18.0')).toEqual({ supported: true, version: '24.18.0' })
    expect(checkNodeVersion('v26.13.1')).toEqual({ supported: true, version: '26.13.1' })
    expect(checkNodeVersion('v20.19.0')).toEqual({ supported: false, version: '20.19.0' })
  })

  it('validates minimum Python 3.11+ version for optional voiceover tooling', () => {
    expect(checkPythonVersion('Python 3.11.0')).toEqual({ supported: true, version: '3.11.0' })
    expect(checkPythonVersion('Python 3.12.8')).toEqual({ supported: true, version: '3.12.8' })
    expect(checkPythonVersion('Python 4.0.0')).toEqual({ supported: true, version: '4.0.0' })
    expect(checkPythonVersion('Python 3.10.14')).toEqual({ supported: false, version: '3.10.14' })
    expect(checkPythonVersion('Python 3.9.6')).toEqual({ supported: false, version: '3.9.6' })
  })

  it('warns when optional python3 is installed below 3.11', async () => {
    const report = await runPreflight({
      nodeVersion: 'v26.13.0',
      probeCommand: (command) => {
        if (command === 'pnpm')
          return { available: true, output: '12.21.0' }
        if (command === 'python3')
          return { available: true, output: 'Python 3.10.14' }
        return { available: false, output: 'ENOENT' }
      },
      pathExists: async () => true,
    })

    expect(report.ok).toBe(true)
    const pythonCheck = report.checks.find(item => item.id === 'python3')
    expect(pythonCheck).toMatchObject({
      status: 'warn',
      version: '3.10.14',
      hint: expect.stringContaining('Python 3.11+'),
    })
  })

  it('passes when required tools exist even if optional tools are absent', async () => {
    const report = await runPreflight({
      nodeVersion: 'v26.13.0',
      probeCommand: (command) => {
        if (command === 'pnpm')
          return { available: true, output: '12.21.0' }
        if (command === 'ffmpeg' || command === 'ffprobe')
          return { available: true, output: `${command} version 7.1.0` }
        return { available: false, output: 'ENOENT' }
      },
      pathExists: async () => false,
    })

    expect(report.ok).toBe(true)
    expect(report.summary.failed).toBe(0)
    expect(report.summary.warned).toBe(3)
    expect(report.summary.info).toBe(1)

    const formatted = formatPreflightReport(report)
    expect(formatted).toContain('Result: READY')
    expect(formatted).toContain('[ ok ] Node.js v26.13.0')
    expect(formatted).toContain('[warn] Codex CLI')
  })

  it('fails when Node version is unsupported or pnpm is missing', async () => {
    const report = await runPreflight({
      nodeVersion: 'v20.11.0',
      probeCommand: () => ({ available: false, output: 'ENOENT' }),
      pathExists: async () => true,
    })

    expect(report.ok).toBe(false)
    expect(report.summary.failed).toBe(2)
    expect(formatPreflightReport(report)).toContain('Result: MISSING REQUIRED TOOLS')
  })
})
