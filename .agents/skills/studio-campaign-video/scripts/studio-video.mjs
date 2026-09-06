#!/usr/bin/env node

import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { access, readdir, readFile, stat } from 'node:fs/promises'
import { dirname, extname, isAbsolute, join, normalize, resolve } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

const BLOCKED_EXIT_CODE = 2
const DEFAULT_DURATION_TOLERANCE_MS = 1000
const EXPECTED_ASPECT_RATIOS = {
  '16:9': 16 / 9,
  '9:16': 9 / 16,
}

function assert(condition, message) {
  if (!condition)
    throw new Error(message)
}

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function nonEmptyString(value, field) {
  assert(typeof value === 'string' && value.trim(), `${field} must be a non-empty string`)
  return value.trim()
}

function positiveInteger(value, field) {
  assert(Number.isInteger(value) && value > 0, `${field} must be a positive integer`)
  return value
}

function createIssue(code, message, severity = 'blocking', details) {
  return {
    code,
    message,
    severity,
    ...(details ? { details } : {}),
  }
}

function hasBlockingIssues(issues) {
  return issues.some(issue => issue.severity === 'blocking')
}

async function pathExists(path) {
  try {
    await access(path)
    return true
  }
  catch {
    return false
  }
}

function resolveInputPath(basePath, value) {
  return normalize(isAbsolute(value) ? value : resolve(basePath, value))
}

function validateTarget(rawTarget, index) {
  assert(isRecord(rawTarget), `targets[${index}] must be an object`)
  const aspectRatio = nonEmptyString(rawTarget.aspectRatio, `targets[${index}].aspectRatio`)
  assert(aspectRatio in EXPECTED_ASPECT_RATIOS, `targets[${index}].aspectRatio must be 16:9 or 9:16`)

  const width = positiveInteger(rawTarget.width, `targets[${index}].width`)
  const height = positiveInteger(rawTarget.height, `targets[${index}].height`)
  assert(Math.abs(width / height - EXPECTED_ASPECT_RATIOS[aspectRatio]) < 0.01, `targets[${index}] dimensions do not match ${aspectRatio}`)

  return {
    id: nonEmptyString(rawTarget.id, `targets[${index}].id`),
    platform: nonEmptyString(rawTarget.platform, `targets[${index}].platform`),
    aspectRatio,
    path: nonEmptyString(rawTarget.path, `targets[${index}].path`),
    width,
    height,
    durationTargetMs: rawTarget.durationTargetMs === undefined
      ? undefined
      : positiveInteger(rawTarget.durationTargetMs, `targets[${index}].durationTargetMs`),
  }
}

export async function loadRequest(requestPath) {
  const absoluteRequestPath = resolve(requestPath)
  const raw = JSON.parse(await readFile(absoluteRequestPath, 'utf8'))
  assert(isRecord(raw), 'request must be a JSON object')
  assert(raw.schemaVersion === 1, 'schemaVersion must be 1')

  const allowSilent = raw.allowSilent === undefined ? false : raw.allowSilent
  assert(typeof allowSilent === 'boolean', 'allowSilent must be a boolean')
  const durationToleranceMs = raw.durationToleranceMs === undefined
    ? DEFAULT_DURATION_TOLERANCE_MS
    : positiveInteger(raw.durationToleranceMs, 'durationToleranceMs')
  assert(durationToleranceMs <= 5000, 'durationToleranceMs must not exceed 5000')
  assert(Array.isArray(raw.targets) && raw.targets.length > 0, 'targets must contain at least one render target')

  const targets = raw.targets.map((target, index) => validateTarget(target, index))
  assert(new Set(targets.map(target => target.id)).size === targets.length, 'target IDs must be unique')
  const project = nonEmptyString(raw.project, 'project')

  return {
    schemaVersion: 1,
    campaignId: nonEmptyString(raw.campaignId, 'campaignId'),
    sourceRevision: positiveInteger(raw.sourceRevision, 'sourceRevision'),
    requestPath: absoluteRequestPath,
    projectPath: resolveInputPath(dirname(absoluteRequestPath), project),
    allowSilent,
    durationToleranceMs,
    targets,
  }
}

export function parseDurationMs(value) {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0)
    return Math.round(value * 1000)
  if (typeof value !== 'string')
    return undefined

  const normalizedValue = value.trim().toLowerCase()
  const secondsMatch = normalizedValue.match(/^(\d+(?:\.\d+)?)s$/)
  if (secondsMatch)
    return Math.round(Number(secondsMatch[1]) * 1000)

  const clockParts = normalizedValue.split(':')
  if (clockParts.length === 2 || clockParts.length === 3) {
    const numericParts = clockParts.map(Number)
    if (numericParts.every(part => Number.isFinite(part) && part >= 0)) {
      const seconds = numericParts.reduce((total, part) => total * 60 + part, 0)
      return seconds > 0 ? Math.round(seconds * 1000) : undefined
    }
  }
  return undefined
}

function parseFrontmatter(markdown) {
  if (!markdown.startsWith('---\n'))
    return {}
  const closingIndex = markdown.indexOf('\n---', 4)
  if (closingIndex < 0)
    return {}
  const frontmatter = markdown.slice(4, closingIndex)

  return Object.fromEntries(frontmatter.split('\n').flatMap((line) => {
    const separator = line.indexOf(':')
    if (separator < 1)
      return []
    const key = line.slice(0, separator).trim()
    const value = line.slice(separator + 1).trim().replace(/^(['"])(.*)\1$/, '$2')
    return [[key, value]]
  }))
}

function parseAttributes(tag) {
  const attributes = {}
  const pattern = /([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g
  for (const match of tag.matchAll(pattern))
    attributes[match[1]] = match[2] ?? match[3] ?? ''
  return attributes
}

function parseTimeline(html) {
  const clips = [...html.matchAll(/<(?:div|audio|video)\b[^>]*>/gi)].flatMap((match) => {
    const attributes = parseAttributes(match[0])
    const startSeconds = Number(attributes['data-start'])
    const durationSeconds = Number(attributes['data-duration'])
    if (!Number.isFinite(startSeconds) || !Number.isFinite(durationSeconds))
      return []
    return [{
      id: attributes.id ?? attributes['data-composition-id'] ?? 'anonymous',
      compositionId: attributes['data-composition-id'],
      startMs: Math.round(startSeconds * 1000),
      durationMs: Math.round(durationSeconds * 1000),
      endMs: Math.round((startSeconds + durationSeconds) * 1000),
    }]
  })

  const audioTracks = [...html.matchAll(/<audio\b[^>]*>/gi)].map((match) => {
    const attributes = parseAttributes(match[0])
    const startMs = Math.round(Number(attributes['data-start'] ?? 0) * 1000)
    const durationMs = Math.round(Number(attributes['data-duration'] ?? 0) * 1000)
    return {
      id: attributes.id ?? 'audio',
      src: attributes.src,
      volume: Number(attributes['data-volume'] ?? 1),
      startMs,
      durationMs,
      endMs: startMs + durationMs,
    }
  })
  const captionClips = clips.filter((clip) => {
    const id = `${clip.id} ${clip.compositionId ?? ''}`.toLowerCase()
    return id.includes('caption') || id.includes('subtitle')
  })

  return {
    clips,
    audioTracks,
    captionClips,
    durationMs: clips.length ? Math.max(...clips.map(clip => clip.endMs)) : undefined,
    captionDurationMs: captionClips.length ? Math.max(...captionClips.map(clip => clip.endMs)) : undefined,
  }
}

async function findFiles(rootPath, filename) {
  if (!await pathExists(rootPath))
    return []

  const entries = await readdir(rootPath, { withFileTypes: true })
  const nested = await Promise.all(entries.map(async (entry) => {
    const entryPath = join(rootPath, entry.name)
    if (entry.isDirectory())
      return findFiles(entryPath, filename)
    return entry.isFile() && entry.name === filename ? [entryPath] : []
  }))
  return nested.flat()
}

async function readAudioCandidates(projectPath, issues) {
  const metadataPaths = await findFiles(join(projectPath, 'audio'), 'audio_meta.json')
  const candidates = []
  for (const metadataPath of metadataPaths) {
    try {
      const metadata = JSON.parse(await readFile(metadataPath, 'utf8'))
      const siblingNarrationPath = join(dirname(metadataPath), 'narration.wav')
      const narrationPath = await pathExists(siblingNarrationPath)
        ? siblingNarrationPath
        : metadata.narrationPath && isAbsolute(metadata.narrationPath)
          ? normalize(metadata.narrationPath)
          : undefined
      const metadataStat = await stat(metadataPath)
      candidates.push({
        metadataPath,
        narrationPath,
        campaignId: metadata.campaignId,
        sourceRevision: metadata.sourceRevision,
        durationMs: metadata.durationMs,
        modifiedAtMs: Math.round(metadataStat.mtimeMs),
      })
    }
    catch (error) {
      issues.push(createIssue('invalid_audio_metadata', `Could not read ${metadataPath}: ${error.message}`, 'warning'))
    }
  }
  return candidates
}

function toProjectRelative(projectPath, path) {
  if (!path)
    return undefined
  const normalizedProject = `${normalize(projectPath)}/`
  const normalizedPath = normalize(path)
  return normalizedPath.startsWith(normalizedProject) ? normalizedPath.slice(normalizedProject.length) : normalizedPath
}

export async function inspectVideoProject(request) {
  const issues = []
  const requiredPaths = {
    hyperframes: join(request.projectPath, 'hyperframes.json'),
    package: join(request.projectPath, 'package.json'),
    storyboard: join(request.projectPath, 'STORYBOARD.md'),
    timeline: join(request.projectPath, 'index.html'),
  }

  for (const [kind, requiredPath] of Object.entries(requiredPaths)) {
    if (!await pathExists(requiredPath))
      issues.push(createIssue('missing_project_file', `Missing ${kind} file: ${requiredPath}`))
  }
  if (hasBlockingIssues(issues)) {
    return {
      schemaVersion: 1,
      kind: 'studio-campaign-video-inspection',
      campaignId: request.campaignId,
      sourceRevision: request.sourceRevision,
      projectPath: request.projectPath,
      state: 'blocked',
      issues,
    }
  }

  const storyboard = await readFile(requiredPaths.storyboard, 'utf8')
  const storyboardMetadata = parseFrontmatter(storyboard)
  const declaredDurationMs = parseDurationMs(storyboardMetadata.duration)
  if (!declaredDurationMs)
    issues.push(createIssue('storyboard_duration_missing', 'STORYBOARD.md frontmatter must declare a parseable duration'))

  const timeline = parseTimeline(await readFile(requiredPaths.timeline, 'utf8'))
  if (!timeline.durationMs) {
    issues.push(createIssue('timeline_duration_missing', 'index.html has no clips with data-start and data-duration'))
  }
  else if (declaredDurationMs && Math.abs(timeline.durationMs - declaredDurationMs) > request.durationToleranceMs) {
    issues.push(createIssue(
      'timeline_duration_mismatch',
      `Timeline duration ${timeline.durationMs}ms differs from storyboard duration ${declaredDurationMs}ms`,
      'blocking',
      { declaredDurationMs, timelineDurationMs: timeline.durationMs },
    ))
  }

  const captionsExpected = storyboardMetadata.captions && storyboardMetadata.captions.toLowerCase() !== 'none'
  if (captionsExpected && timeline.captionClips.length === 0)
    issues.push(createIssue('caption_track_missing', 'Storyboard expects captions but index.html has no caption composition'))
  if (captionsExpected && declaredDurationMs && timeline.captionDurationMs && Math.abs(timeline.captionDurationMs - declaredDurationMs) > request.durationToleranceMs) {
    issues.push(createIssue(
      'caption_duration_mismatch',
      `Caption duration ${timeline.captionDurationMs}ms differs from storyboard duration ${declaredDurationMs}ms`,
      'blocking',
      { declaredDurationMs, captionDurationMs: timeline.captionDurationMs },
    ))
  }

  const voiceoverExpected = /^\s*-\s*voiceover\s*:/im.test(storyboard)
  const musicExpected = storyboardMetadata.music && storyboardMetadata.music.toLowerCase() !== 'none'
  if (!request.allowSilent && (voiceoverExpected || musicExpected) && timeline.audioTracks.length === 0)
    issues.push(createIssue('audio_track_missing', 'Storyboard expects voiceover or music but index.html has no audio track'))

  const resolvedAudioTracks = []
  for (const track of timeline.audioTracks) {
    const remoteSource = track.src && /^(?:https?:)?\/\//i.test(track.src)
    const sourcePath = track.src && !remoteSource ? resolve(request.projectPath, track.src) : undefined
    resolvedAudioTracks.push({ ...track, sourcePath })
    if (!track.src)
      issues.push(createIssue('audio_source_missing', `Audio track ${track.id} has no src`))
    else if (remoteSource)
      issues.push(createIssue('remote_audio_source', `Audio track ${track.id} uses a remote source and is not frozen locally`))
    else if (!await pathExists(sourcePath))
      issues.push(createIssue('audio_source_missing', `Audio source does not exist: ${sourcePath}`))
  }

  if (!request.allowSilent && resolvedAudioTracks.length > 0 && resolvedAudioTracks.every(track => !Number.isFinite(track.volume) || track.volume <= 0))
    issues.push(createIssue('all_audio_muted', 'Every audio track is muted'))
  if (declaredDurationMs && resolvedAudioTracks.length > 0) {
    const audioEndMs = Math.max(...resolvedAudioTracks.map(track => track.endMs))
    if (declaredDurationMs - audioEndMs > request.durationToleranceMs) {
      issues.push(createIssue(
        'audio_ends_early',
        `Audio ends at ${audioEndMs}ms, before the storyboard duration ${declaredDurationMs}ms`,
        'warning',
        { audioEndMs, declaredDurationMs },
      ))
    }
  }

  const audioCandidates = await readAudioCandidates(request.projectPath, issues)
  const selectedAudioPaths = new Set(resolvedAudioTracks.flatMap(track => track.sourcePath ? [normalize(track.sourcePath)] : []))
  const selectedCandidates = audioCandidates.filter(candidate => candidate.narrationPath && selectedAudioPaths.has(normalize(candidate.narrationPath)))

  for (const selectedCandidate of selectedCandidates) {
    if (selectedCandidate.campaignId && selectedCandidate.campaignId !== request.campaignId) {
      issues.push(createIssue(
        'selected_audio_campaign_mismatch',
        `Selected audio belongs to Campaign ${selectedCandidate.campaignId}, not ${request.campaignId}`,
      ))
    }
    if (selectedCandidate.sourceRevision !== undefined && selectedCandidate.sourceRevision !== request.sourceRevision) {
      issues.push(createIssue(
        'selected_audio_source_revision_mismatch',
        `Selected audio uses source revision ${selectedCandidate.sourceRevision}, not ${request.sourceRevision}`,
      ))
    }
    const selectedTrack = resolvedAudioTracks.find(track => track.sourcePath && normalize(track.sourcePath) === normalize(selectedCandidate.narrationPath))
    if (selectedCandidate.durationMs && selectedTrack && Math.abs(selectedTrack.durationMs - selectedCandidate.durationMs) > request.durationToleranceMs) {
      issues.push(createIssue(
        'audio_metadata_duration_mismatch',
        `Selected audio timeline duration does not match ${selectedCandidate.metadataPath}`,
      ))
    }
  }

  const matchingRevisionCandidates = audioCandidates.filter(candidate => candidate.sourceRevision === request.sourceRevision)
  const selectedMatchingCandidates = selectedCandidates.filter(candidate => candidate.sourceRevision === request.sourceRevision)
  if (matchingRevisionCandidates.length > 0 && selectedMatchingCandidates.length === 0) {
    issues.push(createIssue(
      'revision_audio_candidate_unselected',
      `Found ${matchingRevisionCandidates.length} audio candidate(s) for source revision ${request.sourceRevision}, but none is selected in index.html`,
    ))
  }
  else if (selectedMatchingCandidates.length > 0) {
    const newestSelectedMtime = Math.max(...selectedMatchingCandidates.map(candidate => candidate.modifiedAtMs))
    const newerCandidates = matchingRevisionCandidates.filter(candidate => !selectedCandidates.includes(candidate) && candidate.modifiedAtMs > newestSelectedMtime)
    if (newerCandidates.length > 0) {
      issues.push(createIssue(
        'newer_audio_candidate_unselected',
        `Found ${newerCandidates.length} newer audio candidate(s) for source revision ${request.sourceRevision}`,
      ))
    }
  }

  const outlineCount = (storyboard.match(/^\s*-\s*status\s*:\s*outline\s*$/gim) ?? []).length
  if (outlineCount > 0)
    issues.push(createIssue('storyboard_status_stale', `${outlineCount} storyboard frame(s) still have outline status`, 'warning'))

  return {
    schemaVersion: 1,
    kind: 'studio-campaign-video-inspection',
    campaignId: request.campaignId,
    sourceRevision: request.sourceRevision,
    projectPath: request.projectPath,
    state: hasBlockingIssues(issues) ? 'blocked' : 'ready',
    storyboard: {
      declaredDurationMs,
      format: storyboardMetadata.format,
      captions: storyboardMetadata.captions,
      music: storyboardMetadata.music,
      outlineFrameCount: outlineCount,
    },
    timeline: {
      durationMs: timeline.durationMs,
      captionDurationMs: timeline.captionDurationMs,
      audioTracks: resolvedAudioTracks.map(track => ({
        id: track.id,
        src: track.src,
        volume: track.volume,
        startMs: track.startMs,
        durationMs: track.durationMs,
      })),
    },
    audioCandidates: audioCandidates.map(candidate => ({
      metadataPath: toProjectRelative(request.projectPath, candidate.metadataPath),
      narrationPath: toProjectRelative(request.projectPath, candidate.narrationPath),
      campaignId: candidate.campaignId,
      sourceRevision: candidate.sourceRevision,
      durationMs: candidate.durationMs,
      selected: candidate.narrationPath ? selectedAudioPaths.has(normalize(candidate.narrationPath)) : false,
    })),
    targets: request.targets,
    issues,
  }
}

function parseFrameRate(value) {
  if (!value || typeof value !== 'string')
    return undefined
  const [numerator, denominator = '1'] = value.split('/').map(Number)
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator === 0)
    return undefined
  return Number((numerator / denominator).toFixed(3))
}

export function probeMediaWithFfprobe(path) {
  const result = spawnSync('ffprobe', [
    '-v',
    'error',
    '-print_format',
    'json',
    '-show_format',
    '-show_streams',
    path,
  ], { encoding: 'utf8' })
  if (result.error)
    throw new Error(`ffprobe failed: ${result.error.message}`)
  if (result.status !== 0)
    throw new Error(`ffprobe failed for ${path}: ${result.stderr.trim() || `exit ${result.status}`}`)

  const output = JSON.parse(result.stdout)
  const videoStream = output.streams?.find(stream => stream.codec_type === 'video')
  const audioStreams = output.streams?.filter(stream => stream.codec_type === 'audio') ?? []
  return {
    durationMs: Math.round(Number(output.format?.duration ?? videoStream?.duration) * 1000),
    width: videoStream?.width,
    height: videoStream?.height,
    frameRate: parseFrameRate(videoStream?.avg_frame_rate ?? videoStream?.r_frame_rate),
    videoCodec: videoStream?.codec_name,
    audioStreamCount: audioStreams.length,
    audioCodecs: audioStreams.map(stream => stream.codec_name).filter(Boolean),
  }
}

async function sha256File(path) {
  const hash = createHash('sha256')
  await new Promise((resolvePromise, rejectPromise) => {
    const stream = createReadStream(path)
    stream.on('data', chunk => hash.update(chunk))
    stream.on('error', rejectPromise)
    stream.on('end', resolvePromise)
  })
  return hash.digest('hex')
}

function mimeTypeFor(path) {
  const extension = extname(path).toLowerCase()
  if (extension === '.webm')
    return 'video/webm'
  if (extension === '.mov')
    return 'video/quicktime'
  return 'video/mp4'
}

export async function verifyVideoProject(request, options = {}) {
  const inspection = await inspectVideoProject(request)
  if (inspection.state === 'blocked') {
    return {
      schemaVersion: 1,
      kind: 'campaign-video-finalization-draft',
      campaignId: request.campaignId,
      sourceRevision: request.sourceRevision,
      state: 'blocked',
      artifacts: [],
      uploadHandoff: { state: 'blocked', items: [] },
      issues: inspection.issues,
    }
  }

  const probeMedia = options.probeMedia ?? probeMediaWithFfprobe
  const issues = [...inspection.issues]
  const artifacts = []
  for (const target of request.targets) {
    const outputPath = resolve(request.projectPath, target.path)
    if (!await pathExists(outputPath)) {
      issues.push(createIssue('render_missing', `Missing render for ${target.id}: ${outputPath}`))
      continue
    }

    try {
      const [media, outputStat, sha256] = await Promise.all([
        probeMedia(outputPath),
        stat(outputPath),
        sha256File(outputPath),
      ])
      if (!media.width || !media.height)
        issues.push(createIssue('video_stream_missing', `Render ${target.id} has no video stream`))
      if (media.width !== target.width || media.height !== target.height) {
        issues.push(createIssue(
          'render_dimensions_mismatch',
          `Render ${target.id} is ${media.width}x${media.height}, expected ${target.width}x${target.height}`,
        ))
      }
      const durationTargetMs = target.durationTargetMs ?? inspection.storyboard.declaredDurationMs
      if (!Number.isFinite(media.durationMs)) {
        issues.push(createIssue('render_duration_missing', `Render ${target.id} has no probeable duration`))
      }
      else if (durationTargetMs && Math.abs(media.durationMs - durationTargetMs) > request.durationToleranceMs) {
        issues.push(createIssue(
          'render_duration_mismatch',
          `Render ${target.id} duration ${media.durationMs}ms differs from target ${durationTargetMs}ms`,
        ))
      }
      if (!request.allowSilent && media.audioStreamCount < 1)
        issues.push(createIssue('render_audio_missing', `Render ${target.id} has no audio stream`))

      artifacts.push({
        id: target.id,
        platform: target.platform,
        aspectRatio: target.aspectRatio,
        localPath: outputPath,
        mimeType: mimeTypeFor(outputPath),
        sha256,
        sizeBytes: outputStat.size,
        durationMs: media.durationMs,
        width: media.width,
        height: media.height,
        frameRate: media.frameRate,
        videoCodec: media.videoCodec,
        audioStreamCount: media.audioStreamCount,
        audioCodecs: media.audioCodecs,
      })
    }
    catch (error) {
      issues.push(createIssue('render_probe_failed', `Could not verify ${target.id}: ${error.message}`))
    }
  }

  const state = hasBlockingIssues(issues) ? 'blocked' : 'ready'
  return {
    schemaVersion: 1,
    kind: 'campaign-video-finalization-draft',
    campaignId: request.campaignId,
    sourceRevision: request.sourceRevision,
    processor: {
      id: 'studio-campaign-video',
      version: 'studio-campaign-video-v1',
    },
    state,
    artifacts,
    uploadHandoff: {
      kind: 'drive-upload-handoff',
      schemaVersion: 1,
      state: state === 'ready' ? 'awaiting-drive-assets' : 'blocked',
      items: state === 'ready'
        ? artifacts.map(artifact => ({
            artifactId: artifact.id,
            localPath: artifact.localPath,
            mimeType: artifact.mimeType,
            sha256: artifact.sha256,
            sizeBytes: artifact.sizeBytes,
          }))
        : [],
    },
    issues,
  }
}

function parseArguments(argv) {
  const [command, ...rest] = argv
  assert(command === 'inspect' || command === 'verify', 'command must be inspect or verify')
  const requestIndex = rest.indexOf('--request')
  assert(requestIndex >= 0 && rest[requestIndex + 1], '--request PATH is required')
  return { command, requestPath: rest[requestIndex + 1] }
}

async function runCli() {
  try {
    const { command, requestPath } = parseArguments(process.argv.slice(2))
    const request = await loadRequest(requestPath)
    const result = command === 'inspect'
      ? await inspectVideoProject(request)
      : await verifyVideoProject(request)
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`)
    if (result.state === 'blocked')
      process.exitCode = BLOCKED_EXIT_CODE
  }
  catch (error) {
    process.stderr.write(`${error.message}\n`)
    process.exitCode = 1
  }
}

const currentFile = fileURLToPath(import.meta.url)
if (process.argv[1] && resolve(process.argv[1]) === currentFile)
  await runCli()
