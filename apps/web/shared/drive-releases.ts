import { z } from 'zod'

export const projectKey = z.string().regex(/^[a-z0-9][\w-]{0,127}$/i)
const policy = z.object({
  projectId: projectKey,
  keep: z.union([z.literal(1), z.literal(3)]),
  automatic: z.boolean(),
})
export const releaseRequest = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('list') }),
  z.strictObject({ action: z.literal('pause'), projectId: projectKey }),
  policy.extend({ action: z.literal('preview') }).strict(),
  policy.extend({ action: z.literal('apply'), planId: z.string().regex(/^[a-f0-9]{64}$/) }).strict(),
])
export type ReleaseRequest = z.infer<typeof releaseRequest>
export type ReleasePolicy = z.infer<typeof policy>

export interface ReleaseProject extends ReleasePolicy {
  title: string
  folderUrl?: string
  candidate?: string
  synced: string[]
  lastError?: string
  lastSyncedAt?: string
  cleanupPending: number
}

export interface ReleasePlan extends ReleasePolicy {
  candidate: string
  files: { name: string, bytes: number, action: 'upload' | 'update' | 'skip' }[]
  retained: string[]
  expired: string[]
  cleanupPending: number
  planId?: string
  blocked?: string
  completed?: boolean
}
