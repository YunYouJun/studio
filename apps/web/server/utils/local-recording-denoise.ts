import { Buffer } from 'node:buffer'
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtemp, open, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { createError } from 'h3'
import { RECORDING_DENOISE_MAX_BYTES, RECORDING_DENOISE_MAX_DURATION_MS, RECORDING_DENOISE_RECIPE } from '../../shared/recording-audio-processing'
import { readBoundedStream } from './bounded-stream'

const execFileAsync = promisify(execFile)
const demuxers: Record<string, string> = {
  'audio/webm': 'matroska',
  'audio/mp4': 'mov',
  'audio/x-m4a': 'mov',
  'audio/ogg': 'ogg',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/mpeg': 'mp3',
  'audio/aac': 'aac',
  'audio/flac': 'flac',
}
let processing = false

function failure(statusCode: number, message: string) {
  return createError({ statusCode, message })
}

async function ffmpeg(args: string[]): Promise<void> {
  try {
    await execFileAsync('ffmpeg', ['-nostdin', '-hide_banner', '-loglevel', 'error', '-n', '-threads', '1', '-filter_threads', '1', '-protocol_whitelist', 'file,pipe', ...args], {
      timeout: 60_000,
      killSignal: 'SIGKILL',
      maxBuffer: 1024 * 1024,
    })
  }
  catch (cause) {
    const error = cause as NodeJS.ErrnoException & { killed?: boolean, signal?: string }
    if (error.code === 'ENOENT')
      throw failure(503, '本机尚未安装 FFmpeg，暂时无法生成降噪版。原件仍可下载。')
    if (error.killed || error.signal === 'SIGKILL' || error.code === 'ETIMEDOUT')
      throw failure(504, '降噪处理超时，请尝试更短的片段。原件没有改变。')
    throw failure(400, '无法解码或处理这份音频，请先试听原件；中断恢复片段可能不完整。')
  }
}

/** Read the decoded PCM frame count instead of trusting a browser WebM duration tag. */
async function pcmDuration(path: string): Promise<number> {
  const file = await open(path, 'r')
  try {
    const info = await file.stat()
    const header = Buffer.alloc(Math.min(65536, info.size))
    await file.read(header, 0, header.length, 0)
    if (header.toString('ascii', 0, 4) !== 'RIFF' || header.toString('ascii', 8, 12) !== 'WAVE')
      throw failure(400, '解码后的音频无效，原件没有改变。')
    let formatValid = false
    for (let offset = 12; offset + 8 <= header.length;) {
      const name = header.toString('ascii', offset, offset + 4)
      const size = header.readUInt32LE(offset + 4)
      const start = offset + 8
      if (name === 'fmt ' && size >= 16 && start + 16 <= header.length) {
        const format = header.readUInt16LE(start)
        const isFloat = format === 3 || (format === 65534 && size >= 40 && start + 40 <= header.length
          && header.subarray(start + 24, start + 40).equals(Buffer.from('0300000000001000800000aa00389b71', 'hex')))
        formatValid = isFloat && header.readUInt16LE(start + 2) === 1
          && header.readUInt32LE(start + 4) === 48000 && header.readUInt16LE(start + 12) === 4 && header.readUInt16LE(start + 14) === 32
      }
      if (name === 'data') {
        if (!formatValid || !size || size % 4 || start + size !== info.size)
          throw failure(400, '解码后的音频不完整，原件没有改变。')
        return size / (48000 * 4) * 1000
      }
      offset = start + size + (size % 2)
    }
    throw failure(400, '未找到有效音轨，原件没有改变。')
  }
  finally { await file.close() }
}

/** Local preview only: no Campaign, Drive, durable source or approval state is changed. */
export async function denoiseLocalRecording(stream: ReadableStream<Uint8Array> | null | undefined, contentType: string | undefined) {
  const mimeType = contentType?.split(';')[0]?.trim().toLowerCase() ?? ''
  const demuxer = Object.hasOwn(demuxers, mimeType) ? demuxers[mimeType] : undefined
  if (!demuxer)
    throw failure(415, '暂不支持此音频格式，请使用浏览器录音或 WAV、MP3、M4A、OGG、FLAC 文件。')
  if (processing)
    throw failure(409, '另一份录音正在处理，请稍后重试。')
  processing = true
  let directory: string | undefined
  try {
    let original: Uint8Array
    const bodyController = new AbortController()
    const bodyDeadline = setTimeout(() => bodyController.abort(), 30_000)
    try {
      original = await readBoundedStream(stream, RECORDING_DENOISE_MAX_BYTES, bodyController.signal)
    }
    catch (cause) {
      if (bodyController.signal.aborted)
        throw failure(408, '读取音频超时，请检查本机连接后重试。原件没有改变。')
      if (cause && typeof cause === 'object' && 'statusCode' in cause && cause.statusCode === 413)
        throw failure(413, '音频超过 32 MiB，请使用更短的录音。')
      throw failure(400, '无法读取音频，请重试。原件没有改变。')
    }
    finally { clearTimeout(bodyDeadline) }
    if (!original.length)
      throw failure(400, '录音为空，无法生成降噪版。')
    directory = await mkdtemp(join(tmpdir(), 'studio-audio-preview-'))
    const input = join(directory, 'input.audio')
    const decoded = join(directory, 'decoded.wav')
    const output = join(directory, 'light-denoise.wav')
    await writeFile(input, original, { flag: 'wx', mode: 0o600 })
    // One extra second detects oversized audio; no truncated derivative is returned.
    await ffmpeg(['-f', demuxer, '-i', input, '-map', '0:a:0', '-vn', '-sn', '-dn', '-map_metadata', '-1', '-t', String(RECORDING_DENOISE_MAX_DURATION_MS / 1000 + 1), '-ac', '1', '-ar', '48000', '-c:a', 'pcm_f32le', '-f', 'wav', decoded])
    const durationMs = await pcmDuration(decoded)
    if (durationMs > RECORDING_DENOISE_MAX_DURATION_MS)
      throw failure(413, '音频超过 10 分钟，请按段处理。不会返回截断的降噪版。')
    await ffmpeg(['-f', 'wav', '-i', decoded, '-map', '0:a:0', '-map_metadata', '-1', '-af', 'highpass=f=70,afftdn=nr=8:nf=-45:gs=4', '-ac', '1', '-ar', '48000', '-c:a', 'pcm_s24le', '-f', 'wav', output])
    const outputInfo = await stat(output)
    if (outputInfo.size > RECORDING_DENOISE_MAX_DURATION_MS / 1000 * 48000 * 3 + 65536)
      throw failure(400, '降噪输出大小异常，请改用更短的片段。')
    const bytes = await readFile(output)
    return {
      bytes,
      originalSha256: createHash('sha256').update(original).digest('hex'),
      processedSha256: createHash('sha256').update(bytes).digest('hex'),
      durationMs: Math.round(durationMs),
      recipe: RECORDING_DENOISE_RECIPE,
    }
  }
  catch (cause) {
    if (cause && typeof cause === 'object' && 'statusCode' in cause)
      throw cause
    throw failure(500, '本机音频处理未完成，请重试。原件没有改变。')
  }
  finally {
    if (directory)
      await rm(directory, { recursive: true, force: true }).catch(() => {})
    processing = false
  }
}
