import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createReadStream, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'

function parseFrameRate(value) {
  if (!value || typeof value !== 'string')
    return undefined
  const [numerator, denominator = '1'] = value.split('/').map(Number)
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator === 0)
    return undefined
  return Number((numerator / denominator).toFixed(3))
}

function roundTo(value, digits = 2) {
  return Number(value.toFixed(digits))
}

export function parseVolumeDetect(stderr) {
  if (!stderr || typeof stderr !== 'string')
    return {}
  const meanMatch = stderr.match(/mean_volume:\s*(-?\d+(?:\.\d+)?)\s*dB/u)
  const maxMatch = stderr.match(/max_volume:\s*(-?\d+(?:\.\d+)?)\s*dB/u)
  return {
    ...(meanMatch ? { meanVolumeDb: Number(meanMatch[1]) } : {}),
    ...(maxMatch ? { maxVolumeDb: Number(maxMatch[1]) } : {}),
  }
}

export function parseSilenceDetect(stderr) {
  if (!stderr || typeof stderr !== 'string')
    return []
  const intervals = []
  let openStart = null
  for (const line of stderr.split(/\r?\n/u)) {
    const startMatch = line.match(/silence_start:\s*(\d+(?:\.\d+)?)/u)
    if (startMatch) {
      openStart = roundTo(Number(startMatch[1]), 3)
      continue
    }
    const endMatch = line.match(/silence_end:\s*(\d+(?:\.\d+)?)\s*\|\s*silence_duration:\s*(\d+(?:\.\d+)?)/u)
    if (endMatch) {
      const endSec = roundTo(Number(endMatch[1]), 3)
      const durationSec = roundTo(Number(endMatch[2]), 3)
      intervals.push({
        startSec: openStart ?? roundTo(Math.max(0, endSec - durationSec), 3),
        endSec,
        durationSec,
      })
      openStart = null
    }
  }
  if (openStart !== null)
    intervals.push({ startSec: openStart })
  return intervals
}

export function parseBlackDetect(stderr) {
  if (!stderr || typeof stderr !== 'string')
    return []
  const intervals = []
  const pattern = /black_start:(\d+(?:\.\d+)?)\s+black_end:(\d+(?:\.\d+)?)\s+black_duration:(\d+(?:\.\d+)?)/gu
  for (const match of stderr.matchAll(pattern)) {
    intervals.push({
      startSec: roundTo(Number(match[1]), 3),
      endSec: roundTo(Number(match[2]), 3),
      durationSec: roundTo(Number(match[3]), 3),
    })
  }
  return intervals
}

export function evaluateMediaQc({
  allowSilent = false,
  audioStreamCount = 1,
  volume = {},
  silences = [],
  blackFrames = [],
}) {
  const warnings = []
  const skipAudio = allowSilent || audioStreamCount === 0

  if (!skipAudio) {
    if (typeof volume.maxVolumeDb === 'number' && volume.maxVolumeDb >= -0.1)
      warnings.push(`Audio peak ${volume.maxVolumeDb} dB is >= -0.1 dB (clipping risk)`)
    if (typeof volume.meanVolumeDb === 'number' && volume.meanVolumeDb <= -40)
      warnings.push(`Audio mean volume ${volume.meanVolumeDb} dB is <= -40 dB (very quiet or near-silent)`)
    if (silences.length > 0)
      warnings.push(`Detected ${silences.length} silence interval(s) >= 2.0s`)
  }

  if (blackFrames.length > 0)
    warnings.push(`Detected ${blackFrames.length} black frame interval(s) >= 0.5s`)

  return {
    status: warnings.length > 0 ? 'warn' : 'pass',
    warnings,
    audio: skipAudio
      ? { skipped: true }
      : {
          ...volume,
          silenceCount: silences.length,
          silences,
        },
    blackFrames,
  }
}

export function inspectMediaQualityWithFfmpeg(path, options = {}) {
  const {
    allowSilent = false,
    audioStreamCount = 1,
    durationMs,
    contactSheetPath,
    cols = 3,
    rows = 2,
  } = options

  const skipAudio = allowSilent || audioStreamCount === 0
  const args = [
    '-hide_banner',
    '-nostats',
    '-i',
    path,
    '-vf',
    'blackdetect=d=0.5:pix_th=0.10',
  ]
  if (skipAudio)
    args.push('-an')
  else
    args.push('-af', 'volumedetect,silencedetect=n=-50dB:d=2.0')
  args.push('-f', 'null', '-')

  const result = spawnSync('ffmpeg', args, { encoding: 'utf8' })
  if (result.error)
    throw new Error(`ffmpeg QC failed: ${result.error.message}`)
  if (result.status !== 0)
    throw new Error(`ffmpeg QC failed for ${path}: ${result.stderr.trim() || `exit ${result.status}`}`)

  const qc = evaluateMediaQc({
    allowSilent,
    audioStreamCount,
    volume: skipAudio ? {} : parseVolumeDetect(result.stderr),
    silences: skipAudio ? [] : parseSilenceDetect(result.stderr),
    blackFrames: parseBlackDetect(result.stderr),
  })

  if (contactSheetPath) {
    const totalFrames = cols * rows
    const durationSec = Math.max((durationMs ?? 6000) / 1000, 0.5)
    const sampleFps = Math.max(totalFrames / durationSec, 0.01)
    mkdirSync(dirname(contactSheetPath), { recursive: true })
    const sheetResult = spawnSync('ffmpeg', [
      '-hide_banner',
      '-v',
      'error',
      '-y',
      '-i',
      path,
      '-vf',
      `fps=${sampleFps.toFixed(4)},scale=480:-2,tile=${cols}x${rows}`,
      '-frames:v',
      '1',
      contactSheetPath,
    ], { encoding: 'utf8' })
    if (sheetResult.error)
      throw new Error(`ffmpeg contact sheet failed: ${sheetResult.error.message}`)
    if (sheetResult.status !== 0)
      throw new Error(`ffmpeg contact sheet failed for ${path}: ${sheetResult.stderr.trim() || `exit ${sheetResult.status}`}`)
    qc.contactSheetPath = contactSheetPath
  }

  return qc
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

export async function sha256File(path) {
  const hash = createHash('sha256')
  await new Promise((resolvePromise, rejectPromise) => {
    const stream = createReadStream(path)
    stream.on('data', chunk => hash.update(chunk))
    stream.on('error', rejectPromise)
    stream.on('end', resolvePromise)
  })
  return hash.digest('hex')
}
