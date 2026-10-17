import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { listLocalRecordingExports, readLocalRecordingExport } from './local-recordings'

const roots: string[] = []
afterEach(async () => {
  await Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true })))
})

function fixture() {
  const segments = [
    { id: 'author-1', role: 'author', chapter: '开场', title: '问候', paragraphs: [' 你好👋 '], characters: 5, hint: '停半拍', candidate: false },
    { id: 'xiaoyun-1', role: 'xiaoyun', chapter: '开场', title: '回应', paragraphs: ['欢迎。'], characters: 3, hint: '', candidate: true },
  ]
  return {
    sourceRevision: 687,
    sourceDocumentId: 'document-1',
    sourceUrl: 'https://example.com/master',
    purpose: 'Read-only export',
    fullReadExactMatch: true,
    counts: {
      author: { segments: 1, characters: 5, spokenSha256: createHash('sha256').update(segments[0]!.paragraphs.join('')).digest('hex').toUpperCase() },
      xiaoyun: { segments: 1, characters: 3, spokenSha256: createHash('sha256').update(segments[1]!.paragraphs.join('')).digest('hex') },
    },
    segments,
  }
}

async function repository() {
  const root = await mkdtemp(join(tmpdir(), 'studio-local-recordings-'))
  roots.push(root)
  await mkdir(join(root, '.studio/videos'), { recursive: true })
  return root
}

async function writeExport(root: string, id: string, data: unknown = fixture()) {
  const directory = join(root, '.studio/videos', id)
  await mkdir(directory, { recursive: true })
  await writeFile(join(directory, 'teleprompter-data.json'), typeof data === 'string' ? data : JSON.stringify(data))
}

describe('read-only local recording exports', () => {
  it('lists only direct exports and preserves validated source text and fingerprints', async () => {
    const root = await repository()
    const data = fixture()
    await writeExport(root, 'valid-export', data)
    await mkdir(join(root, '.studio/videos/empty'), { recursive: true })
    await mkdir(join(root, '.studio/videos/nested/deeper'), { recursive: true })
    await writeFile(join(root, '.studio/videos/nested/deeper/teleprompter-data.json'), JSON.stringify(data))
    expect(await readLocalRecordingExport(root, 'valid-export')).toEqual(data)
    const result = await listLocalRecordingExports(root)
    expect(result.warnings).toEqual([])
    expect(result.exports).toEqual([{
      id: 'valid-export',
      label: 'valid-export',
      sourceRevision: 687,
      sourceUrl: data.sourceUrl,
      counts: { author: 1, xiaoyun: 1, candidates: 1 },
      updatedAt: expect.any(String),
    }])
    expect(JSON.stringify(result)).not.toContain(root)
  })

  it.each(['../private', 'nested/deeper', '%2e%2e', '', 'a'.repeat(97)])('rejects invalid ID %s before reading files', async (id) => {
    await expect(readLocalRecordingExport(await repository(), id)).rejects.toMatchObject({ statusCode: 400 })
  })

  it('returns 404 for absent exports and an empty list for an absent export root', async () => {
    const root = await repository()
    await expect(readLocalRecordingExport(root, 'missing')).rejects.toMatchObject({ statusCode: 404 })
    await rm(join(root, '.studio/videos'), { recursive: true })
    expect(await listLocalRecordingExports(root)).toEqual({ exports: [], warnings: [] })
  })

  it('rejects a symlinked file, directory or export root escaping the allowed directory', async () => {
    const root = await repository()
    const outside = join(root, 'private')
    await mkdir(outside)
    await writeFile(join(outside, 'teleprompter-data.json'), JSON.stringify(fixture()))
    await symlink(outside, join(root, '.studio/videos/escape-directory'))
    await mkdir(join(root, '.studio/videos/escape-file'))
    await symlink(join(outside, 'teleprompter-data.json'), join(root, '.studio/videos/escape-file/teleprompter-data.json'))
    for (const id of ['escape-directory', 'escape-file'])
      await expect(readLocalRecordingExport(root, id)).rejects.toMatchObject({ statusCode: 400 })
    const list = await listLocalRecordingExports(root)
    expect(list.exports).toEqual([])
    expect(list.warnings).toHaveLength(2)
    expect(JSON.stringify(list)).not.toContain(outside)
    await rm(join(root, '.studio/videos'), { recursive: true })
    await symlink(outside, join(root, '.studio/videos'))
    await expect(readLocalRecordingExport(root, 'anything')).rejects.toMatchObject({ statusCode: 400 })
    expect((await listLocalRecordingExports(root)).warnings[0]?.code).toBe('unavailable')
  })

  it('rejects oversized or malformed files and reports safe listing warnings', async () => {
    const root = await repository()
    await writeExport(root, 'too-big', ' '.repeat(1024 * 1024 + 1))
    await writeExport(root, 'bad-json', '{')
    await writeExport(root, 'valid-export')
    for (const id of ['too-big', 'bad-json'])
      await expect(readLocalRecordingExport(root, id)).rejects.toMatchObject({ statusCode: 400 })
    const result = await listLocalRecordingExports(root)
    expect(result.exports).toHaveLength(1)
    expect(result.warnings.map(warning => warning.id).sort()).toEqual(['bad-json', 'too-big'])
    expect(JSON.stringify(result)).not.toContain(root)
  })

  it.each(['revision', 'url', 'duplicate-id', 'role', 'paragraphs', 'count', 'hash', 'characters'])('rejects invalid semantic metadata: %s', async (kind) => {
    const root = await repository()
    const data = fixture()
    if (kind === 'revision')
      data.sourceRevision = 0
    if (kind === 'url')
      data.sourceUrl = 'javascript:alert(1)'
    if (kind === 'duplicate-id')
      data.segments[1]!.id = data.segments[0]!.id
    if (kind === 'role')
      data.segments[0]!.role = 'other'
    if (kind === 'paragraphs')
      data.segments[0]!.paragraphs = []
    if (kind === 'count')
      data.counts.author.segments = 2
    if (kind === 'hash')
      data.counts.author.spokenSha256 = 'a'.repeat(64)
    if (kind === 'characters')
      data.segments[0]!.characters = 123
    await writeExport(root, 'invalid', data)
    await expect(readLocalRecordingExport(root, 'invalid')).rejects.toMatchObject({ statusCode: 400 })
  })
})
