import type { H3Event } from 'h3'
import type { StudioDriveConsumerClient } from './drive-consumer-client'
import { createError, getHeader } from 'h3'
import { useRuntimeConfig } from '#imports'
import { createStudioDriveConsumerClient } from './drive-consumer-client'

/** Resolves the private consumer credential only after Studio has authenticated the delegated user. */
export function getStudioDriveConsumer(event: H3Event, delegatedUserId: string): StudioDriveConsumerClient {
  const config = useRuntimeConfig(event)
  return createStudioDriveConsumerClient({
    apiBase: String(config.studioDriveApiBase || ''),
    bearerToken: String(config.studioDriveConsumerCredential || ''),
    delegatedUserId,
    spaceId: String(config.studioDriveSpaceId || ''),
  })
}

/** Reads the caller-generated replay key without allowing Studio to synthesize unstable retries. */
export function requireStudioDriveIdempotencyKey(event: H3Event): string {
  const value = getHeader(event, 'idempotency-key')
  if (!value || !/^[\w.:-]{16,128}$/u.test(value))
    throw createError({ statusCode: 400, statusMessage: 'A valid Drive idempotency key is required' })
  return value
}
