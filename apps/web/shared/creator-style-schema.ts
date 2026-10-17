import { z } from 'zod'

const color = z.string().regex(/^#[\da-f]{6}$/iu)
const text = z.string().trim().min(1)
const httpsUrl = z.url().refine(value => value.startsWith('https://'))
const mediaUrl = z.union([httpsUrl, z.string().regex(/^\/api\/style-media\/[a-f0-9]{64}\.(?:png|mp4)$/u)])
const sampleStatus = z.enum(['candidate', 'unverified', 'ready-for-review', 'adopted'])
const characterAsset = z.object({ url: mediaUrl, sourceUrl: httpsUrl, description: text, alt: text, presentation: z.enum(['reference', 'chibi']), sha256: z.string().regex(/^[a-f0-9]{64}$/u).optional() })

export const creatorStyleSchema = z.object({
  'version': z.literal('studio-video-style/v1'),
  'name': text,
  'description': text,
  'colors': z.object({ canvas: color, surface: color, primary: color, ink: color, muted: color, line: color }),
  'typography': z.object({ fontFamily: text }),
  'x-video': z.object({
    revision: text,
    status: z.enum(['draft', 'baseline']),
    direction: text,
    directionConfirmedAt: z.iso.date(),
    directionEvidence: text,
    canvas: z.object({ width: z.number().int().positive(), height: z.number().int().positive() }),
    staticStatus: sampleStatus,
    motionStatus: sampleStatus,
    visualAdoption: z.object({
      confirmedAt: z.iso.date(),
      scope: text,
      evidence: text,
      referenceMotionSha256: z.string().regex(/^[a-f0-9]{64}$/u),
    }).optional(),
    character: characterAsset.extend({
      previous: characterAsset.optional(),
      adoption: z.object({
        status: z.literal('adopted'),
        confirmedAt: z.iso.date(),
        scope: text,
        evidence: text,
      }).optional(),
    }),
    expressions: z.object({
      status: sampleStatus,
      description: text,
      assets: z.array(z.object({
        id: text,
        label: text,
        url: mediaUrl,
        sha256: z.string().regex(/^[a-f0-9]{64}$/u),
        alt: text,
        note: text,
        status: sampleStatus,
      })).min(1),
    }).optional(),
    motion: z.object({
      url: mediaUrl,
      sha256: z.string().regex(/^[a-f0-9]{64}$/u),
      durationSeconds: z.number().positive(),
      fps: z.number().int().positive(),
      description: text,
      audio: z.literal('silent'),
      rules: z.array(z.object({ title: text, detail: text })).min(1),
    }).optional(),
    samples: z.array(z.object({
      id: text,
      label: text,
      eyebrow: text,
      title: text,
      body: text,
      note: text,
      character: z.boolean(),
    })).min(1),
  }),
})
