import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  listStillnessReports,
  LocalStillnessError,
  parseStillnessReportJson,
  resolveStillnessArtifactPath,
  runLocalStillness,
  validateStillnessCutSpec,
  validateStillnessReadingSpec,
} from './local-stillness'

describe('local stillness helpers', () => {
  const dirs: string[] = []

  afterEach(async () => {
    while (dirs.length) {
      const dir = dirs.pop()
      if (dir)
        await rm(dir, { force: true, recursive: true })
    }
  })

  it('validates reading windows and cut specs strictly', () => {
    expect(validateStillnessReadingSpec('')).toBe('')
    expect(validateStillnessReadingSpec('1.5:4.0, 10:15.2')).toBe('1.5:4,10:15.2')
    expect(() => validateStillnessReadingSpec('5:3')).toThrow(LocalStillnessError)
    expect(() => validateStillnessReadingSpec('bad;rm -rf /')).toThrow(LocalStillnessError)

    expect(validateStillnessCutSpec('')).toBe('')
    expect(validateStillnessCutSpec('12.5, 45')).toBe('12.5,45')
    expect(() => validateStillnessCutSpec('-2')).toThrow(LocalStillnessError)
    expect(() => validateStillnessCutSpec('abc')).toThrow(LocalStillnessError)
  })

  it('discovers reports and enforces strict artifact allowlist containment', async () => {
    const root = await mkdtemp(join(tmpdir(), 'studio-stillness-'))
    dirs.push(root)

    const reportDir = join(root, '.studio/qa/stillness/demo-2026-12-12')
    await mkdir(reportDir, { recursive: true })
    await writeFile(join(reportDir, 'stillness.json'), JSON.stringify({
      duration: 60.2,
      measured: {
        composition: { holdShare: 0.12, holds: [], longestHoldSec: 2.3 },
        cuts: [{ changedPct: 65, keptPct: 15, registered: true, t: 10.0 }],
        longestSec: 1.2,
        ratio: 0.18,
      },
      reasons: [],
      review: ['第 10s 为登记章节切点'],
      status: '通过',
      video: join(root, '.studio/videos/ep01/renders/demo-9x16.mp4'),
    }))
    await writeFile(join(reportDir, 'stillness.svg'), '<svg xmlns="http://www.w3.org/2000/svg"></svg>')

    const reports = await listStillnessReports(root)
    expect(reports).toHaveLength(1)
    expect(reports[0]).toMatchObject({
      cuts: [{ t: 10, keptPct: 15, registered: true }],
      duration: 60.2,
      longestSec: 1.2,
      ratio: 0.18,
      status: '通过',
      videoLabel: 'ep01 · demo-9x16.mp4',
      videoRelPath: '.studio/videos/ep01/renders/demo-9x16.mp4',
    })
    expect(reports[0]?.svgUrl).toContain('/api/tools/stillness/artifact?path=')

    const resolvedSvg = await resolveStillnessArtifactPath(root, '.studio/qa/stillness/demo-2026-12-12/stillness.svg')
    expect(resolvedSvg.endsWith('stillness.svg')).toBe(true)

    await writeFile(join(reportDir, 'unrelated.svg'), '<svg/>')
    await expect(resolveStillnessArtifactPath(root, '.studio/qa/stillness/demo-2026-12-12/unrelated.svg')).rejects.toMatchObject({ statusCode: 403 })
    await expect(resolveStillnessArtifactPath(root, '../etc/passwd')).rejects.toThrow(LocalStillnessError)
    await expect(resolveStillnessArtifactPath(root, '.studio/qa/stillness/demo-2026-12-12/stillness.json')).rejects.toThrow(LocalStillnessError)
    await expect(resolveStillnessArtifactPath(root, 'package.json')).rejects.toThrow(LocalStillnessError)
  })

  it('keeps failed gate reports, separates concurrent runs and refuses redirected output', async () => {
    const root = await mkdtemp(join(tmpdir(), 'studio-qa-run-'))
    dirs.push(root)
    const videoPath = '.studio/videos/demo/renders/clip.mp4'
    await mkdir(join(root, '.studio/videos/demo/renders'), { recursive: true })
    await writeFile(join(root, videoPath), '')
    await mkdir(join(root, 'scripts/video'), { recursive: true })
    await writeFile(join(root, 'scripts/video/stillness.mjs'), `
      import { writeFileSync } from 'node:fs'
      const [, , , video, , out] = process.argv
      const measured = { ratio: 1, longestSec: 4, stillRuns: [{ start: 0, end: 4, duration: 4 }] }
      writeFileSync(out + '/stillness.json', JSON.stringify({ video, status: '未通过', measured }))
      process.exitCode = 2
    `)
    const results = await Promise.all([runLocalStillness(root, { videoPath }), runLocalStillness(root, { videoPath })])
    expect(results[0].id).not.toBe(results[1].id)
    expect(results[0]).toMatchObject({ videoRelPath: videoPath, status: '未通过', stillRuns: [{ duration: 4 }] })
    expect(await listStillnessReports(root)).toHaveLength(2)
    await rm(join(root, '.studio/qa'), { recursive: true })
    await symlink(join(root, 'scripts'), join(root, '.studio/qa'))
    await expect(runLocalStillness(root, { videoPath })).rejects.toThrow()
  })

  it('returns null for malformed stillness report JSON', () => {
    expect(parseStillnessReportJson({}, {
      createdAtMs: 0,
      hasPng: false,
      hasSvg: false,
      id: 'x',
      relDir: '.studio/qa/stillness/x',
      repoRoot: '/tmp',
    })).toBeNull()
  })
})
