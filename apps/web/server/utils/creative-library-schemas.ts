import { z } from 'zod'
import { CREATIVE_STAGES } from '../../shared/creative-library'

const optionalHttpsUrl = z.string().max(2048).refine((value) => {
  if (!value)
    return true
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && !url.username && !url.password
  }
  catch { return false }
}, '请使用 HTTPS 链接')

export const creativeFieldsSchema = z.object({
  id: z.string().uuid(),
  title: z.string().trim().min(1).max(200),
  description: z.string().max(8000),
  url: optionalHttpsUrl,
  projectId: z.union([z.string().uuid(), z.literal('')]),
  stage: z.enum(CREATIVE_STAGES),
  targetDate: z.string().refine((value) => {
    if (!value)
      return true
    const date = new Date(`${value}T00:00:00Z`)
    return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
  }, '日期应为 YYYY-MM-DD'),
  campaignId: z.string().max(200).regex(/^[\w-]*$/),
}).strict()

export const creativeSaveSchema = z.object({
  kind: z.enum(['projects', 'topics']),
  fields: creativeFieldsSchema,
  recordId: z.string().regex(/^rec[a-z0-9]+$/i).optional(),
  expectedVersion: z.string().regex(/^[a-f0-9]{64}$/).optional(),
}).strict().refine(input => Boolean(input.recordId) === Boolean(input.expectedVersion), '编辑必须提供读取版本')
