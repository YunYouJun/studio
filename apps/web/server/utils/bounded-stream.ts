import { createError } from 'h3'

/** Reads a bounded payload, optionally aborting a stalled request or response body. */
export async function readBoundedStream(stream: ReadableStream<Uint8Array> | null | undefined, maxBytes: number, signal?: AbortSignal): Promise<Uint8Array> {
  if (!stream)
    throw createError({ statusCode: 400, statusMessage: 'A body is required' })
  const reader = stream.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  let abortRead: (reason: unknown) => void = () => {}
  const aborted = new Promise<never>((_resolve, reject) => {
    abortRead = reject
  })
  const onAbort = () => abortRead(signal?.reason ?? new Error('Body reading aborted'))
  signal?.addEventListener('abort', onAbort, { once: true })
  if (signal?.aborted)
    onAbort()
  try {
    while (true) {
      const { value, done } = await (signal ? Promise.race([reader.read(), aborted]) : reader.read())
      if (done)
        break
      size += value.byteLength
      if (size > maxBytes)
        throw createError({ statusCode: 413, statusMessage: 'Payload is too large' })
      chunks.push(value)
    }
  }
  finally {
    signal?.removeEventListener('abort', onAbort)
    await reader.cancel().catch(() => {})
    reader.releaseLock()
  }
  const bytes = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  return bytes
}
