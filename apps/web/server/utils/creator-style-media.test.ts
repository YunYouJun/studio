import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { parseCreatorStyleRange, readCreatorStyleMedia } from './creator-style-media'

const roots: string[] = []
afterEach(async () => {
  await Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true })))
})

describe('local style media', () => {
  it('supports seek ranges, suffixes and bounded ends without accepting invalid ranges', () => {
    expect(parseCreatorStyleRange(undefined, 100)).toBeUndefined()
    expect(parseCreatorStyleRange('bytes=20-39', 100)).toEqual({ start: 20, end: 39 })
    expect(parseCreatorStyleRange('bytes=80-', 100)).toEqual({ start: 80, end: 99 })
    expect(parseCreatorStyleRange('bytes=-30', 100)).toEqual({ start: 70, end: 99 })
    expect(parseCreatorStyleRange('bytes=50-199', 100)).toEqual({ start: 50, end: 99 })
    for (const invalid of ['bytes=-', 'bytes=-0', 'bytes=100-', 'bytes=60-40', 'bytes=0-1,4-8'])
      expect(() => parseCreatorStyleRange(invalid, 100)).toThrow()
  })

  it('serves only content whose name matches its hash and rejects changed bytes', async () => {
    const root = await mkdtemp(join(tmpdir(), 'studio-style-'))
    roots.push(root)
    const directory = join(root, '.studio/style-assets')
    await mkdir(directory, { recursive: true })
    const bytes = new Uint8Array([137, 80, 78, 71])
    const name = `${createHash('sha256').update(bytes).digest('hex')}.png`
    await writeFile(join(directory, name), bytes)
    const media = await readCreatorStyleMedia(root, name)
    expect(media.contentType).toBe('image/png')
    expect([...media.bytes]).toEqual([...bytes])
    await writeFile(join(directory, name), 'changed')
    await expect(readCreatorStyleMedia(root, name)).rejects.toThrow('hash mismatch')
  })

  it('rejects traversal and symlinks outside the asset directory', async () => {
    const root = await mkdtemp(join(tmpdir(), 'studio-style-'))
    roots.push(root)
    const directory = join(root, '.studio/style-assets')
    await mkdir(directory, { recursive: true })
    await expect(readCreatorStyleMedia(root, '../private.png')).rejects.toThrow('Unknown')
    const name = `${'a'.repeat(64)}.mp4`
    await writeFile(join(root, 'outside.mp4'), 'private')
    await symlink(join(root, 'outside.mp4'), join(directory, name))
    await expect(readCreatorStyleMedia(root, name)).rejects.toThrow('outside')
  })
})
