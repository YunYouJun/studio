import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { createStudioDocumentSpaceProvider } from './document-space-provider.js'
import {
  STUDIO_DOCS_SPACE_ID,
  STUDIO_NOTES_SPACE_ID,
  StudioDocumentSpaceError,
} from './types.js'

const tempDirs: string[] = []

async function createTempDir(prefix: string): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), prefix))
  tempDirs.push(dir)
  return dir
}

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map(dir => rm(dir, { recursive: true, force: true })))
})

describe('studio document space provider', () => {
  it('supports CRUD, folder bundles, inline cards, optimistic conflicts, and daily notes', async () => {
    const root = await createTempDir('studio-plugin-ds-')
    const notesDir = join(root, '.studio', 'notes')
    const docsDir = join(root, 'docs')
    await mkdir(docsDir, { recursive: true })
    await writeFile(join(docsDir, 'README.md'), '# Studio Docs\n\nWorkflow handbook.\n', 'utf8')

    const provider = createStudioDocumentSpaceProvider({ notesDir, docsDir })
    try {
      const spaces = await provider.listSpaces()
      expect(spaces.map(space => ({ id: space.id, readOnly: space.readOnly }))).toEqual([
        { id: STUDIO_NOTES_SPACE_ID, readOnly: false },
        { id: STUDIO_DOCS_SPACE_ID, readOnly: true },
      ])

      // Gracefully returns [] before notesDir is created on disk.
      expect(await provider.listNodes(STUDIO_NOTES_SPACE_ID, '')).toEqual([])
      expect(await provider.listNodes(STUDIO_DOCS_SPACE_ID, '')).toMatchObject([
        { path: 'README.md', title: 'Studio Docs', kind: 'document' },
      ])

      const created = await provider.createDocument!(STUDIO_NOTES_SPACE_ID, {
        name: 'episode-01',
        kind: 'bundle',
        title: 'Episode 01',
        markdown: '# Episode 01\n\n::card[./script.md "Main Script"]\n',
      })
      expect(created.path).toBe('episode-01/index.md')

      await provider.createDocument!(STUDIO_NOTES_SPACE_ID, {
        parentPath: 'episode-01',
        name: 'script',
        title: 'Main Script',
        markdown: '# Main Script\n\nOpening hook.\n',
      })

      const bundle = await provider.readDocument(STUDIO_NOTES_SPACE_ID, 'episode-01')
      expect(bundle.path).toBe('episode-01/index.md')
      expect(bundle.cards).toMatchObject([
        { path: 'episode-01/script.md', title: 'Main Script', kind: 'document' },
      ])

      const saved = await provider.writeDocument!(STUDIO_NOTES_SPACE_ID, 'episode-01/script.md', {
        markdown: '# Main Script\n\nUpdated hook.\n',
        expectedRevision: bundle.cards[0] ? (await provider.readDocument(STUDIO_NOTES_SPACE_ID, 'episode-01/script.md')).revision : undefined,
      })
      expect(saved.status).toBe('saved')

      const staleConflict = await provider.writeDocument!(STUDIO_NOTES_SPACE_ID, 'episode-01/script.md', {
        markdown: '# Stale\n',
        expectedRevision: '0'.repeat(64),
      })
      expect(staleConflict.status).toBe('conflict')

      const moved = await provider.moveDocument!(STUDIO_NOTES_SPACE_ID, {
        fromPath: 'episode-01/script.md',
        toPath: 'episode-01/final-script.md',
      })
      expect(moved.path).toBe('episode-01/final-script.md')

      const daily = await provider.openOrCreateDailyNote!(STUDIO_NOTES_SPACE_ID, '2026-11-28')
      expect(daily.path).toBe('daily/2026-11-28.md')
      expect(daily.frontmatter.tags).toEqual(['daily', 'studio'])

      await provider.deleteDocument!(STUDIO_NOTES_SPACE_ID, 'daily/2026-11-28.md')
      await expect(provider.readDocument(STUDIO_NOTES_SPACE_ID, 'daily/2026-11-28.md')).rejects.toThrow(StudioDocumentSpaceError)

      await expect(provider.writeDocument!(STUDIO_DOCS_SPACE_ID, 'README.md', { markdown: '# Tamper' }))
        .rejects
        .toMatchObject({ status: 403 })
    }
    finally {
      await provider.close?.()
    }
  })

  it('prevents symlink escapes and resolves allowlisted assets cleanly', async () => {
    const root = await createTempDir('studio-plugin-sec-')
    const notesDir = join(root, 'notes')
    const outsideFile = join(root, 'secret.md')
    await mkdir(notesDir, { recursive: true })
    await writeFile(outsideFile, '# Secret', 'utf8')
    await writeFile(join(notesDir, 'diagram.svg'), '<svg xmlns="http://www.w3.org/2000/svg"></svg>', 'utf8')
    await symlink(outsideFile, join(notesDir, 'escape.md'))

    const provider = createStudioDocumentSpaceProvider({ notesDir, includeDocsSpace: false })
    try {
      const asset = await provider.resolveAsset!(STUDIO_NOTES_SPACE_ID, 'diagram.svg')
      expect('content' in asset && asset.mimeType).toBe('image/svg+xml')

      await expect(provider.readDocument(STUDIO_NOTES_SPACE_ID, '../secret.md')).rejects.toMatchObject({ status: 400 })
      await expect(provider.readDocument(STUDIO_NOTES_SPACE_ID, 'escape.md')).rejects.toMatchObject({ status: 403 })
      await expect(provider.resolveAsset!(STUDIO_NOTES_SPACE_ID, 'notes.exe')).rejects.toMatchObject({ status: 403 })
    }
    finally {
      await provider.close?.()
    }
  })
})
