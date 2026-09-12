import { createError } from 'h3'

/** Reads a small text payload without buffering unbounded request or response bodies. */
export async function readBoundedStream(stream: ReadableStream<Uint8Array> | null | undefined, maxBytes: number): Promise<Uint8Array> {
  if (!stream)
    throw createError({ statusCode: 400, statusMessage: 'A body is required' })
  const reader = stream.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done)
        break
      size += value.byteLength
      if (size > maxBytes)
        throw createError({ statusCode: 413, statusMessage: 'Payload is too large' })
      chunks.push(value)
    }
  }
  finally {
    await reader.cancel()
  }
  const bytes = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  return bytes
}
