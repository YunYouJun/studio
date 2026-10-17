import { createHash } from 'node:crypto'
import { readFile, realpath, stat } from 'node:fs/promises'
import { join, relative, sep } from 'node:path'

export async function readCreatorStyleMedia(repositoryRoot: string, name: string) {
  const match = name.match(/^([a-f0-9]{64})\.(png|mp4)$/u)
  if (!match)
    throw new Error('Unknown style media')
  const root = await realpath(join(repositoryRoot, '.studio/style-assets'))
  const path = await realpath(join(root, name))
  const within = relative(root, path)
  if (!within || within === '..' || within.startsWith(`..${sep}`))
    throw new Error('Style media is outside its directory')
  const info = await stat(path)
  if (!info.isFile() || info.size > 32 * 1024 * 1024)
    throw new Error('Invalid style media size')
  const bytes = await readFile(path)
  if (createHash('sha256').update(bytes).digest('hex') !== match[1])
    throw new Error('Style media hash mismatch')
  return { bytes, contentType: match[2] === 'png' ? 'image/png' : 'video/mp4' }
}

export function parseCreatorStyleRange(header: string | undefined, length: number) {
  if (!header)
    return undefined
  const match = header.match(/^bytes=(\d*)-(\d*)$/u)
  if (!match || (!match[1] && !match[2]) || length === 0)
    throw new Error('Invalid byte range')
  const start = match[1] ? Number(match[1]) : Math.max(0, length - Number(match[2]))
  const end = match[1] && match[2] ? Math.min(Number(match[2]), length - 1) : length - 1
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start > end || start >= length)
    throw new Error('Unsatisfiable byte range')
  return { start, end }
}
