import { z } from 'zod'

// Only the built-in Drive tool's single boolean confirmation can be accepted here.
export const driveConfirmationSchema = z.object({
  serverName: z.literal('studio_drive'),
  mode: z.literal('form'),
  message: z.string().startsWith('Google Drive · '),
  requestedSchema: z.object({
    type: z.literal('object'),
    properties: z.strictObject({ confirmSync: z.object({ type: z.literal('boolean') }) }),
    required: z.tuple([z.literal('confirmSync')]),
  }),
})

export const localCodexTurnSchema = z.object({
  instruction: z.string().trim().min(1).max(4000),
})

export const localCodexResponseSchema = z.object({
  answers: z.record(z.string(), z.array(z.string().trim().min(1).max(1000)).min(1).max(5)).optional(),
  decision: z.enum(['accept', 'cancel', 'decline']).optional(),
  requestId: z.union([z.number().int().nonnegative(), z.string().trim().min(1).max(160)]),
}).refine(value => value.answers || value.decision, {
  message: 'A decision or answers are required',
})
