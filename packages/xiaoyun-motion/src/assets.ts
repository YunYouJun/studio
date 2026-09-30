import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { z } from 'zod'
import { SOURCE_SHA256 } from './constants'

const pathData = z.string().regex(/^[MLCQZHVSATmlcqzhvsat\d\s.,+-]+$/u)
const indices = z.array(z.number().int().min(0).max(16366)).max(16367)
const region = z.strictObject({ mask: pathData, origin: z.string().regex(/^\d+ \d+$/u), closed: pathData, lash: pathData.optional(), indices })
const rigSchema = z.strictObject({
  version: z.literal('xiaoyun-rig/v1'),
  sourceSha256: z.literal(SOURCE_SHA256),
  sourceOpacity: z.literal(0.9960784314),
  sourceScale: z.literal(0.5),
  pivot: z.literal('600 1324'),
  features: z.strictObject({ left: region, right: region, mouth: region }),
  hairOcclusion: z.strictObject({ mask: pathData, indices }),
  hair: z.array(z.strictObject({ name: z.enum(['hair-left', 'hair-right', 'ahoge']), delay: z.number().min(0).max(0.12), gain: z.number().min(0).max(2), geometry: pathData, gradient: z.string().regex(/^x1="\d+" y1="\d+" x2="\d+" y2="\d+"$/u) })).length(3),
})

export const sha256 = (bytes: string | Uint8Array) => createHash('sha256').update(bytes).digest('hex')

export async function loadAssets(root: string) {
  const manifest = JSON.parse(await readFile(join(root, 'manifest.json'), 'utf8')) as { files: Record<string, { sha256: string, bytes: number }> }
  async function checked(name: string) {
    const bytes = await readFile(join(root, name))
    if (bytes.byteLength > 10 * 1024 * 1024 || manifest.files[name]?.sha256 !== sha256(bytes) || manifest.files[name]?.bytes !== bytes.byteLength)
      throw new Error(`Asset integrity check failed: ${name}`)
    return bytes.toString('utf8')
  }
  const source = await checked('yun-flat-v2.svg')
  const rigSource = await checked('rig.json')
  if (sha256(source) !== SOURCE_SHA256)
    throw new Error('Artwork differs from the accepted SVG')
  const rig = rigSchema.parse(JSON.parse(rigSource))
  if (new Set(rig.hair.map(field => field.name)).size !== 3)
    throw new Error('Hair field identifiers must be unique')
  return { source, sourceSha256: sha256(source), rig, rigSha256: sha256(rigSource) }
}
