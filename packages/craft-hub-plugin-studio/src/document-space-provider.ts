import type { Buffer } from 'node:buffer'
import type { FSWatcher } from 'node:fs'
import type {
  DocumentAssetResult,
  DocumentBreadcrumb,
  DocumentCard,
  DocumentCreateInput,
  DocumentMoveInput,
  DocumentNode,
  DocumentNodeKind,
  DocumentRecord,
  DocumentSpace,
  DocumentSpaceChangeEvent,
  DocumentSpaceProvider,
  DocumentWriteInput,
  DocumentWriteResult,
  StudioPluginOptions,
} from './types.js'
import { createHash, randomUUID } from 'node:crypto'
import { watch } from 'node:fs'
import { access, lstat, mkdir, readdir, readFile, realpath, rename, rm, stat, writeFile } from 'node:fs/promises'
import { basename, dirname, extname, isAbsolute, join, posix, relative, resolve, sep } from 'node:path'
import {
  computeDocumentRevision,
  extractDocumentMetadata,
  extractInlineCardReferences,
  serializeMarkdownDocument,
} from './frontmatter.js'
import {
  defaultProcessEnv,
  STUDIO_DOCS_SPACE_ID,
  STUDIO_DOCUMENT_PROVIDER_ID,
  STUDIO_NOTES_SPACE_ID,
  StudioDocumentSpaceError,
} from './types.js'

const FORBIDDEN_SEGMENTS = new Set(['.git', 'node_modules'])
const BUNDLE_ENTRY_NAMES = ['index.md', 'brief.md', 'README.md', 'readme.md'] as const

const ASSET_MIME_TYPES: Record<string, string> = {
  '.avif': 'image/avif',
  '.gif': 'image/gif',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.m4a': 'audio/mp4',
  '.mov': 'video/quicktime',
  '.mp3': 'audio/mpeg',
  '.mp4': 'video/mp4',
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.wav': 'audio/wav',
  '.webm': 'video/webm',
  '.webp': 'image/webp',
}

interface SpaceDefinition {
  id: string
  title: string
  description: string
  icon: string
  rootPath: string
  readOnly: boolean
  createRootIfMissing: boolean
}

function hasControlCharacter(value: string): boolean {
  for (let index = 0; index < value.length; index++) {
    const code = value.charCodeAt(index)
    if (code < 32 || code === 127)
      return true
  }
  return false
}

/** Normalize a space-relative path while rejecting traversal and forbidden segments. */
export function normalizeSpacePath(input: string, options: { allowEmpty?: boolean } = {}): string {
  const allowEmpty = options.allowEmpty ?? false
  if (typeof input !== 'string')
    throw new StudioDocumentSpaceError(400, 'Document path must be a string')
  if (hasControlCharacter(input))
    throw new StudioDocumentSpaceError(400, 'Document path contains invalid control characters')

  const unixPath = input.replaceAll('\\', '/')
  if (unixPath.startsWith('/') || /^[A-Z]:/i.test(unixPath))
    throw new StudioDocumentSpaceError(400, 'Document path must be relative to the space root')

  const trimmed = unixPath.replace(/\/+$/, '')
  if (!trimmed) {
    if (allowEmpty)
      return ''
    throw new StudioDocumentSpaceError(400, 'Document path is required')
  }

  const segments = trimmed.split('/')
  for (const segment of segments) {
    if (!segment || segment === '.' || segment === '..')
      throw new StudioDocumentSpaceError(400, `Invalid document path segment: ${input}`)
    if (FORBIDDEN_SEGMENTS.has(segment))
      throw new StudioDocumentSpaceError(403, `Access to ${segment} is forbidden inside a document space`)
  }
  return segments.join('/')
}

async function assertWithinSpaceRoot(rootPath: string, relativePath: string): Promise<string> {
  const rootReal = await realpath(rootPath)
  const normalized = normalizeSpacePath(relativePath, { allowEmpty: true })
  if (!normalized)
    return rootReal

  const segments = normalized.split('/')
  let current = rootReal
  for (let index = 0; index < segments.length; index++) {
    const candidate = resolve(current, segments[index]!)
    try {
      const linkInfo = await lstat(candidate)
      if (linkInfo.isSymbolicLink())
        throw new StudioDocumentSpaceError(403, 'Symbolic links cannot be traversed inside a document space')
      const resolvedCandidate = await realpath(candidate)
      const rel = relative(rootReal, resolvedCandidate)
      if (rel.startsWith('..') || isAbsolute(rel))
        throw new StudioDocumentSpaceError(403, 'Document path escapes the space root')
      current = resolvedCandidate
    }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        const target = resolve(current, ...segments.slice(index))
        const rel = relative(rootReal, target)
        if (rel.startsWith('..') || isAbsolute(rel))
          throw new StudioDocumentSpaceError(403, 'Document path escapes the space root')
        return target
      }
      throw error
    }
  }
  return current
}

function slugifySegment(input: string): string {
  const stripped = Array.from(input.trim().replace(/\.md$/i, ''), (char) => {
    const code = char.charCodeAt(0)
    if (code < 32 || code === 127 || '\\/:*?"<>|'.includes(char))
      return '-'
    return char
  }).join('')
  const cleaned = stripped.replace(/-+/g, '-').replace(/^-+|-+$/g, '')
  if (!cleaned || cleaned === '.' || cleaned === '..' || FORBIDDEN_SEGMENTS.has(cleaned))
    throw new StudioDocumentSpaceError(400, 'Document name must be a valid filename')
  return cleaned
}

function findBundleEntryName(fileNames: readonly string[]): string | undefined {
  for (const candidate of BUNDLE_ENTRY_NAMES) {
    if (fileNames.includes(candidate))
      return candidate
  }
  return undefined
}

async function directoryExists(targetPath: string): Promise<boolean> {
  try {
    return (await stat(targetPath)).isDirectory()
  }
  catch {
    return false
  }
}

async function writeFileAtomic(filePath: string, content: string): Promise<void> {
  await mkdir(dirname(filePath), { recursive: true })
  const temporary = `${filePath}.${randomUUID()}.tmp`
  try {
    await writeFile(temporary, content, { encoding: 'utf8', mode: 0o600 })
    await rename(temporary, filePath)
  }
  finally {
    await rm(temporary, { force: true })
  }
}

function todayDateString(): string {
  const now = new Date()
  const year = String(now.getFullYear())
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

/** Resolve the configured local notes directory backing `studio-notes`. */
export function resolveStudioNotesDir(options: StudioPluginOptions = {}, defaultRoot = ''): string {
  const env = defaultProcessEnv(options)
  if (options.notesDir)
    return resolve(options.notesDir)
  if (env.STUDIO_NOTES_DIR)
    return resolve(env.STUDIO_NOTES_DIR)
  const root = options.studioRoot ?? env.STUDIO_REPO_ROOT ?? defaultRoot
  return resolve(root, '.studio', 'notes')
}

/** Resolve the read-only Studio documentation directory backing `studio-docs`. */
export function resolveStudioDocsDir(options: StudioPluginOptions = {}, defaultRoot = ''): string {
  const env = defaultProcessEnv(options)
  if (options.docsDir)
    return resolve(options.docsDir)
  if (env.STUDIO_DOCS_DIR)
    return resolve(env.STUDIO_DOCS_DIR)
  const root = options.studioRoot ?? env.STUDIO_REPO_ROOT ?? defaultRoot
  return resolve(root, 'docs')
}

/** Create the Studio DocumentSpaceProvider exposing local creative notes and Studio docs. */
export function createStudioDocumentSpaceProvider(options: StudioPluginOptions = {}, defaultRoot = ''): DocumentSpaceProvider {
  const notesDir = resolveStudioNotesDir(options, defaultRoot)
  const docsDir = resolveStudioDocsDir(options, defaultRoot)
  const includeDocsSpace = options.includeDocsSpace ?? true

  const watchers = new Map<string, FSWatcher>()
  const pendingPaths = new Map<string, Set<string>>()
  const flushTimers = new Map<string, ReturnType<typeof setTimeout>>()
  const listeners = new Set<(event: DocumentSpaceChangeEvent) => void>()

  async function spaceDefinitions(): Promise<SpaceDefinition[]> {
    const spaces: SpaceDefinition[] = [{
      id: STUDIO_NOTES_SPACE_ID,
      title: 'Studio 创作笔记',
      description: 'Local-first Markdown creative notes, briefs, scripts, and daily logs',
      icon: 'builtin:docs',
      rootPath: notesDir,
      readOnly: false,
      createRootIfMissing: true,
    }]
    if (includeDocsSpace && await directoryExists(docsDir)) {
      spaces.push({
        id: STUDIO_DOCS_SPACE_ID,
        title: 'Studio 文档手册',
        description: 'YunYouJun Studio architecture, product workflow, and video playbooks',
        icon: 'builtin:folder',
        rootPath: docsDir,
        readOnly: true,
        createRootIfMissing: false,
      })
    }
    return spaces
  }

  async function requireSpace(spaceId: string, options?: { requireWritable?: boolean }): Promise<SpaceDefinition> {
    const space = (await spaceDefinitions()).find(candidate => candidate.id === spaceId)
    if (!space)
      throw new StudioDocumentSpaceError(404, `Unknown Studio document space: ${spaceId}`)
    if (options?.requireWritable && space.readOnly)
      throw new StudioDocumentSpaceError(403, `Studio document space is read-only: ${spaceId}`)
    return space
  }

  async function ensureWatchForSpace(space: SpaceDefinition): Promise<void> {
    if (space.readOnly || !listeners.size || watchers.has(space.id))
      return
    if (!await directoryExists(space.rootPath))
      return

    const watchRoot = await realpath(space.rootPath)
    let watcher: FSWatcher
    try {
      watcher = watch(watchRoot, { recursive: true }, (_eventType, filename) => {
        if (!filename)
          return
        const rel = filename.split(sep).join('/')
        if (!rel || rel.endsWith('.tmp') || rel.split('/').some(part => part.startsWith('.') || FORBIDDEN_SEGMENTS.has(part)))
          return

        let pending = pendingPaths.get(space.id)
        if (!pending) {
          pending = new Set()
          pendingPaths.set(space.id, pending)
        }
        pending.add(rel)

        const activeTimer = flushTimers.get(space.id)
        if (activeTimer)
          clearTimeout(activeTimer)
        const timer = setTimeout(() => {
          flushTimers.delete(space.id)
          const paths = [...(pendingPaths.get(space.id) ?? [])]
          pendingPaths.delete(space.id)
          if (!paths.length)
            return
          const event: DocumentSpaceChangeEvent = { spaceId: space.id, paths }
          for (const listener of listeners)
            listener(event)
        }, 120)
        timer.unref()
        flushTimers.set(space.id, timer)
      })
    }
    catch {
      return
    }
    watcher.on('error', () => {})
    watchers.set(space.id, watcher)
  }

  async function resolveReadableDocumentPath(rootPath: string, rawPath: string): Promise<string> {
    const normalized = normalizeSpacePath(rawPath)
    const absPath = await assertWithinSpaceRoot(rootPath, normalized)
    try {
      const info = await stat(absPath)
      if (info.isDirectory()) {
        const entries = await readdir(absPath, { withFileTypes: true })
        const fileNames = entries.filter(entry => !entry.isSymbolicLink() && entry.isFile()).map(entry => entry.name)
        const entryName = findBundleEntryName(fileNames)
        if (!entryName)
          throw new StudioDocumentSpaceError(404, `Folder has no entry document: ${normalized}`)
        return `${normalized}/${entryName}`
      }
      if (!normalized.toLowerCase().endsWith('.md'))
        throw new StudioDocumentSpaceError(400, 'Document path must reference a Markdown file or bundle folder')
      return normalized
    }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT')
        return normalized
      throw error
    }
  }

  async function describeDocumentNode(rootPath: string, relPath: string, filename: string): Promise<DocumentNode> {
    const absPath = await assertWithinSpaceRoot(rootPath, relPath)
    const [rawContent, info] = await Promise.all([readFile(absPath, 'utf8'), stat(absPath)])
    const meta = extractDocumentMetadata(relPath, rawContent)
    return {
      path: relPath,
      name: filename,
      title: meta.title,
      kind: 'document',
      ...(meta.icon ? { icon: meta.icon } : {}),
      ...(meta.cover ? { cover: meta.cover } : {}),
      ...(meta.summary ? { summary: meta.summary } : {}),
      ...(meta.status ? { status: meta.status } : {}),
      ...(meta.tags ? { tags: meta.tags } : {}),
      updatedAt: info.mtime.toISOString(),
      ...(meta.properties ? { properties: meta.properties } : {}),
    }
  }

  async function describeDirectoryNode(rootPath: string, relPath: string, folderName: string): Promise<DocumentNode> {
    const absPath = await assertWithinSpaceRoot(rootPath, relPath)
    const [entries, dirStat] = await Promise.all([readdir(absPath, { withFileTypes: true }), stat(absPath)])
    const visibleFiles: string[] = []
    let childCount = 0

    for (const entry of entries) {
      if (entry.name.startsWith('.') || FORBIDDEN_SEGMENTS.has(entry.name) || entry.isSymbolicLink())
        continue
      if (entry.isDirectory()) {
        childCount++
      }
      else if (entry.isFile() && entry.name.toLowerCase().endsWith('.md')) {
        visibleFiles.push(entry.name)
        childCount++
      }
    }

    const entryName = findBundleEntryName(visibleFiles)
    if (!entryName) {
      return {
        path: relPath,
        name: folderName,
        title: folderName,
        kind: 'folder',
        updatedAt: dirStat.mtime.toISOString(),
        childCount,
      }
    }

    const primaryDocumentPath = `${relPath}/${entryName}`
    const primaryAbs = join(absPath, entryName)
    const [rawContent, primaryStat] = await Promise.all([readFile(primaryAbs, 'utf8'), stat(primaryAbs)])
    const meta = extractDocumentMetadata(primaryDocumentPath, rawContent)
    return {
      path: relPath,
      name: folderName,
      title: meta.title === entryName.replace(/\.md$/i, '') ? folderName : meta.title,
      kind: 'bundle',
      ...(meta.icon ? { icon: meta.icon } : {}),
      ...(meta.cover ? { cover: meta.cover } : {}),
      ...(meta.summary ? { summary: meta.summary } : {}),
      ...(meta.status ? { status: meta.status } : {}),
      ...(meta.tags ? { tags: meta.tags } : {}),
      updatedAt: primaryStat.mtime.toISOString(),
      childCount: Math.max(0, childCount - 1),
      primaryDocumentPath,
      ...(meta.properties ? { properties: meta.properties } : {}),
    }
  }

  async function collectCards(rootPath: string, docPath: string, folderRel: string, markdown: string): Promise<DocumentCard[]> {
    const cards = new Map<string, DocumentCard>()
    const folderAbs = await assertWithinSpaceRoot(rootPath, folderRel)
    const entries = await readdir(folderAbs, { withFileTypes: true }).catch(() => [])
    const mdNames = entries
      .filter(entry => !entry.isSymbolicLink() && entry.isFile() && !entry.name.startsWith('.') && entry.name.toLowerCase().endsWith('.md'))
      .map(entry => entry.name)
    const bundleEntry = findBundleEntryName(mdNames)
    const docBasename = basename(docPath)

    if (bundleEntry && bundleEntry === docBasename && folderRel) {
      for (const entry of entries) {
        if (entry.name.startsWith('.') || FORBIDDEN_SEGMENTS.has(entry.name) || entry.isSymbolicLink() || entry.name === docBasename)
          continue
        const childRel = `${folderRel}/${entry.name}`
        if (entry.isDirectory()) {
          const node = await describeDirectoryNode(rootPath, childRel, entry.name)
          if (node.kind === 'bundle' && node.primaryDocumentPath) {
            cards.set(node.primaryDocumentPath, {
              path: node.primaryDocumentPath,
              title: node.title,
              kind: 'bundle',
              ...(node.summary ? { summary: node.summary } : {}),
              ...(node.icon ? { icon: node.icon } : {}),
              ...(node.cover ? { cover: node.cover } : {}),
              ...(node.status ? { status: node.status } : {}),
              ...(node.updatedAt ? { updatedAt: node.updatedAt } : {}),
            })
          }
        }
        else if (entry.isFile() && entry.name.toLowerCase().endsWith('.md')) {
          const node = await describeDocumentNode(rootPath, childRel, entry.name)
          cards.set(node.path, {
            path: node.path,
            title: node.title,
            kind: 'document',
            ...(node.summary ? { summary: node.summary } : {}),
            ...(node.icon ? { icon: node.icon } : {}),
            ...(node.cover ? { cover: node.cover } : {}),
            ...(node.status ? { status: node.status } : {}),
            ...(node.updatedAt ? { updatedAt: node.updatedAt } : {}),
          })
        }
      }
    }

    for (const inline of extractInlineCardReferences(markdown)) {
      const normalizedRef = inline.ref.replaceAll('\\', '/')
      if (normalizedRef.startsWith('/') || /^[A-Z]:/i.test(normalizedRef) || /^[a-z]+:/i.test(normalizedRef))
        continue
      const combined = folderRel ? `${folderRel}/${normalizedRef}` : normalizedRef
      const resolved = posix.normalize(combined)
      if (!resolved || resolved === '.' || resolved.startsWith('..'))
        continue
      try {
        const targetPath = await resolveReadableDocumentPath(rootPath, resolved)
        const targetAbs = await assertWithinSpaceRoot(rootPath, targetPath)
        if (!(await stat(targetAbs)).isFile())
          continue
        const targetNode = await describeDocumentNode(rootPath, targetPath, basename(targetPath))
        const folderDir = posix.dirname(targetPath)
        const isBundleTarget = folderDir !== '.' && BUNDLE_ENTRY_NAMES.includes(basename(targetPath) as typeof BUNDLE_ENTRY_NAMES[number])
        cards.set(targetPath, {
          path: targetPath,
          title: inline.title ?? targetNode.title,
          kind: isBundleTarget ? 'bundle' : 'document',
          ...(targetNode.summary ? { summary: targetNode.summary } : {}),
          ...(targetNode.icon ? { icon: targetNode.icon } : {}),
          ...(targetNode.cover ? { cover: targetNode.cover } : {}),
          ...(targetNode.status ? { status: targetNode.status } : {}),
          ...(targetNode.updatedAt ? { updatedAt: targetNode.updatedAt } : {}),
        })
      }
      catch {
        // Ignore broken or external card links without blocking document reads.
      }
    }

    return [...cards.values()]
  }

  async function buildBreadcrumbs(rootPath: string, docPath: string, docTitle: string): Promise<DocumentBreadcrumb[]> {
    const segments = docPath.split('/')
    const breadcrumbs: DocumentBreadcrumb[] = []
    let prefix = ''
    for (let index = 0; index < segments.length - 1; index++) {
      prefix = prefix ? `${prefix}/${segments[index]}` : segments[index]!
      const node = await describeDirectoryNode(rootPath, prefix, segments[index]!)
      breadcrumbs.push({
        path: node.primaryDocumentPath ?? prefix,
        title: node.title,
      })
    }
    const parentBreadcrumb = breadcrumbs.at(-1)
    if (!parentBreadcrumb || parentBreadcrumb.path !== docPath)
      breadcrumbs.push({ path: docPath, title: docTitle })
    return breadcrumbs
  }

  async function readFromSpace(space: SpaceDefinition, docPath: string): Promise<DocumentRecord> {
    if (!await directoryExists(space.rootPath))
      throw new StudioDocumentSpaceError(404, `Document not found: ${docPath}`)

    const resolvedPath = await resolveReadableDocumentPath(space.rootPath, docPath)
    const absPath = await assertWithinSpaceRoot(space.rootPath, resolvedPath)
    let rawContent: string
    let fileStats
    try {
      ;[rawContent, fileStats] = await Promise.all([readFile(absPath, 'utf8'), stat(absPath)])
    }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT')
        throw new StudioDocumentSpaceError(404, `Document not found: ${resolvedPath}`)
      throw error
    }

    const meta = extractDocumentMetadata(resolvedPath, rawContent)
    const folderRel = posix.dirname(resolvedPath) === '.' ? '' : posix.dirname(resolvedPath)
    const [cards, breadcrumbs] = await Promise.all([
      collectCards(space.rootPath, resolvedPath, folderRel, meta.markdown),
      buildBreadcrumbs(space.rootPath, resolvedPath, meta.title),
    ])

    return {
      spaceId: space.id,
      path: resolvedPath,
      title: meta.title,
      frontmatter: meta.frontmatter,
      markdown: meta.markdown,
      rawContent,
      revision: computeDocumentRevision(rawContent),
      updatedAt: fileStats.mtime.toISOString(),
      ...(space.readOnly ? { readOnly: true } : {}),
      cards,
      breadcrumbs,
      ...(folderRel ? { folderPath: folderRel } : {}),
    }
  }

  const provider: DocumentSpaceProvider = {
    id: STUDIO_DOCUMENT_PROVIDER_ID,

    async listSpaces(): Promise<DocumentSpace[]> {
      const definitions = await spaceDefinitions()
      return definitions.map(space => ({
        id: space.id,
        title: space.title,
        description: space.description,
        icon: space.icon,
        rootPath: space.rootPath,
        readOnly: space.readOnly,
        providerId: STUDIO_DOCUMENT_PROVIDER_ID,
        kind: 'plugin',
        capabilities: space.readOnly
          ? { create: false, write: false, delete: false, move: false, snapshot: false, resolveAsset: true }
          : { create: true, write: true, delete: true, move: true, snapshot: false, resolveAsset: true },
      }))
    },

    async listNodes(spaceId: string, parentPath = ''): Promise<DocumentNode[]> {
      const space = await requireSpace(spaceId)
      const normalizedParent = normalizeSpacePath(parentPath, { allowEmpty: true })
      if (!await directoryExists(space.rootPath)) {
        if (!normalizedParent)
          return []
        throw new StudioDocumentSpaceError(404, `Folder not found: ${normalizedParent}`)
      }
      await ensureWatchForSpace(space)

      const parentAbs = await assertWithinSpaceRoot(space.rootPath, normalizedParent)
      let entries
      try {
        entries = await readdir(parentAbs, { withFileTypes: true })
      }
      catch (error) {
        const code = (error as NodeJS.ErrnoException).code
        if (code === 'ENOENT' || code === 'ENOTDIR')
          throw new StudioDocumentSpaceError(404, `Folder not found: ${normalizedParent || '/'}`)
        throw error
      }

      const nodes: DocumentNode[] = []
      for (const entry of entries) {
        if (entry.name.startsWith('.') || FORBIDDEN_SEGMENTS.has(entry.name) || entry.isSymbolicLink())
          continue
        const childRel = normalizedParent ? `${normalizedParent}/${entry.name}` : entry.name
        if (entry.isDirectory()) {
          nodes.push(await describeDirectoryNode(space.rootPath, childRel, entry.name))
          continue
        }
        if (entry.isFile() && entry.name.toLowerCase().endsWith('.md'))
          nodes.push(await describeDocumentNode(space.rootPath, childRel, entry.name))
      }

      return nodes.sort((left, right) => {
        const rank = (kind: DocumentNodeKind): number => kind === 'folder' ? 0 : kind === 'bundle' ? 1 : 2
        return rank(left.kind) - rank(right.kind) || left.title.localeCompare(right.title)
      })
    },

    async readDocument(spaceId: string, docPath: string): Promise<DocumentRecord> {
      const space = await requireSpace(spaceId)
      return readFromSpace(space, docPath)
    },

    async writeDocument(spaceId: string, docPath: string, input: DocumentWriteInput): Promise<DocumentWriteResult> {
      const space = await requireSpace(spaceId, { requireWritable: true })
      if (space.createRootIfMissing)
        await mkdir(space.rootPath, { recursive: true })
      await ensureWatchForSpace(space)

      const normalized = await resolveReadableDocumentPath(space.rootPath, docPath)
      const absPath = await assertWithinSpaceRoot(space.rootPath, normalized)

      let existingRaw: string | undefined
      try {
        existingRaw = await readFile(absPath, 'utf8')
      }
      catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT')
          throw error
      }

      const currentRevision = existingRaw === undefined ? undefined : computeDocumentRevision(existingRaw)
      if (input.expectedRevision !== undefined && currentRevision !== undefined && input.expectedRevision !== currentRevision) {
        const current = await readFromSpace(space, normalized)
        return {
          status: 'conflict',
          current,
          message: 'Document changed on disk since it was opened',
        }
      }

      const nextRaw = serializeMarkdownDocument(input.markdown, input.frontmatter)
      await writeFileAtomic(absPath, nextRaw)
      const document = await readFromSpace(space, normalized)
      return { status: 'saved', document }
    },

    async createDocument(spaceId: string, input: DocumentCreateInput): Promise<DocumentRecord> {
      const space = await requireSpace(spaceId, { requireWritable: true })
      if (space.createRootIfMissing)
        await mkdir(space.rootPath, { recursive: true })
      await ensureWatchForSpace(space)

      const parentRel = normalizeSpacePath(input.parentPath ?? '', { allowEmpty: true })
      const slug = slugifySegment(input.name)
      const kind = input.kind ?? 'document'
      const docRel = kind === 'bundle'
        ? (parentRel ? `${parentRel}/${slug}/index.md` : `${slug}/index.md`)
        : (parentRel ? `${parentRel}/${slug}.md` : `${slug}.md`)

      const targetAbs = await assertWithinSpaceRoot(space.rootPath, docRel)
      const collisionAbs = kind === 'bundle' ? dirname(targetAbs) : targetAbs
      const collisionLabel = kind === 'bundle' ? (parentRel ? `${parentRel}/${slug}` : slug) : docRel
      try {
        await access(collisionAbs)
        throw new StudioDocumentSpaceError(409, `${kind === 'bundle' ? 'Bundle' : 'Document'} already exists: ${collisionLabel}`)
      }
      catch (error) {
        if (error instanceof StudioDocumentSpaceError)
          throw error
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT')
          throw error
      }

      const title = input.title?.trim() || input.name.trim().replace(/\.md$/i, '')
      const frontmatter = {
        ...(input.frontmatter ?? {}),
        ...(input.title?.trim() && input.frontmatter?.title === undefined ? { title } : {}),
      }
      const markdown = input.markdown ?? `# ${title}\n`
      await writeFileAtomic(targetAbs, serializeMarkdownDocument(markdown, frontmatter))
      return readFromSpace(space, docRel)
    },

    async moveDocument(spaceId: string, input: DocumentMoveInput): Promise<DocumentRecord> {
      const space = await requireSpace(spaceId, { requireWritable: true })
      if (!await directoryExists(space.rootPath))
        throw new StudioDocumentSpaceError(404, `Source not found: ${input.fromPath}`)

      const fromRel = normalizeSpacePath(input.fromPath)
      const toRel = normalizeSpacePath(input.toPath)
      if (fromRel === toRel)
        return readFromSpace(space, toRel)

      const fromAbs = await assertWithinSpaceRoot(space.rootPath, fromRel)
      const toAbs = await assertWithinSpaceRoot(space.rootPath, toRel)

      let fromInfo
      try {
        fromInfo = await stat(fromAbs)
      }
      catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT')
          throw new StudioDocumentSpaceError(404, `Source not found: ${fromRel}`)
        throw error
      }

      if (fromInfo.isFile() && !fromRel.toLowerCase().endsWith('.md'))
        throw new StudioDocumentSpaceError(400, 'Only Markdown documents or folders can be moved')
      if (fromInfo.isFile() && !toRel.toLowerCase().endsWith('.md'))
        throw new StudioDocumentSpaceError(400, 'Destination document path must end with .md')
      if (fromInfo.isDirectory() && (toRel === fromRel || toRel.startsWith(`${fromRel}/`)))
        throw new StudioDocumentSpaceError(400, 'Cannot move a folder into itself')

      try {
        await access(toAbs)
        throw new StudioDocumentSpaceError(409, `Target already exists: ${toRel}`)
      }
      catch (error) {
        if (error instanceof StudioDocumentSpaceError)
          throw error
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT')
          throw error
      }

      await mkdir(dirname(toAbs), { recursive: true })
      await rename(fromAbs, toAbs)
      return readFromSpace(space, toRel)
    },

    async deleteDocument(spaceId: string, docPath: string): Promise<void> {
      const space = await requireSpace(spaceId, { requireWritable: true })
      if (!await directoryExists(space.rootPath))
        throw new StudioDocumentSpaceError(404, `Document not found: ${docPath}`)

      const normalized = normalizeSpacePath(docPath)
      const absPath = await assertWithinSpaceRoot(space.rootPath, normalized)

      let info
      try {
        info = await stat(absPath)
      }
      catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT')
          throw new StudioDocumentSpaceError(404, `Document not found: ${normalized}`)
        throw error
      }

      if (info.isDirectory()) {
        await rm(absPath, { recursive: true, force: false })
        return
      }
      if (!normalized.toLowerCase().endsWith('.md'))
        throw new StudioDocumentSpaceError(403, 'Only Markdown documents or bundle directories can be deleted')
      await rm(absPath, { force: false })
    },

    async openOrCreateDailyNote(spaceId: string, date = todayDateString()): Promise<DocumentRecord> {
      const space = await requireSpace(spaceId, { requireWritable: true })
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date))
        throw new StudioDocumentSpaceError(400, 'Daily note date must use YYYY-MM-DD format')

      const docPath = `daily/${date}.md`
      if (await directoryExists(space.rootPath)) {
        try {
          return await readFromSpace(space, docPath)
        }
        catch (error) {
          if (!(error instanceof StudioDocumentSpaceError) || error.status !== 404)
            throw error
        }
      }

      try {
        return await provider.createDocument!(spaceId, {
          parentPath: 'daily',
          name: date,
          title: date,
          markdown: [
            `# ${date}`,
            '',
            '## 今日灵感',
            '',
            '- ',
            '',
            '## 选题与脚本推进',
            '',
            '- ',
            '',
            '## 待办与记录',
            '',
            '- ',
            '',
          ].join('\n'),
          frontmatter: { title: date, date, tags: ['daily', 'studio'] },
        })
      }
      catch (error) {
        if (error instanceof StudioDocumentSpaceError && error.status === 409)
          return readFromSpace(space, docPath)
        throw error
      }
    },

    async resolveAsset(spaceId: string, assetPath: string): Promise<DocumentAssetResult> {
      const space = await requireSpace(spaceId)
      if (!await directoryExists(space.rootPath))
        throw new StudioDocumentSpaceError(404, `Asset not found: ${assetPath}`)

      const normalized = normalizeSpacePath(assetPath)
      const extension = extname(normalized).toLowerCase()
      const mimeType = ASSET_MIME_TYPES[extension]
      if (!mimeType)
        throw new StudioDocumentSpaceError(403, `Unsupported asset type: ${extension || 'unknown'}`)

      const absPath = await assertWithinSpaceRoot(space.rootPath, normalized)
      let content: Buffer
      try {
        const info = await stat(absPath)
        if (!info.isFile())
          throw new StudioDocumentSpaceError(404, `Asset not found: ${normalized}`)
        content = await readFile(absPath)
      }
      catch (error) {
        if (error instanceof StudioDocumentSpaceError)
          throw error
        if ((error as NodeJS.ErrnoException).code === 'ENOENT')
          throw new StudioDocumentSpaceError(404, `Asset not found: ${normalized}`)
        throw error
      }

      return {
        content,
        mimeType,
        sha256: createHash('sha256').update(content).digest('hex'),
        filename: basename(normalized),
      }
    },

    subscribe(listener: (event: DocumentSpaceChangeEvent) => void): () => void {
      listeners.add(listener)
      void requireSpace(STUDIO_NOTES_SPACE_ID)
        .then(space => ensureWatchForSpace(space))
        .catch(() => {})
      return () => listeners.delete(listener)
    },

    async close(): Promise<void> {
      for (const timer of flushTimers.values())
        clearTimeout(timer)
      flushTimers.clear()
      pendingPaths.clear()
      for (const watcher of watchers.values())
        watcher.close()
      watchers.clear()
      listeners.clear()
    },
  }

  return provider
}
