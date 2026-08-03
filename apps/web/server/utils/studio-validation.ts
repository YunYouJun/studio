import type { ZodType } from 'zod'
import { createError, readBody } from 'h3'

export async function readStudioBody<T>(event: Parameters<typeof readBody>[0], schema: ZodType<T>): Promise<T> {
  const body = await readBody<unknown>(event)
  const result = schema.safeParse(body)

  if (!result.success) {
    throw createError({
      data: result.error.flatten(),
      statusCode: 400,
      statusMessage: 'Studio request is invalid',
    })
  }

  return result.data
}
