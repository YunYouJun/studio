import { z } from 'zod'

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
