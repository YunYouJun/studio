import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { inspectVideoProject, loadRequest, parseDurationMs, verifyVideoProject } from './studio-video.mjs'

async function createProjectFixture(options: {
  allowSilent?: boolean
  durationSeconds?: number
  timelineSeconds?: number
  muted?: boolean
  sourceRevision?: number
} = {}) {
  const root = await mkdtemp(join(tmpdir(), 'studio-campaign-video-'))
  const projectPath = join(root, 'video')
  const durationSeconds = options.durationSeconds ?? 2
  const timelineSeconds = options.timelineSeconds ?? durationSeconds
  const sourceRevision = options.sourceRevision ?? 2
  await mkdir(join(projectPath, 'audio', 'production'), { recursive: true })
  await mkdir(join(projectPath, 'renders'), { recursive: true })
  await writeFile(join(projectPath, 'hyperframes.json'), '{}')
  await writeFile(join(projectPath, 'package.json'), JSON.stringify({ scripts: { check: 'hyperframes check' } }))
  await writeFile(join(projectPath, 'STORYBOARD.md'), `---\nformat: 1920x1080\nduration: ${durationSeconds}s\nmusic: none\ncaptions: none\n---\n`)
  await writeFile(join(projectPath, 'audio', 'production', 'narration.wav'), 'audio')
  await writeFile(join(projectPath, 'audio', 'production', 'audio_meta.json'), JSON.stringify({
    campaignId: 'campaign-1',
    sourceRevision,
    durationMs: timelineSeconds * 1000,
  }))
  await writeFile(join(projectPath, 'index.html'), `<div id="root" data-start="0" data-duration="${timelineSeconds}"></div><audio id="narration" data-start="0" data-duration="${timelineSeconds}" data-volume="${options.muted ? 0 : 1}" src="audio/production/narration.wav"></audio>`)

  const requestPath = join(root, 'request.json')
  await writeFile(requestPath, JSON.stringify({
    schemaVersion: 1,
    campaignId: 'campaign-1',
    sourceRevision: 2,
    project: 'video',
    allowSilent: options.allowSilent ?? false,
    targets: [{
      id: 'landscape',
      platform: 'bilibili',
      aspectRatio: '16:9',
      path: 'renders/landscape.mp4',
      width: 1920,
      height: 1080,
      durationTargetMs: durationSeconds * 1000,
    }],
  }))

  return { projectPath, request: await loadRequest(requestPath) }
}

describe('studio campaign video inspection', () => {
  it('parses seconds and clock durations', () => {
    expect(parseDurationMs('90s')).toBe(90000)
    expect(parseDurationMs('01:30')).toBe(90000)
    expect(parseDurationMs('1:01:30')).toBe(3690000)
  })

  it('blocks timeline, mute, and selected audio revision drift', async () => {
    const { request } = await createProjectFixture({
      durationSeconds: 90,
      timelineSeconds: 70,
      muted: true,
      sourceRevision: 1,
    })
    const result = await inspectVideoProject(request)
    const codes = result.issues.map(issue => issue.code)

    expect(result.state).toBe('blocked')
    expect(codes).toContain('timeline_duration_mismatch')
    expect(codes).toContain('all_audio_muted')
    expect(codes).toContain('selected_audio_source_revision_mismatch')
  })

  it('verifies exact render bytes and prepares a Drive handoff', async () => {
    const { projectPath, request } = await createProjectFixture()
    const outputPath = join(projectPath, 'renders', 'landscape.mp4')
    await writeFile(outputPath, 'verified-render-bytes')

    const result = await verifyVideoProject(request, {
      probeMedia: async () => ({
        durationMs: 2000,
        width: 1920,
        height: 1080,
        frameRate: 30,
        videoCodec: 'h264',
        audioStreamCount: 1,
        audioCodecs: ['aac'],
      }),
    })

    expect(result.state).toBe('ready')
    expect(result.artifacts).toEqual([
      expect.objectContaining({
        id: 'landscape',
        localPath: outputPath,
        sha256: createHash('sha256').update('verified-render-bytes').digest('hex'),
      }),
    ])
    expect(result.uploadHandoff.state).toBe('awaiting-drive-assets')
  })
})
