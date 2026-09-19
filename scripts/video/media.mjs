import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'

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
