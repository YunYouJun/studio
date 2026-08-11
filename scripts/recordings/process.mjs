#!/usr/bin/env node
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { access, mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { dirname, extname, isAbsolute, join, resolve } from 'node:path'
import process from 'node:process'
import { pathToFileURL } from 'node:url'
import { promisify } from 'node:util'
import { validateRecordingRequest } from './request.mjs'

const execFileAsync = promisify(execFile)
const PROCESSOR_VERSION = 'recording-take-v1'
const TARGET_LUFS = -16
const TARGET_TRUE_PEAK_DBTP = -1.5

function parseArguments(argv) {
  const result = { dryRun: false }
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index]
    if (argument === '--')
      continue
    if (argument === '--dry-run') {
      result.dryRun = true
      continue
    }
    if (!argument?.startsWith('--') || !argv[index + 1])
      throw new Error('Expected --request, --out-dir, and --meta arguments')
    result[argument.slice(2)] = argv[index + 1]
    index += 1
  }
  if (!result.request)
    throw new Error('Missing --request')
  if (!result.dryRun && !result['out-dir'])
    throw new Error('Missing --out-dir')
  if (!result.dryRun && !result.meta)
    throw new Error('Missing --meta')
  return result
}

function safeFileName(value) {
  const name = value.normalize('NFKC').replace(/[^\w-]+/g, '-').replace(/^-|-$/g, '')
  if (!name)
    throw new Error('takeId cannot be converted to a safe file name')
  return name
}

function parseFrameRate(value) {
  if (typeof value !== 'string')
    return undefined
  const [numerator, denominator = '1'] = value.split('/').map(Number)
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator === 0)
    return undefined
  const frameRate = numerator / denominator
  return frameRate > 0 ? Number(frameRate.toFixed(3)) : undefined
}

function parseFinite(value) {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : undefined
}

function mediaMimeType(path, kind) {
  const extension = extname(path).toLowerCase()
  const known = {
    '.aac': 'audio/aac',
    '.flac': 'audio/flac',
    '.m4a': 'audio/mp4',
    '.mkv': 'video/x-matroska',
    '.mov': 'video/quicktime',
    '.mp3': 'audio/mpeg',
    '.mp4': 'video/mp4',
    '.ogg': kind === 'audio' ? 'audio/ogg' : 'video/ogg',
    '.srt': 'application/x-subrip',
    '.wav': 'audio/wav',
    '.webm': kind === 'audio' ? 'audio/webm' : 'video/webm',
  }
  return known[extension] ?? (kind === 'audio' ? 'audio/octet-stream' : 'video/octet-stream')
}

async function runTool(command, args) {
  try {
    return await execFileAsync(command, args, { maxBuffer: 32 * 1024 * 1024 })
  }
  catch (error) {
    const stderr = error && typeof error === 'object' && 'stderr' in error ? error.stderr : undefined
    const detail = typeof stderr === 'string' && stderr.trim() ? `\n${stderr.trim()}` : ''
    throw new Error(`${command} failed${detail}`, { cause: error })
  }
}

async function assertAvailable(path) {
  try {
    await access(path)
  }
  catch {
    throw new Error(`Input file does not exist: ${path}`)
  }
}

async function assertOutputMissing(path) {
  try {
    await access(path)
  }
  catch {
    return
  }
  throw new Error(`Refusing to overwrite existing output: ${path}`)
}

export async function sha256File(path) {
  return await new Promise((resolvePromise, reject) => {
    const digest = createHash('sha256')
    const stream = createReadStream(path)
    stream.on('data', chunk => digest.update(chunk))
    stream.on('error', reject)
    stream.on('end', () => resolvePromise(digest.digest('hex')))
  })
}

export async function inspectMedia(path) {
  await assertAvailable(path)
  const { stdout } = await runTool('ffprobe', [
    '-v',
    'error',
    '-show_format',
    '-show_streams',
    '-of',
    'json',
    path,
  ])
  const probe = JSON.parse(stdout)
  const video = probe.streams?.find(stream => stream.codec_type === 'video')
  const audio = probe.streams?.find(stream => stream.codec_type === 'audio')
  if (!video && !audio)
    throw new Error('Input must contain at least one audio or video stream')
  const durationSeconds = parseFinite(probe.format?.duration)
    ?? Math.max(...probe.streams.map(stream => parseFinite(stream.duration) ?? 0))
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0)
    throw new Error('Input media duration must be positive')
  const file = await stat(path)
  return {
    audio: audio
      ? {
          channels: audio.channels,
          codec: audio.codec_name,
          sampleRateHz: parseFinite(audio.sample_rate),
        }
      : undefined,
    durationMs: Math.round(durationSeconds * 1000),
    kind: video ? 'video' : 'audio',
    path,
    sizeBytes: file.size,
    video: video
      ? {
          codec: video.codec_name,
          frameRate: parseFrameRate(video.avg_frame_rate) ?? parseFrameRate(video.r_frame_rate),
          height: video.height,
          width: video.width,
        }
      : undefined,
  }
}

function trimAudioFilter(trim) {
  if (!trim)
    return undefined
  return `atrim=start=${(trim.startMs / 1000).toFixed(3)}:end=${(trim.endMs / 1000).toFixed(3)},asetpts=PTS-STARTPTS`
}

function trimVideoFilter(trim) {
  const filters = []
  if (trim) {
    filters.push(`trim=start=${(trim.startMs / 1000).toFixed(3)}:end=${(trim.endMs / 1000).toFixed(3)}`)
    filters.push('setpts=PTS-STARTPTS')
  }
  filters.push('scale=trunc(iw/2)*2:trunc(ih/2)*2')
  return filters.join(',')
}

function denoiseFilter() {
  return 'highpass=f=70,afftdn=nr=8:nf=-45:gs=4'
}

function parseLoudnorm(stderr) {
  const blocks = stderr.match(/\{\s*"input_i"[\s\S]*?"target_offset"\s*:\s*"[^"]+"\s*\}/g)
  if (!blocks?.length)
    throw new Error('FFmpeg did not return loudness measurements')
  const result = JSON.parse(blocks.at(-1))
  return {
    inputI: parseFinite(result.input_i),
    inputLra: parseFinite(result.input_lra),
    inputThreshold: parseFinite(result.input_thresh),
    inputTruePeak: parseFinite(result.input_tp),
    targetOffset: parseFinite(result.target_offset),
  }
}

async function measureAudio(path, preFilters = []) {
  const filters = [
    ...preFilters.filter(Boolean),
    `loudnorm=I=${TARGET_LUFS}:LRA=11:TP=${TARGET_TRUE_PEAK_DBTP}:print_format=json`,
  ]
  const { stderr } = await runTool('ffmpeg', [
    '-nostdin',
    '-hide_banner',
    '-i',
    path,
    '-map',
    '0:a:0',
    '-af',
    filters.join(','),
    '-f',
    'null',
    '-',
  ])
  return parseLoudnorm(stderr)
}

function normalizationFilter(measurement) {
  const measuredValues = [
    measurement.inputI,
    measurement.inputLra,
    measurement.inputThreshold,
    measurement.inputTruePeak,
    measurement.targetOffset,
  ]
  if (measuredValues.some(value => !Number.isFinite(value)))
    throw new Error('Cannot normalize a silent or unmeasurable audio stream; use inspect-only or screen-proxy instead')
  return [
    `loudnorm=I=${TARGET_LUFS}`,
    'LRA=11',
    `TP=${TARGET_TRUE_PEAK_DBTP}`,
    `measured_I=${measurement.inputI}`,
    `measured_LRA=${measurement.inputLra}`,
    `measured_TP=${measurement.inputTruePeak}`,
    `measured_thresh=${measurement.inputThreshold}`,
    `offset=${measurement.targetOffset}`,
    'linear=true',
  ].join(':')
}

function operationsFor(request) {
  const operations = []
  if (request.trim)
    operations.push('trim')
  if (['camera-clean', 'narration-clean'].includes(request.profile))
    operations.push('denoise', 'normalize')
  if (['camera-clean', 'screen-proxy'].includes(request.profile))
    operations.push('proxy')
  if (request.transcribe)
    operations.push('transcribe')
  return operations
}

function expectedMediaKind(request) {
  return request.role === 'narration' ? 'audio' : 'video'
}

function outputExtension(request) {
  return request.role === 'narration' ? '.wav' : '.mp4'
}

function resolveInputPath(input, baseDirectory) {
  return isAbsolute(input) ? input : resolve(baseDirectory, input)
}

function assertRequestMatchesMedia(request, media) {
  const expectedKind = expectedMediaKind(request)
  if (media.kind !== expectedKind)
    throw new Error(`${request.role} takes require ${expectedKind} input`)
  if (request.profile === 'camera-clean' && !media.audio)
    throw new Error('camera-clean input must contain an audio stream')
  if (request.transcribe && !media.audio)
    throw new Error('transcription requires an audio stream')
  if (request.trim && request.trim.endMs > media.durationMs + 50)
    throw new Error(`request.trim.endMs exceeds input duration ${media.durationMs}ms`)
}

export async function planRecordingTake(value, options = {}) {
  const request = validateRecordingRequest(value)
  const inputPath = resolveInputPath(request.input, options.baseDirectory ?? process.cwd())
  const input = await inspectMedia(inputPath)
  assertRequestMatchesMedia(request, input)
  const outputDirectory = options.outputDirectory
    ? resolve(options.outputDirectory)
    : resolve('.studio', 'recordings', safeFileName(request.takeId))
  const processedPath = request.profile === 'inspect-only'
    ? undefined
    : join(outputDirectory, `${safeFileName(request.takeId)}.processed${outputExtension(request)}`)
  const transcriptPath = request.transcribe
    ? join(outputDirectory, `${safeFileName(request.takeId)}.transcript.srt`)
    : undefined
  const transcriptionDirectory = request.transcribe
    ? join(outputDirectory, '.hyperframes-transcript')
    : undefined
  const transcriptJsonPath = transcriptionDirectory
    ? join(transcriptionDirectory, 'transcript.json')
    : undefined
  return {
    campaignId: request.campaignId,
    input,
    kind: 'recording-take-plan',
    label: request.label,
    language: request.language,
    operations: operationsFor(request),
    outputDirectory,
    ...(processedPath ? { processedPath } : {}),
    profile: request.profile,
    role: request.role,
    schemaVersion: 1,
    sourceRevision: request.sourceRevision,
    takeId: request.takeId,
    ...(transcriptJsonPath ? { transcriptJsonPath } : {}),
    ...(transcriptPath ? { transcriptPath } : {}),
    ...(transcriptionDirectory ? { transcriptionDirectory } : {}),
    ...(request.trim ? { trim: request.trim } : {}),
  }
}

async function renderNarration(plan) {
  const preFilters = [trimAudioFilter(plan.trim), denoiseFilter()].filter(Boolean)
  const measurement = await measureAudio(plan.input.path, preFilters)
  const filters = [...preFilters, normalizationFilter(measurement)]
  await runTool('ffmpeg', [
    '-nostdin',
    '-hide_banner',
    '-loglevel',
    'error',
    '-n',
    '-i',
    plan.input.path,
    '-map',
    '0:a:0',
    '-af',
    filters.join(','),
    '-ac',
    '1',
    '-ar',
    '48000',
    '-c:a',
    'pcm_s24le',
    plan.processedPath,
  ])
}

async function renderCamera(plan) {
  const preFilters = [trimAudioFilter(plan.trim), denoiseFilter()].filter(Boolean)
  const measurement = await measureAudio(plan.input.path, preFilters)
  const audioFilters = [...preFilters, normalizationFilter(measurement)]
  await runTool('ffmpeg', [
    '-nostdin',
    '-hide_banner',
    '-loglevel',
    'error',
    '-n',
    '-i',
    plan.input.path,
    '-map',
    '0:v:0',
    '-map',
    '0:a:0',
    '-vf',
    trimVideoFilter(plan.trim),
    '-af',
    audioFilters.join(','),
    '-c:v',
    'libx264',
    '-preset',
    'medium',
    '-crf',
    '18',
    '-pix_fmt',
    'yuv420p',
    '-c:a',
    'aac',
    '-b:a',
    '192k',
    '-ar',
    '48000',
    '-movflags',
    '+faststart',
    plan.processedPath,
  ])
}

async function renderScreen(plan) {
  const args = [
    '-nostdin',
    '-hide_banner',
    '-loglevel',
    'error',
    '-n',
    '-i',
    plan.input.path,
    '-map',
    '0:v:0',
  ]
  if (plan.input.audio)
    args.push('-map', '0:a:0', '-af', trimAudioFilter(plan.trim) ?? 'anull')
  args.push(
    '-vf',
    trimVideoFilter(plan.trim),
    '-c:v',
    'libx264',
    '-preset',
    'medium',
    '-crf',
    '18',
    '-pix_fmt',
    'yuv420p',
  )
  if (plan.input.audio)
    args.push('-c:a', 'aac', '-b:a', '192k', '-ar', '48000')
  args.push('-movflags', '+faststart', plan.processedPath)
  await runTool('ffmpeg', args)
}

async function transcribeMedia(plan, inputPath) {
  await mkdir(plan.transcriptionDirectory, { recursive: true })
  await runTool('npx', [
    '--yes',
    'hyperframes@0.7.105',
    'transcribe',
    inputPath,
    '--engine=whisper',
    '--model=small',
    `--language=${plan.language}`,
    '--json',
    `--dir=${plan.transcriptionDirectory}`,
  ])
  await assertAvailable(plan.transcriptJsonPath)
  const transcript = JSON.parse(await readFile(plan.transcriptJsonPath, 'utf8'))
  if (!Array.isArray(transcript) || !transcript.some(entry => typeof entry?.text === 'string' && entry.text.trim()))
    throw new Error('Transcription completed without any non-empty speech cues')
  await runTool('npx', [
    '--yes',
    'hyperframes@0.7.105',
    'transcribe',
    plan.transcriptJsonPath,
    '--to=srt',
    `--output=${plan.transcriptPath}`,
    '--preserve-cues',
    `--dir=${plan.transcriptionDirectory}`,
  ])
  await assertAvailable(plan.transcriptPath)
}

function qualityFrom(media, loudness) {
  return {
    ...(media.audio?.channels ? { channels: media.audio.channels } : {}),
    ...(media.video?.frameRate ? { frameRate: media.video.frameRate } : {}),
    ...(media.video?.height ? { height: media.video.height } : {}),
    ...(Number.isFinite(loudness?.inputI) ? { integratedLufs: loudness.inputI } : {}),
    ...(media.audio?.sampleRateHz ? { sampleRateHz: media.audio.sampleRateHz } : {}),
    ...(Number.isFinite(loudness?.inputTruePeak) ? { truePeakDbtp: loudness.inputTruePeak } : {}),
    ...(media.video?.width ? { width: media.video.width } : {}),
  }
}

function technicalWarnings(plan, quality) {
  const warnings = []
  if (plan.role === 'narration' && quality.channels !== 1)
    warnings.push('Narration output should be mono before it is selected for editing.')
  if (plan.operations.includes('normalize') && Number.isFinite(quality.integratedLufs)
    && Math.abs(quality.integratedLufs - TARGET_LUFS) > 1) {
    warnings.push(`Processed loudness ${quality.integratedLufs} LUFS is outside the -16 ±1 LUFS narration target.`)
  }
  if (plan.operations.includes('normalize') && Number.isFinite(quality.truePeakDbtp)
    && quality.truePeakDbtp > -1) {
    warnings.push(`Processed true peak ${quality.truePeakDbtp} dBTP exceeds the -1 dBTP ceiling.`)
  }
  if (plan.transcriptPath)
    warnings.push('ASR transcript requires human review for names, code terms, punctuation, and timing.')
  return warnings
}

function isTechnicallyReady(plan, quality, warnings) {
  if (plan.operations.length === 0)
    return false
  if (warnings.some(warning => warning.startsWith('Processed ')))
    return false
  if (plan.role === 'narration')
    return quality.channels === 1 && quality.sampleRateHz === 48000
  return Boolean(quality.width && quality.height && quality.frameRate)
}

async function localFileReference(path, kind, label, purpose) {
  const file = await stat(path)
  return {
    kind,
    label,
    localPath: path,
    mimeType: mediaMimeType(path, kind),
    purpose,
    sha256: await sha256File(path),
    sizeBytes: file.size,
  }
}

function processorReceipt(data) {
  const digest = createHash('sha256').update(JSON.stringify(data)).digest('hex')
  return `media-use:sha256:${digest}`
}

export async function processRecordingTake(value, options = {}) {
  const plan = await planRecordingTake(value, options)
  if (options.dryRun)
    return plan

  await mkdir(plan.outputDirectory, { recursive: true })
  if (plan.processedPath)
    await assertOutputMissing(plan.processedPath)
  if (plan.transcriptPath)
    await assertOutputMissing(plan.transcriptPath)
  if (plan.transcriptJsonPath)
    await assertOutputMissing(plan.transcriptJsonPath)

  if (plan.profile === 'narration-clean')
    await renderNarration(plan)
  else if (plan.profile === 'camera-clean')
    await renderCamera(plan)
  else if (plan.profile === 'screen-proxy')
    await renderScreen(plan)

  if (plan.transcriptPath)
    await transcribeMedia(plan, plan.processedPath ?? plan.input.path)

  const original = await localFileReference(
    plan.input.path,
    plan.input.kind,
    `${plan.label} original`,
    'original',
  )
  const processedMedia = plan.processedPath ? await inspectMedia(plan.processedPath) : undefined
  const processed = plan.processedPath
    ? await localFileReference(
        plan.processedPath,
        plan.input.kind,
        `${plan.label} processed`,
        'processed',
      )
    : undefined
  const transcript = plan.transcriptPath
    ? await localFileReference(plan.transcriptPath, 'text', `${plan.label} transcript`, 'transcript')
    : undefined
  const resultMedia = processedMedia ?? plan.input
  const loudness = resultMedia.audio ? await measureAudio(resultMedia.path) : undefined
  const quality = qualityFrom(resultMedia, loudness)
  const warnings = technicalWarnings(plan, quality)
  const processor = plan.operations.length > 0
    ? {
        id: 'media-use',
        receipt: processorReceipt({
          operations: plan.operations,
          originalSha256: original.sha256,
          processedSha256: processed?.sha256,
          profile: plan.profile,
          transcriptSha256: transcript?.sha256,
          version: PROCESSOR_VERSION,
        }),
        version: PROCESSOR_VERSION,
      }
    : undefined
  const status = plan.operations.length === 0
    ? 'captured'
    : isTechnicallyReady(plan, quality, warnings) ? 'ready' : 'processed'
  const uploadItems = [original, processed, transcript].filter(Boolean)

  return {
    campaignId: plan.campaignId,
    durationMs: resultMedia.durationMs,
    kind: 'recording-take-processing-draft',
    operations: plan.operations,
    original,
    ...(processed ? { processed } : {}),
    ...(processor ? { processor } : {}),
    profile: plan.profile,
    quality,
    role: plan.role,
    schemaVersion: 1,
    sourceRevision: plan.sourceRevision,
    status,
    takeId: plan.takeId,
    ...(transcript ? { transcript } : {}),
    uploadHandoff: {
      instructions: 'Upload each item through Drive, then use the returned immutable asset IDs with recordings/build-receipt.mjs.',
      items: uploadItems,
      kind: 'drive-upload-handoff',
      schemaVersion: 1,
      state: 'awaiting-drive-asset-ids',
    },
    warnings,
  }
}

async function main() {
  const args = parseArguments(process.argv.slice(2))
  const requestPath = resolve(args.request)
  const request = JSON.parse(await readFile(requestPath, 'utf8'))
  const metadataPath = args.meta ? resolve(args.meta) : undefined
  if (metadataPath)
    await assertOutputMissing(metadataPath)
  const result = await processRecordingTake(request, {
    baseDirectory: dirname(requestPath),
    dryRun: args.dryRun,
    ...(args['out-dir'] ? { outputDirectory: args['out-dir'] } : {}),
  })
  if (args.dryRun) {
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`)
    return
  }
  await mkdir(dirname(metadataPath), { recursive: true })
  await writeFile(metadataPath, `${JSON.stringify(result, null, 2)}\n`)
  process.stdout.write(`${metadataPath}\n`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
    process.exitCode = 1
  })
}
