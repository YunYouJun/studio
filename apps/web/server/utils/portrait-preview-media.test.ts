import { mkdir, mkdtemp, rm, symlink, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  discoverPortraitPreviewMedia,
  getPortraitMediaMimeType,
  parseByteRange,
  PortraitPreviewMediaError,
  resolvePortraitPreviewMediaPath,
} from './portrait-preview-media'

const roots: string[] = []
afterEach(async () => {
  await Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true })))
})

async function createRoot(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), 'studio-portrait-'))
  roots.push(root)
  return root
}

async function writeFixture(root: string, rel: string, content: string, mtimeSeconds: number): Promise<void> {
  const full = join(root, rel)
  await mkdir(dirname(full), { recursive: true })
  await writeFile(full, content)
  await utimes(full, mtimeSeconds, mtimeSeconds)
}

describe('discoverPortraitPreviewMedia', () => {
  it('lists renders and QA media, videos first then newest first', async () => {
    const root = await createRoot()
    await writeFixture(root, '.studio/videos/alpha/renders/old.mp4', 'a', 1_000)
    await writeFixture(root, '.studio/videos/beta/renders/new.webm', 'bb', 3_000)
    await writeFixture(root, '.studio/publish/launch/qa/check.png', 'png', 5_000)
    await writeFixture(root, '.studio/publish/launch/qa/clip.mp4', 'mp4', 2_000)
    await writeFixture(root, '.studio/publish/launch/qa/older.jpg', 'jpg', 500)
    // Not allowlisted / wrong extension / not a direct child.
    await writeFixture(root, '.studio/videos/alpha/renders/notes.txt', 'x', 9_000)
    await writeFixture(root, '.studio/videos/alpha/source/raw.mp4', 'x', 9_000)
    await writeFixture(root, '.studio/publish/launch/qa/clip.mov', 'x', 9_000)
    await writeFixture(root, '.studio/control/x.json', '{}', 9_000)

    const items = await discoverPortraitPreviewMedia(root)
    expect(items.map(item => item.name)).toEqual([
      '.studio/videos/beta/renders/new.webm',
      '.studio/publish/launch/qa/clip.mp4',
      '.studio/videos/alpha/renders/old.mp4',
      '.studio/publish/launch/qa/check.png',
      '.studio/publish/launch/qa/older.jpg',
    ])
    expect(items[0]).toMatchObject({
      category: 'render',
      kind: 'video',
      label: 'beta · new.webm',
      size: 2,
      url: `/api/portrait-preview/stream?path=${encodeURIComponent('.studio/videos/beta/renders/new.webm')}`,
    })
    expect(items[3]).toMatchObject({ category: 'qa', kind: 'image' })
  })

  it('returns an empty list when nothing exists', async () => {
    expect(await discoverPortraitPreviewMedia(await createRoot())).toEqual([])
    expect(await discoverPortraitPreviewMedia('')).toEqual([])
  })
})

describe('resolvePortraitPreviewMediaPath', () => {
  it('resolves allowlisted files inside the repository', async () => {
    const root = await createRoot()
    await writeFixture(root, '.studio/videos/alpha/renders/final.mp4', 'video', 1_000)
    await writeFixture(root, '.studio/publish/launch/qa/frame.webp', 'img', 1_000)
    await expect(resolvePortraitPreviewMediaPath(root, '.studio/videos/alpha/renders/final.mp4'))
      .resolves
      .toMatch(/final\.mp4$/)
    await expect(resolvePortraitPreviewMediaPath(root, '.studio/publish/launch/qa/frame.webp'))
      .resolves
      .toMatch(/frame\.webp$/)
  })

  it('rejects traversal, absolute, null-byte and non-allowlisted paths as forbidden', async () => {
    const root = await createRoot()
    await writeFixture(root, '.studio/control/x.json', '{}', 1_000)
    for (const rel of [
      '',
      '../secret.mp4',
      '.studio/videos/alpha/renders/../../../../secret.mp4',
      '/etc/passwd',
      '.studio/control/x.json',
      '.studio/videos/alpha/renders/a.mp4\0.png',
      '.studio/videos/alpha/renders/notes.txt',
      '.studio/videos/alpha/source/raw.mp4',
      '.studio/publish/launch/qa/clip.mov',
    ]) {
      const error = await resolvePortraitPreviewMediaPath(root, rel).catch((caught: unknown) => caught)
      expect(error, rel).toBeInstanceOf(PortraitPreviewMediaError)
      expect((error as PortraitPreviewMediaError).code, rel).toBe('forbidden')
    }
  })

  it('reports missing allowlisted files as not found', async () => {
    const root = await createRoot()
    const error = await resolvePortraitPreviewMediaPath(root, '.studio/videos/alpha/renders/missing.mp4')
      .catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(PortraitPreviewMediaError)
    expect((error as PortraitPreviewMediaError).code).toBe('not-found')
  })

  it('rejects symlinks that escape the repository or the allowlist', async () => {
    const root = await createRoot()
    const outside = await createRoot()
    await writeFile(join(outside, 'leak.mp4'), 'leak')
    await writeFixture(root, '.studio/control/state.json', '{}', 1_000)
    await mkdir(join(root, '.studio/videos/alpha/renders'), { recursive: true })
    await symlink(join(outside, 'leak.mp4'), join(root, '.studio/videos/alpha/renders/leak.mp4'))
    await symlink(join(root, '.studio/control/state.json'), join(root, '.studio/videos/alpha/renders/state.mp4'))
    for (const rel of ['.studio/videos/alpha/renders/leak.mp4', '.studio/videos/alpha/renders/state.mp4']) {
      const error = await resolvePortraitPreviewMediaPath(root, rel).catch((caught: unknown) => caught)
      expect((error as PortraitPreviewMediaError).code, rel).toBe('forbidden')
    }
  })
})

describe('parseByteRange', () => {
  it('parses start-end, open-ended and suffix ranges', () => {
    expect(parseByteRange(undefined, 100)).toBeUndefined()
    expect(parseByteRange('bytes=0-0', 100)).toEqual({ start: 0, end: 0 })
    expect(parseByteRange('bytes=20-39', 100)).toEqual({ start: 20, end: 39 })
    expect(parseByteRange('bytes=80-', 100)).toEqual({ start: 80, end: 99 })
    expect(parseByteRange('bytes=-30', 100)).toEqual({ start: 70, end: 99 })
    expect(parseByteRange('bytes=-500', 100)).toEqual({ start: 0, end: 99 })
    expect(parseByteRange('bytes=50-199', 100)).toEqual({ start: 50, end: 99 })
  })

  it('throws on invalid or unsatisfiable ranges', () => {
    for (const invalid of ['bytes=-', 'bytes=-0', 'bytes=100-', 'bytes=60-40', 'bytes=0-1,4-8', 'items=0-1', 'bytes=abc'])
      expect(() => parseByteRange(invalid, 100), invalid).toThrow()
    expect(() => parseByteRange('bytes=0-', 0)).toThrow()
  })
})

describe('getPortraitMediaMimeType', () => {
  it('maps supported extensions', () => {
    expect(getPortraitMediaMimeType('a.MP4')).toBe('video/mp4')
    expect(getPortraitMediaMimeType('a.mov')).toBe('video/quicktime')
    expect(getPortraitMediaMimeType('a.jpeg')).toBe('image/jpeg')
    expect(getPortraitMediaMimeType('a.webp')).toBe('image/webp')
    expect(getPortraitMediaMimeType('a.bin')).toBe('application/octet-stream')
  })
})
