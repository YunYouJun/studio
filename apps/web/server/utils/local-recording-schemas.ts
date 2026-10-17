import { createHash } from 'node:crypto'
import { z } from 'zod'

const text = (maximum: number) => z.string().min(1).max(maximum).refine(value => value.trim().length > 0)
const roleSchema = z.enum(['author', 'xiaoyun'])
const countSchema = z.object({
  segments: z.number().int().min(0).max(1000),
  characters: z.number().int().min(0).max(1024 * 1024),
  spokenSha256: z.string().regex(/^[a-f\d]{64}$/i),
})

export const localRecordingIdSchema = z.string().regex(/^[a-z\d][a-z\d-]{0,95}$/u)

export const localRecordingExportSchema = z.object({
  title: text(240).optional(),
  sourceRevision: z.number().int().positive(),
  sourceDocumentId: text(160),
  sourceUrl: z.url().max(2048).refine(value => ['http:', 'https:'].includes(new URL(value).protocol)),
  purpose: text(2000).optional(),
  counts: z.object({ author: countSchema, xiaoyun: countSchema }),
  fullReadExactMatch: z.boolean().optional(),
  segments: z.array(z.object({
    id: z.string().regex(/^[a-z\d][a-z\d._-]{0,159}$/u),
    role: roleSchema,
    chapter: text(240),
    title: text(240),
    paragraphs: z.array(text(120000)).min(1).max(100),
    characters: z.number().int().positive().max(1024 * 1024),
    candidate: z.boolean().optional(),
    hint: z.string().max(4000),
    cues: z.array(text(12000)).max(100).optional(),
    longClause: z.boolean().optional(),
    previousContext: z.object({ role: roleSchema, text: text(120000) }).nullable().optional(),
  })).min(1).max(1000),
}).superRefine((value, context) => {
  const ids = new Set<string>()
  value.segments.forEach((segment, index) => {
    if (ids.has(segment.id))
      context.addIssue({ code: 'custom', message: 'Segment IDs must be unique', path: ['segments', index, 'id'] })
    ids.add(segment.id)
    if (segment.characters !== Array.from(segment.paragraphs.join('')).length)
      context.addIssue({ code: 'custom', message: 'Segment character count does not match its text', path: ['segments', index, 'characters'] })
  })
  for (const role of ['author', 'xiaoyun'] as const) {
    const segments = value.segments.filter(segment => segment.role === role)
    const spoken = segments.flatMap(segment => segment.paragraphs).join('')
    const counts = value.counts[role]
    if (counts.segments !== segments.length || counts.characters !== Array.from(spoken).length)
      context.addIssue({ code: 'custom', message: 'Role counts do not match their segments', path: ['counts', role] })
    // Verify the supplied spoken-text fingerprint; never replace it with a new source identity.
    if (counts.spokenSha256.toLowerCase() !== createHash('sha256').update(spoken).digest('hex'))
      context.addIssue({ code: 'custom', message: 'Spoken text does not match its declared fingerprint', path: ['counts', role, 'spokenSha256'] })
  }
})
