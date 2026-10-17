import type { z } from 'zod'
import type { creatorStyleSchema } from './creator-style-schema'

export type CreatorStyle = z.infer<typeof creatorStyleSchema>
export type CreatorStyleSample = CreatorStyle['x-video']['samples'][number]
export type CreatorStyleExpressions = NonNullable<CreatorStyle['x-video']['expressions']>
