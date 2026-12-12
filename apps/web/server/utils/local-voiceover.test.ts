import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  discoverVoiceoverProjects,
  loadVoiceoverProjectDetail,
  LocalVoiceoverError,
  resolveVoiceoverClipAudioPath,
  resolveVoiceoverExport,
  resolveVoiceoverSpecPath,
  runVoiceoverCli,
  validateVoiceoverSlug,
} from './local-voiceover'

describe('local voiceover helpers', () => {
  const dirs: string[] = []

  afterEach(async () => {
    while (dirs.length) {
      const dir = dirs.pop()
      if (dir)
        await rm(dir, { force: true, recursive: true })
    }
  })

  it('validates project slugs strictly', () => {
    expect(validateVoiceoverSlug('ep01-demo_test')).toBe('ep01-demo_test')
    expect(() => validateVoiceoverSlug('../escape')).toThrow(LocalVoiceoverError)
    expect(() => validateVoiceoverSlug('a')).toThrow(LocalVoiceoverError)
    expect(() => validateVoiceoverSlug('has spaces')).toThrow(LocalVoiceoverError)
  })

  it('discovers specs, loads manifest clips and enforces audio containment', async () => {
    const root = await mkdtemp(join(tmpdir(), 'studio-vo-'))
    dirs.push(root)

    const projDir = join(root, '.studio/voiceover/demo-ep')
    await mkdir(join(projDir, 'build/audio'), { recursive: true })
    await writeFile(join(projDir, 'script.json'), JSON.stringify({
      clips: [
        {
          captionPairs: [['你好世界', '你好，世界']],
          id: 'vo-01',
          instruct: '轻松自然',
          preset: 'conversational',
          scene: 'opening',
          seeds: [45, 47],
          segments: ['你好世界'],
          ttsText: '你好世界',
        },
      ],
      output: {
        manifest: 'build/voice-manifest.json',
        outDir: 'build/audio',
      },
      version: 1,
      voiceAnchor: '轻盈自然普通话',
    }))
    await writeFile(join(projDir, 'build/audio/vo-01.wav'), 'RIFF....WAVE')
    await writeFile(join(projDir, 'build/voice-manifest.json'), JSON.stringify({
      avgCharsPerSec: 4.9,
      backend: 'mock',
      clips: [
        {
          captionCues: [{ endOffset: 1.1, startOffset: 0, text: '你好，世界' }],
          charPerSec: 4.9,
          duration: 1.25,
          id: 'vo-01',
          lipFrames: [0, 0.5, 0.2],
          path: 'audio/vo-01.wav',
          sha256: 'b'.repeat(64),
        },
      ],
      generatedAt: '2026-12-12T00:00:00+0800',
      totalVoiceDuration: 1.25,
      version: 1,
    }))

    const list = await discoverVoiceoverProjects(root)
    expect(list.projects).toHaveLength(1)
    expect(list.projects[0]).toMatchObject({
      clipCount: 1,
      hasManifest: true,
      label: 'demo-ep · script.json',
      specPath: '.studio/voiceover/demo-ep/script.json',
    })

    const detail = await loadVoiceoverProjectDetail(root, '.studio/voiceover/demo-ep/script.json')
    expect(detail.hasManifest).toBe(true)
    expect(detail.backend).toBe('mock')
    expect(detail.clips).toHaveLength(1)
    expect(detail.clips[0]?.manifest).toMatchObject({
      hasSegmentTails: false,
      cueCount: 1,
      duration: 1.25,
      id: 'vo-01',
      lipFrameCount: 3,
    })
    expect(detail.clips[0]?.manifest?.audioUrl).toContain('/api/tools/voiceover/audio?')

    expect((await loadVoiceoverProjectDetail(root, detail.specPath, 'breeze-mlx')).hasManifest).toBe(false)
    expect(await resolveVoiceoverExport(root, detail.specPath, 'mock', 'manifest')).toMatch(/voice-manifest\.json$/)
    await expect(resolveVoiceoverExport(root, detail.specPath, 'mock', '../script.json')).rejects.toThrow(LocalVoiceoverError)
    const audioPath = await resolveVoiceoverClipAudioPath(root, '.studio/voiceover/demo-ep/script.json', 'vo-01')
    expect(audioPath.endsWith('vo-01.wav')).toBe(true)

    await expect(resolveVoiceoverSpecPath(root, '../package.json')).rejects.toThrow(LocalVoiceoverError)
    await expect(resolveVoiceoverSpecPath(root, 'package.json')).rejects.toThrow(LocalVoiceoverError)
    await expect(resolveVoiceoverClipAudioPath(root, '.studio/voiceover/demo-ep/script.json', '../evil')).rejects.toThrow(LocalVoiceoverError)
  })
  it('matches managed seed candidates to a single clip and rejects links to outside files', async () => {
    const root = await mkdtemp(join(tmpdir(), 'studio-vo-managed-'))
    dirs.push(root)
    const specPath = '.studio/videos/episode/script.json'
    const dir = join(root, '.studio/videos/episode')
    const key = createHash('sha256').update('script.json').digest('hex').slice(0, 16)
    const out = join(dir, 'build', `studio-${key}`, 'mock')
    await mkdir(join(out, 'raw'), { recursive: true })
    await mkdir(join(out, 'audio'))
    const source = { version: 1, clips: [{ id: 'line', ttsText: '你好' }] }
    await writeFile(join(root, specPath), JSON.stringify(source))
    await writeFile(join(out, 'audio/line.wav'), 'audio')
    await writeFile(join(out, 'raw/line.seg0.s42.wav'), 'take')
    await writeFile(join(out, 'raw/line.seg0.s42.cushion.wav'), 'cushion')
    await writeFile(join(out, 'raw/other.seg0.s42.wav'), 'other')
    const manifest = {
      version: 1,
      backend: 'mock',
      clips: [{ ...source.clips[0], duration: 1, path: 'audio/line.wav', sha256: 'a'.repeat(64), segmentTails: [{ index: 0, seed: 42, rawTailRms: 0.002, cushionApplied: true }] }],
    }
    await writeFile(join(out, 'voice-manifest.json'), JSON.stringify(manifest))
    await writeFile(join(dir, 'voice-manifest.json'), JSON.stringify(manifest))
    expect((await discoverVoiceoverProjects(root)).projects).toHaveLength(1)
    const detail = await loadVoiceoverProjectDetail(root, specPath, 'mock')
    expect(detail.clips[0]?.manifest?.hasSegmentTails).toBe(true)
    await writeFile(join(root, specPath), JSON.stringify({
      version: 1,
      clips: [{ ...source.clips[0], segments: ['你', '好'] }],
    }))
    const incomplete = await loadVoiceoverProjectDetail(root, specPath, 'mock')
    expect(incomplete.clips[0]?.manifest?.hasSegmentTails).toBe(false)
    const takes = detail.clips[0]!.manifest!.candidates
    expect(takes).toHaveLength(2)
    expect(takes.find(take => take.chosen)).toMatchObject({ seed: 42, segment: 0, cushion: true })
    expect(await resolveVoiceoverClipAudioPath(root, specPath, 'line', 'mock', 'line.seg0.s42.wav')).toMatch(/s42\.wav$/)
    await expect(resolveVoiceoverClipAudioPath(root, specPath, 'line', 'mock', 'other.seg0.s42.wav')).rejects.toMatchObject({ statusCode: 403 })
    await rm(join(out, 'audio/line.wav'))
    await writeFile(join(root, 'private.wav'), 'private')
    await symlink(join(root, 'private.wav'), join(out, 'audio/line.wav'))
    await expect(resolveVoiceoverClipAudioPath(root, specPath, 'line', 'mock')).rejects.toMatchObject({ statusCode: 403 })
  })

  it('rejects unsafe clip IDs, output paths, and partial builds with no baseline', async () => {
    const root = await mkdtemp(join(tmpdir(), 'studio-vo-invalid-'))
    dirs.push(root)
    const specPath = '.studio/voiceover/project/script.json'
    await mkdir(join(root, '.studio/voiceover/project'), { recursive: true })
    const spec = { version: 1, clips: [{ id: 'line', ttsText: '你好' }] }
    for (const raw of [{ ...spec, output: { manifest: '../../../other.json' } }, { ...spec, clips: [{ id: '../bad', ttsText: 'bad' }] }]) {
      await writeFile(join(root, specPath), JSON.stringify(raw))
      await expect(loadVoiceoverProjectDetail(root, specPath)).rejects.toThrow(LocalVoiceoverError)
    }
    await writeFile(join(root, specPath), JSON.stringify(spec))
    await expect(runVoiceoverCli(root, { specPath, command: 'build', backend: 'mock', onlyIds: ['line'] })).rejects.toMatchObject({ statusCode: 409 })
    await expect(runVoiceoverCli(root, { specPath, command: 'build', backend: 'mock', onlyIds: [] })).rejects.toMatchObject({ statusCode: 400 })
  })
})
