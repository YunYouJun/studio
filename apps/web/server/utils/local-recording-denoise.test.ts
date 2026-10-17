import { Buffer } from 'node:buffer'
import { createHash } from 'node:crypto'
import { access, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { RECORDING_DENOISE_MAX_BYTES } from '../../shared/recording-audio-processing'
import { denoiseLocalRecording } from './local-recording-denoise'

const execution = vi.hoisted(() => ({ call: vi.fn(), error: undefined as (Error & { code?: string, killed?: boolean }) | undefined, seconds: 1 }))
vi.mock('node:child_process', () => ({ execFile: execution.call }))

function wav(seconds: number, bits = 16) {
  const size = Math.round(seconds * 48000) * (bits / 8)
  const bytes = Buffer.alloc(44 + size)
  bytes.write('RIFF')
  bytes.writeUInt32LE(36 + size, 4)
  bytes.write('WAVEfmt ', 8)
  bytes.writeUInt32LE(16, 16)
  bytes.writeUInt16LE(bits === 32 ? 3 : 1, 20)
  bytes.writeUInt16LE(1, 22)
  bytes.writeUInt32LE(48000, 24)
  bytes.writeUInt32LE(48000 * (bits / 8), 28)
  bytes.writeUInt16LE(bits / 8, 32)
  bytes.writeUInt16LE(bits, 34)
  bytes.write('data', 36)
  bytes.writeUInt32LE(size, 40)
  return bytes
}

function stream(bytes = new Uint8Array([1, 2, 3])) {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(bytes)
      controller.close()
    },
  })
}

beforeEach(() => {
  execution.error = undefined
  execution.seconds = 1
  execution.call.mockReset()
  execution.call.mockImplementation((_command: string, args: string[], _options: unknown, callback: (error: Error | null, stdout?: string) => void) => {
    if (execution.error) {
      callback(execution.error)
      return
    }
    const output = args.at(-1)!
    void writeFile(output, wav(execution.seconds, output.endsWith('decoded.wav') ? 32 : 24)).then(() => callback(null, ''), error => callback(error))
  })
})
afterEach(() => vi.restoreAllMocks())

describe('bounded local audio denoise', () => {
  it('decodes container duration independently, preserves input bytes and emits a hashed WAV preview', async () => {
    const original = new Uint8Array([1, 2, 3, 4])
    const result = await denoiseLocalRecording(stream(original), 'audio/webm;codecs=opus')
    expect(result).toMatchObject({ durationMs: 1000, recipe: 'light-denoise-v1' })
    expect(result.originalSha256).toBe(createHash('sha256').update(original).digest('hex'))
    expect(result.processedSha256).toBe(createHash('sha256').update(result.bytes).digest('hex'))
    expect([...original]).toEqual([1, 2, 3, 4])
    const [command, decode, options] = execution.call.mock.calls[0]!
    expect(command).toBe('ffmpeg')
    expect(options).toMatchObject({ timeout: 60000, killSignal: 'SIGKILL', maxBuffer: 1024 * 1024 })
    expect(decode).toEqual(expect.arrayContaining(['-protocol_whitelist', 'file,pipe', '-f', 'matroska', '-t', '601', 'pcm_f32le']))
    const process = execution.call.mock.calls[1]![1] as string[]
    expect(process).toContain('highpass=f=70,afftdn=nr=8:nf=-45:gs=4')
    expect(process.join(' ')).not.toMatch(/loudnorm|dynaudnorm/u)
    expect(process).not.toContain('-t')
    expect(process).toContain('pcm_s24le')
    await expect(access(dirname(decode.at(-1)!))).rejects.toThrow()
  })

  it('limits bytes as they arrive even without Content-Length', async () => {
    let canceled = false
    const input = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array(RECORDING_DENOISE_MAX_BYTES))
        controller.enqueue(new Uint8Array(1))
      },
      cancel() { canceled = true },
    })
    await expect(denoiseLocalRecording(input, 'audio/wav')).rejects.toMatchObject({ statusCode: 413, message: expect.stringContaining('32 MiB') })
    expect(canceled).toBe(true)
    expect(execution.call).not.toHaveBeenCalled()
  })

  it('rejects decoded audio over ten minutes instead of returning a truncated preview', async () => {
    execution.seconds = 601
    await expect(denoiseLocalRecording(stream(), 'audio/wav')).rejects.toMatchObject({ statusCode: 413, message: expect.stringContaining('10 分钟') })
    expect(execution.call).toHaveBeenCalledTimes(1)
    await expect(access(dirname(execution.call.mock.calls[0]![1].at(-1)!))).rejects.toThrow()
  })

  it('rejects unsupported formats and empty audio', async () => {
    await expect(denoiseLocalRecording(stream(), 'application/x-mpegURL')).rejects.toMatchObject({ statusCode: 415 })
    await expect(denoiseLocalRecording(stream(new Uint8Array()), 'audio/wav')).rejects.toMatchObject({ statusCode: 400 })
    expect(execution.call).not.toHaveBeenCalled()
  })

  it.each([
    { code: 'ENOENT', statusCode: 503 },
    { killed: true, statusCode: 504 },
    { code: '1', statusCode: 400 },
  ])('sanitizes tool failures and releases its slot: $statusCode', async ({ statusCode, ...details }) => {
    execution.error = Object.assign(new Error('stderr: secret /private/path'), details)
    await expect(denoiseLocalRecording(stream(), 'audio/wav')).rejects.toMatchObject({ statusCode, message: expect.not.stringContaining('/private/path') })
    await expect(access(dirname(execution.call.mock.calls[0]![1].at(-1)!))).rejects.toThrow()
    execution.error = undefined
    await expect(denoiseLocalRecording(stream(), 'audio/wav')).resolves.toMatchObject({ durationMs: 1000 })
  })

  it('runs one job at a time, including while accepting its body', async () => {
    let controller!: ReadableStreamDefaultController<Uint8Array>
    const input = new ReadableStream<Uint8Array>({
      start(value) { controller = value },
    })
    const first = denoiseLocalRecording(input, 'audio/wav')
    await expect(denoiseLocalRecording(stream(), 'audio/wav')).rejects.toMatchObject({ statusCode: 409 })
    controller.enqueue(new Uint8Array([1]))
    controller.close()
    await first
    await expect(denoiseLocalRecording(stream(), 'audio/wav')).resolves.toMatchObject({ durationMs: 1000 })
  })

  it('cancels a stalled body after its deadline and releases the processing slot', async () => {
    vi.useFakeTimers()
    let canceled = false
    const input = new ReadableStream<Uint8Array>({
      cancel() { canceled = true },
    })
    const result = denoiseLocalRecording(input, 'audio/wav')
    const rejected = expect(result).rejects.toMatchObject({ statusCode: 408 })
    await vi.advanceTimersByTimeAsync(30_000)
    await rejected
    vi.useRealTimers()
    expect(canceled).toBe(true)
    expect(input.locked).toBe(false)
    await expect(denoiseLocalRecording(stream(), 'audio/wav')).resolves.toMatchObject({ durationMs: 1000 })
  })
})
