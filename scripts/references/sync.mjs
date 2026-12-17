#!/usr/bin/env node
import { Buffer } from 'node:buffer'
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { copyFile, constants as fsConstants, link, lstat, mkdir, readdir, readFile, realpath, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, posix, resolve, sep } from 'node:path'
import process from 'node:process'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { sha256File } from '../video/media.mjs'
import {
  DEFAULT_CATEGORIES,
  DEFAULT_DRIVE_SUBPATH,
  DEFAULT_MANIFEST_KIND,
  DEFAULT_REFERENCE_DIR,
  DEFAULT_VIDEOS_FOLDER_NAME,
  FOLDER_MIME_TYPE,
  MANIFEST_FILENAME,
} from './constants.mjs'

export function resolveLibraryConfig(options = {}) {
  const videosFolderName = options.videosFolderName ?? DEFAULT_VIDEOS_FOLDER_NAME
  const driveSubpath = Array.isArray(options.driveSubpath)
    ? options.driveSubpath.map(segment => String(segment).trim()).filter(Boolean)
    : [...DEFAULT_DRIVE_SUBPATH]
  const categories = Array.isArray(options.categories) && options.categories.length > 0
    ? options.categories.map(item => String(item).trim()).filter(Boolean)
    : [...DEFAULT_CATEGORIES]

  return {
    dir: resolve(options.dir ?? DEFAULT_REFERENCE_DIR),
    defaultDir: options.defaultDir ?? DEFAULT_REFERENCE_DIR,
    videosFolderName,
    driveSubpath,
    driveRootName: driveSubpath.length > 0 ? `${videosFolderName}/${driveSubpath.join('/')}` : videosFolderName,
    manifestKind: options.manifestKind ?? DEFAULT_MANIFEST_KIND,
    categories,
    commandName: options.commandName ?? 'pnpm references:sync',
    label: options.label ?? 'Reference',
  }
}

const SHA256_PATTERN = /^[a-f\d]{64}$/iu
const IGNORED_DIRS = new Set(['.git', 'node_modules'])
const TRANSIENT_IGNORED_DIRS = new Set(['__pycache__'])
const TRANSIENT_IGNORED_FILE_PATTERNS = [
  /\.py[co]$/iu,
  /\.blend\d+$/iu,
  /\.blend@$/iu,
  /^Thumbs\.db$/iu,
]
const OPTIONAL_METADATA_KEYS = ['usage', 'sourceUrl', 'timeRange', 'notes']

function assert(condition, message) {
  if (!condition)
    throw new Error(message)
}

function isIgnoredEntryName(name) {
  return name.startsWith('.') || IGNORED_DIRS.has(name)
}

export function isTransientIgnoredEntryName(name) {
  if (TRANSIENT_IGNORED_DIRS.has(name))
    return true
  return TRANSIENT_IGNORED_FILE_PATTERNS.some(pattern => pattern.test(name))
}

export function isTransientIgnoredPath(relativePath) {
  return relativePath.split('/').some(segment => isTransientIgnoredEntryName(segment))
}

function mergeCategories(existingCategories = [], configuredCategories = []) {
  const merged = []
  for (const item of [...existingCategories, ...configuredCategories]) {
    if (typeof item !== 'string')
      continue
    const trimmed = item.trim()
    if (trimmed && !merged.includes(trimmed))
      merged.push(trimmed)
  }
  return merged
}

function parseJsonResponse(stdout, context) {
  const trimmed = stdout.trim()
  if (!trimmed || trimmed === 'null')
    return null
  try {
    return JSON.parse(trimmed)
  }
  catch (error) {
    throw new Error(`Failed to parse JSON from ${context}: ${error.message}\nOutput: ${trimmed.slice(0, 300)}`)
  }
}

function extractDriveFileId(stdout, context) {
  const trimmed = stdout.trim()
  if (!trimmed)
    throw new Error(`Empty output from ${context}`)
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    const parsed = parseJsonResponse(trimmed, context)
    if (parsed && typeof parsed === 'object') {
      if (typeof parsed.id === 'string' && parsed.id.trim())
        return parsed.id.trim()
      if (parsed.file && typeof parsed.file.id === 'string' && parsed.file.id.trim())
        return parsed.file.id.trim()
    }
  }
  const idMatch = trimmed.match(/\bID:\s*([\w-]{4,})/u)
  if (idMatch?.[1])
    return idMatch[1].trim()
  throw new Error(`Missing Drive file id in response from ${context}: ${trimmed.slice(0, 300)}`)
}

/** Normalize and validate a manifest-relative POSIX path, rejecting traversal or root escape. */
export function normalizeRelativePath(rawPath) {
  assert(typeof rawPath === 'string' && rawPath.length > 0, 'Reference path must be a non-empty string')
  assert(!rawPath.includes('\0'), `Invalid NUL byte in path: ${rawPath}`)
  assert(!rawPath.includes('\\'), `Reference path must use forward slashes: ${rawPath}`)
  assert(!rawPath.startsWith('/'), `Reference path must be relative: ${rawPath}`)

  const segments = rawPath.split('/')
  for (const segment of segments) {
    assert(segment.length > 0 && segment !== '.' && segment !== '..', `Invalid path segment in reference path: ${rawPath}`)
    assert(!isIgnoredEntryName(segment), `Ignored path segment is not allowed in manifest: ${rawPath}`)
  }

  const normalized = posix.normalize(rawPath)
  assert(normalized === rawPath, `Reference path must be normalized: ${rawPath}`)
  assert(normalized !== MANIFEST_FILENAME, `${MANIFEST_FILENAME} cannot be listed as a reference entry`)
  return normalized
}

export function inferCategory(relativePath) {
  if (!relativePath.includes('/'))
    return 'root'
  const [firstSegment] = relativePath.split('/')
  return firstSegment || 'uncategorized'
}

function pickOptionalMetadata(entry) {
  const result = {}
  if (!entry || typeof entry !== 'object')
    return result
  for (const key of OPTIONAL_METADATA_KEYS) {
    if (typeof entry[key] === 'string' && entry[key].trim().length > 0)
      result[key] = entry[key].trim()
  }
  return result
}

export function validateManifest(raw, config = {}) {
  const expectedKind = config.manifestKind ?? DEFAULT_MANIFEST_KIND
  const defaultDriveRootName = config.driveRootName ?? `${DEFAULT_VIDEOS_FOLDER_NAME}/_shared/references`
  const defaultCategories = Array.isArray(config.categories) && config.categories.length > 0
    ? config.categories
    : DEFAULT_CATEGORIES

  assert(raw && typeof raw === 'object', 'Manifest must be a JSON object')
  assert(raw.schemaVersion === 1, 'Manifest schemaVersion must be 1')
  assert(raw.kind === expectedKind, `Manifest kind must be ${expectedKind}`)
  assert(typeof raw.driveRootId === 'string' && raw.driveRootId.trim().length > 0, 'Manifest driveRootId is required')
  assert(Array.isArray(raw.entries), 'Manifest entries must be an array')

  const seenPaths = new Set()
  const entries = raw.entries.map((entry, index) => {
    assert(entry && typeof entry === 'object', `Manifest entry ${index} must be an object`)
    const path = normalizeRelativePath(entry.path)
    assert(!seenPaths.has(path), `Duplicate manifest entry path: ${path}`)
    seenPaths.add(path)
    assert(typeof entry.driveFileId === 'string' && entry.driveFileId.trim().length > 0, `Entry ${path} is missing driveFileId`)
    assert(typeof entry.sha256 === 'string' && SHA256_PATTERN.test(entry.sha256), `Entry ${path} has invalid sha256`)
    assert(Number.isInteger(entry.sizeBytes) && entry.sizeBytes >= 0, `Entry ${path} has invalid sizeBytes`)

    return {
      path,
      category: typeof entry.category === 'string' && entry.category.trim() ? entry.category.trim() : inferCategory(path),
      driveFileId: entry.driveFileId.trim(),
      sha256: entry.sha256.toLowerCase(),
      sizeBytes: entry.sizeBytes,
      updatedAt: typeof entry.updatedAt === 'string' && entry.updatedAt.trim() ? entry.updatedAt.trim() : new Date(0).toISOString(),
      ...pickOptionalMetadata(entry),
    }
  })

  entries.sort((a, b) => a.path.localeCompare(b.path))

  return {
    schemaVersion: 1,
    kind: expectedKind,
    driveRootName: typeof raw.driveRootName === 'string' && raw.driveRootName.trim()
      ? raw.driveRootName.trim()
      : defaultDriveRootName,
    driveRootId: raw.driveRootId.trim(),
    categories: Array.isArray(raw.categories) && raw.categories.length > 0
      ? raw.categories.filter(item => typeof item === 'string' && item.trim().length > 0)
      : [...defaultCategories],
    updatedAt: typeof raw.updatedAt === 'string' && raw.updatedAt.trim() ? raw.updatedAt.trim() : new Date(0).toISOString(),
    entries,
  }
}

function createInitialManifest(driveRootId, now = new Date().toISOString(), config = {}) {
  return {
    schemaVersion: 1,
    kind: config.manifestKind ?? DEFAULT_MANIFEST_KIND,
    driveRootName: config.driveRootName ?? `${DEFAULT_VIDEOS_FOLDER_NAME}/_shared/references`,
    driveRootId,
    categories: [...(config.categories ?? DEFAULT_CATEGORIES)],
    updatedAt: now,
    entries: [],
  }
}

async function readManifestFile(manifestPath, config = {}) {
  let content
  try {
    const entryStat = await lstat(manifestPath)
    if (entryStat.isSymbolicLink())
      throw new Error(`Refusing to read symlinked ${MANIFEST_FILENAME}: ${manifestPath}`)
    content = await readFile(manifestPath, 'utf8')
  }
  catch (error) {
    if (error?.code === 'ENOENT')
      throw new Error(`Manifest not found at ${manifestPath}. Run "${config.commandName ?? 'pnpm references:sync'} init" first.`)
    throw error
  }
  return validateManifest(JSON.parse(content), config)
}

async function tryReadManifestFile(manifestPath, config = {}) {
  try {
    return await readManifestFile(manifestPath, config)
  }
  catch (error) {
    if (error?.message?.startsWith('Manifest not found at '))
      return null
    throw error
  }
}

async function writeManifestFile(manifestPath, manifest, rootDir, config = {}) {
  const normalized = validateManifest(manifest, config)
  const parentDir = dirname(manifestPath)
  await mkdir(parentDir, { recursive: true })
  const realRoot = await realpath(rootDir ?? parentDir)
  const realParent = await realpath(parentDir)
  assertInsideRoot(realRoot, realParent, MANIFEST_FILENAME)

  try {
    const existingStat = await lstat(manifestPath)
    if (existingStat.isSymbolicLink())
      throw new Error(`Refusing to write through symlinked ${MANIFEST_FILENAME}: ${manifestPath}`)
  }
  catch (error) {
    if (error?.code !== 'ENOENT')
      throw error
  }

  const tempPath = join(parentDir, `.tmp-manifest-${process.pid}-${randomUUID()}`)
  try {
    await writeFile(tempPath, `${JSON.stringify(normalized, null, 2)}\n`, 'utf8')
    await rename(tempPath, manifestPath)
  }
  catch (error) {
    await rm(tempPath, { force: true })
    throw error
  }
  return normalized
}

function assertInsideRoot(realRoot, realTarget, displayPath) {
  const prefix = realRoot.endsWith(sep) ? realRoot : `${realRoot}${sep}`
  if (realTarget !== realRoot && !realTarget.startsWith(prefix))
    throw new Error(`Symlink escapes reference root (${realRoot}): ${displayPath}`)
}

/** Scan local reference files under rootDir, ignoring dotfiles/dotdirs, node_modules, transient caches/backups, and root MANIFEST.json. */
export async function scanLocalReferences(rootDir) {
  const resolvedRoot = resolve(rootDir)
  let realRoot
  try {
    realRoot = await realpath(resolvedRoot)
  }
  catch (error) {
    if (error?.code === 'ENOENT')
      return []
    throw error
  }
  const files = []

  async function walk(currentDir, relativeDir) {
    const dirEntries = await readdir(currentDir, { withFileTypes: true })
    dirEntries.sort((a, b) => a.name.localeCompare(b.name))

    for (const dirent of dirEntries) {
      if (isIgnoredEntryName(dirent.name) || isTransientIgnoredEntryName(dirent.name))
        continue
      if (!relativeDir && dirent.name === MANIFEST_FILENAME)
        continue

      const absEntry = join(currentDir, dirent.name)
      const relEntry = relativeDir ? `${relativeDir}/${dirent.name}` : dirent.name
      const entryStat = await lstat(absEntry)

      if (entryStat.isSymbolicLink()) {
        const realEntry = await realpath(absEntry)
        assertInsideRoot(realRoot, realEntry, relEntry)
        throw new Error(`Symlinks are not supported in reference root: ${relEntry}`)
      }

      if (entryStat.isDirectory()) {
        await walk(absEntry, relEntry)
        continue
      }
      if (!entryStat.isFile())
        continue

      const normalizedRel = normalizeRelativePath(relEntry)
      const sha256 = await sha256File(absEntry)
      files.push({
        path: normalizedRel,
        category: inferCategory(normalizedRel),
        absPath: absEntry,
        sizeBytes: entryStat.size,
        sha256,
      })
    }
  }

  await walk(resolvedRoot, '')
  files.sort((a, b) => a.path.localeCompare(b.path))
  return files
}

const RATE_LIMIT_PATTERN = /RATE_LIMIT_EXCEEDED|rateLimitExceeded|userRateLimitExceeded|Quota exceeded for quota metric/iu
export const DEFAULT_GDRIVE_TIMEOUT_MS = 60_000
const DEFAULT_GDRIVE_MAX_BUFFER_BYTES = 20 * 1024 * 1024
const DEFAULT_KILL_GRACE_MS = 1000

export function isDriveRateLimitError(message) {
  return typeof message === 'string' && RATE_LIMIT_PATTERN.test(message)
}

function resolveGdriveTimeoutMs(explicitTimeoutMs) {
  if (explicitTimeoutMs !== undefined) {
    assert(Number.isInteger(explicitTimeoutMs) && explicitTimeoutMs > 0, `Invalid timeoutMs: ${explicitTimeoutMs}`)
    return explicitTimeoutMs
  }
  const envRaw = process.env.GDRIVE_TIMEOUT_MS
  if (envRaw !== undefined && String(envRaw).trim() !== '') {
    const parsed = Number(envRaw)
    assert(Number.isInteger(parsed) && parsed > 0, `Invalid GDRIVE_TIMEOUT_MS: ${envRaw}`)
    return parsed
  }
  return DEFAULT_GDRIVE_TIMEOUT_MS
}

function killChildProcessGroup(child, signal) {
  if (!child.pid)
    return
  if (process.platform !== 'win32') {
    try {
      process.kill(-child.pid, signal)
      return
    }
    catch (error) {
      if (error?.code === 'ESRCH')
        return
    }
  }
  try {
    child.kill(signal)
  }
  catch {
    // Ignore errors when the process has already exited.
  }
}

function defaultExecGdrive(gdriveBin, args, execOptions = {}) {
  const timeoutMs = resolveGdriveTimeoutMs(execOptions.timeoutMs)
  const killGraceMs = Number.isInteger(execOptions.killGraceMs) && execOptions.killGraceMs >= 0
    ? execOptions.killGraceMs
    : DEFAULT_KILL_GRACE_MS
  const maxBufferBytes = Number.isInteger(execOptions.maxBufferBytes) && execOptions.maxBufferBytes > 0
    ? execOptions.maxBufferBytes
    : DEFAULT_GDRIVE_MAX_BUFFER_BYTES

  return new Promise((resolvePromise, rejectPromise) => {
    const child = spawn(gdriveBin, args, {
      detached: process.platform !== 'win32',
      stdio: ['ignore', 'pipe', 'pipe'],
    })

    const stdoutChunks = []
    const stderrChunks = []
    let totalBytes = 0
    let settled = false
    let timedOut = false
    let overflowed = false
    let forceKillTimer
    let timeoutTimer

    const cleanupTimers = () => {
      if (timeoutTimer)
        clearTimeout(timeoutTimer)
      if (forceKillTimer)
        clearTimeout(forceKillTimer)
    }

    const settle = (fn) => {
      if (settled)
        return
      settled = true
      cleanupTimers()
      fn()
    }

    const terminate = () => {
      killChildProcessGroup(child, 'SIGTERM')
      if (!forceKillTimer) {
        forceKillTimer = setTimeout(() => {
          killChildProcessGroup(child, 'SIGKILL')
          child.stdout?.destroy()
          child.stderr?.destroy()
        }, killGraceMs)
        forceKillTimer.unref?.()
      }
    }

    timeoutTimer = setTimeout(() => {
      if (settled || timedOut || overflowed)
        return
      timedOut = true
      terminate()
    }, timeoutMs)

    const handleChunk = (target, chunk) => {
      if (settled || overflowed || timedOut)
        return
      totalBytes += chunk.length
      if (totalBytes > maxBufferBytes) {
        overflowed = true
        terminate()
        return
      }
      target.push(chunk)
    }

    child.stdout?.on('data', chunk => handleChunk(stdoutChunks, chunk))
    child.stderr?.on('data', chunk => handleChunk(stderrChunks, chunk))

    child.once('error', (error) => {
      if (error.code === 'ENOENT') {
        settle(() => rejectPromise(Object.assign(new Error(
          `Unable to find "${gdriveBin}" CLI. The gdrive binary is registered on the Antigravity agent PATH by the gdrive plugin (not the default user shell PATH). Run via Antigravity or pass --gdrive-bin / GDRIVE_BIN.`,
        ), { code: 'ENOENT' })))
        return
      }
      settle(() => rejectPromise(new Error(`gdrive ${args.join(' ')} failed: ${error.message}`)))
    })

    child.once('close', (code, signal) => {
      if (timedOut) {
        settle(() => rejectPromise(Object.assign(new Error(
          `gdrive ${args.join(' ')} timed out after ${timeoutMs}ms (check network or reconnect the gdrive plugin)`,
        ), { code: 'ETIMEDOUT' })))
        return
      }

      if (overflowed) {
        settle(() => rejectPromise(new Error(
          `gdrive ${args.join(' ')} exceeded output buffer limit (${maxBufferBytes} bytes)`,
        )))
        return
      }

      const stdout = Buffer.concat(stdoutChunks).toString('utf8')
      const stderr = Buffer.concat(stderrChunks).toString('utf8')
      if (code === 0) {
        settle(() => resolvePromise(stdout))
        return
      }

      const detail = [stderr.trim(), stdout.trim()].filter(Boolean).join('\n')
      settle(() => rejectPromise(new Error(
        `gdrive ${args.join(' ')} failed: ${detail || `exited with ${signal || code}`}`,
      )))
    })
  })
}

export function createGdriveRunner(gdriveBin = process.env.GDRIVE_BIN || 'gdrive', options = {}) {
  const maxRetries = Number.isInteger(options.maxRetries) && options.maxRetries >= 0 ? options.maxRetries : 5
  const baseDelayMs = Number.isFinite(options.baseDelayMs) && options.baseDelayMs >= 0 ? options.baseDelayMs : 2000
  const maxDelayMs = Number.isFinite(options.maxDelayMs) && options.maxDelayMs >= 0 ? options.maxDelayMs : 30000
  const sleep = options.sleep ?? (ms => new Promise(resolvePromise => setTimeout(resolvePromise, ms)))
  const exec = options.exec ?? defaultExecGdrive
  const execOptions = {
    ...(options.timeoutMs !== undefined ? { timeoutMs: options.timeoutMs } : {}),
    ...(options.killGraceMs !== undefined ? { killGraceMs: options.killGraceMs } : {}),
    ...(options.maxBufferBytes !== undefined ? { maxBufferBytes: options.maxBufferBytes } : {}),
  }

  return async (args) => {
    const isReadonlyCommand = args[0] === 'readonly'
    for (let attempt = 0; ; attempt += 1) {
      try {
        return await exec(gdriveBin, args, execOptions)
      }
      catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        const errorCode = error && typeof error === 'object' ? error.code : undefined
        const retryableRateLimit = isDriveRateLimitError(message)
        const retryableReadonlyTimeout = errorCode === 'ETIMEDOUT' && isReadonlyCommand
        if (errorCode === 'ENOENT' || attempt >= maxRetries || (!retryableRateLimit && !retryableReadonlyTimeout))
          throw error
        const delayMs = Math.min(maxDelayMs, baseDelayMs * (2 ** attempt))
        await sleep(delayMs)
      }
    }
  }
}

function isValidDriveListItem(item) {
  return Boolean(
    item
    && typeof item === 'object'
    && typeof item.id === 'string'
    && item.id.trim().length > 0
    && typeof item.name === 'string'
    && item.name.trim().length > 0,
  )
}

async function listFolder(runner, folderId) {
  const stdout = await runner(['readonly', 'ls', folderId, '--json'])
  const parsed = parseJsonResponse(stdout, `gdrive readonly ls ${folderId}`)
  if (!Array.isArray(parsed) || !parsed.every(isValidDriveListItem))
    throw new Error(`Invalid folder listing from gdrive readonly ls ${folderId}`)
  return parsed
}

async function findFolderByExactName(runner, name) {
  const stdout = await runner(['readonly', 'search', '--name-exact', name, '--json'])
  const parsed = parseJsonResponse(stdout, `gdrive readonly search --name-exact ${name}`)
  if (!Array.isArray(parsed) || !parsed.every(isValidDriveListItem))
    throw new Error(`Invalid search response from gdrive readonly search --name-exact ${name}`)
  const items = parsed
  const folders = items.filter(item => item?.mimeType === FOLDER_MIME_TYPE && item?.name === name)
  if (folders.length === 0)
    throw new Error(`Google Drive folder "${name}" not found. Create it or pass --drive-root-id.`)
  if (folders.length > 1)
    throw new Error(`Multiple Google Drive folders named "${name}" found (${folders.map(f => f.id).join(', ')}). Pass --drive-root-id explicitly.`)
  return folders[0]
}

async function ensureDriveFolder(runner, name, parentId, folderCache) {
  let children = folderCache?.get(parentId)
  if (!children) {
    children = await listFolder(runner, parentId)
    folderCache?.set(parentId, children)
  }

  const matches = children.filter(item => item?.mimeType === FOLDER_MIME_TYPE && item?.name === name)
  if (matches.length > 1)
    throw new Error(`Multiple folders named "${name}" found inside parent ${parentId}: ${matches.map(item => item.id).join(', ')}`)
  if (matches.length === 1)
    return { id: matches[0].id, created: false }

  const stdout = await runner(['mutate', 'mkdir', name, '--parent', parentId, '--json'])
  const createdId = extractDriveFileId(stdout, `gdrive mutate mkdir ${name}`)
  const createdItem = { id: createdId, name, mimeType: FOLDER_MIME_TYPE }
  children.push(createdItem)
  return { id: createdId, created: true }
}

async function ensureDriveSubpath(runner, driveRootId, relativeDir, folderCache) {
  if (!relativeDir || relativeDir === '.')
    return driveRootId
  let currentId = driveRootId
  for (const segment of relativeDir.split('/')) {
    const folder = await ensureDriveFolder(runner, segment, currentId, folderCache)
    currentId = folder.id
  }
  return currentId
}

async function findRemoteManifestItem(runner, driveRootId, folderCache) {
  let children = folderCache?.get(driveRootId)
  if (!children) {
    children = await listFolder(runner, driveRootId)
    folderCache?.set(driveRootId, children)
  }
  const matches = children.filter(item => item?.name === MANIFEST_FILENAME && item?.mimeType !== FOLDER_MIME_TYPE)
  if (matches.length > 1)
    throw new Error(`Multiple ${MANIFEST_FILENAME} files found in Drive folder ${driveRootId}: ${matches.map(item => item.id).join(', ')}`)
  return matches[0] ?? null
}

async function downloadDriveFileToTemp(runner, fileId, destDir) {
  const tempPath = join(destDir, `.tmp-${process.pid}-${randomUUID()}`)
  try {
    await runner(['readonly', 'download', fileId, '--out', tempPath])
    return tempPath
  }
  catch (error) {
    await rm(tempPath, { force: true }).catch(() => {})
    throw error
  }
}

async function publishManifestToDrive(runner, driveRootId, manifestPath, expectedManifestItemId, config = {}) {
  let committedManifestId
  try {
    const stdout = await runner(['mutate', 'upload', manifestPath, '--parent', driveRootId, '--json'])
    committedManifestId = extractDriveFileId(stdout, `gdrive mutate upload ${MANIFEST_FILENAME}`)
  }
  catch (uploadError) {
    // Check whether the candidate manifest landed on Drive even though the CLI response failed or was malformed.
    try {
      const children = await listFolder(runner, driveRootId)
      const manifests = children.filter(item => item?.name === MANIFEST_FILENAME && item?.mimeType !== FOLDER_MIME_TYPE)
      const hasUnexpectedOrNew = manifests.some(item => item.id !== expectedManifestItemId)
      if (hasUnexpectedOrNew)
        uploadError.ambiguousCommit = true
    }
    catch {
      uploadError.ambiguousCommit = true
    }
    throw uploadError
  }

  let verifiedOnDrive = false
  try {
    const children = await listFolder(runner, driveRootId)
    const manifests = children.filter(item => item?.name === MANIFEST_FILENAME && item?.mimeType !== FOLDER_MIME_TYPE)
    const allowedIds = new Set(expectedManifestItemId ? [expectedManifestItemId, committedManifestId] : [committedManifestId])
    const hasExpected = expectedManifestItemId
      ? manifests.some(item => item.id === expectedManifestItemId)
      : true
    const hasCommitted = manifests.some(item => item.id === committedManifestId)
    const hasUnexpected = manifests.some(item => !allowedIds.has(item.id))
    if (!hasExpected || !hasCommitted || hasUnexpected)
      throw new Error(`Remote ${MANIFEST_FILENAME} changed concurrently during push. Run "${config.commandName ?? 'pnpm references:sync'} pull" first.`)
    verifiedOnDrive = true
  }
  catch (error) {
    let candidateRemoved = false
    try {
      await runner(['mutate', 'trash', committedManifestId])
      candidateRemoved = true
    }
    catch {
      try {
        const children = await listFolder(runner, driveRootId)
        candidateRemoved = !children.some(item => item?.id === committedManifestId)
      }
      catch {
        candidateRemoved = false
      }
    }
    if (!candidateRemoved)
      error.ambiguousCommit = true
    throw error
  }

  if (!expectedManifestItemId)
    return committedManifestId

  try {
    await runner(['mutate', 'trash', expectedManifestItemId])
    return committedManifestId
  }
  catch (trashError) {
    // Resolve ambiguous trash responses by inspecting live Drive folder state before deleting either manifest or its media.
    let manifestsAfterTrash
    try {
      const childrenAfter = await listFolder(runner, driveRootId)
      manifestsAfterTrash = childrenAfter.filter(item => item?.name === MANIFEST_FILENAME && item?.mimeType !== FOLDER_MIME_TYPE)
    }
    catch {
      trashError.ambiguousCommit = true
      throw trashError
    }

    const stillHasExpected = manifestsAfterTrash.some(item => item.id === expectedManifestItemId)
    const stillHasCommitted = manifestsAfterTrash.some(item => item.id === committedManifestId)
    if (!stillHasExpected && stillHasCommitted)
      return committedManifestId

    if (stillHasExpected && stillHasCommitted && verifiedOnDrive) {
      let candidateRemoved = false
      try {
        await runner(['mutate', 'trash', committedManifestId])
        candidateRemoved = true
      }
      catch {
        candidateRemoved = false
      }
      if (!candidateRemoved)
        trashError.ambiguousCommit = true
      throw trashError
    }

    trashError.ambiguousCommit = true
    throw trashError
  }
}

async function fetchRemoteManifestSnapshot(runner, driveRootId, folderCache, config = {}) {
  const remoteManifestItem = await findRemoteManifestItem(runner, driveRootId, folderCache)
  if (!remoteManifestItem)
    return null
  const tempDir = join(tmpdir(), `studio-ref-manifest-${randomUUID()}`)
  await mkdir(tempDir, { recursive: true })
  try {
    const downloadedPath = await downloadDriveFileToTemp(runner, remoteManifestItem.id, tempDir)
    return {
      item: remoteManifestItem,
      manifest: validateManifest(JSON.parse(await readFile(downloadedPath, 'utf8')), config),
    }
  }
  finally {
    await rm(tempDir, { recursive: true, force: true })
  }
}

function findRemoteManifestDivergence(localManifest, remoteManifest) {
  const localByPath = new Map(localManifest.entries.map(entry => [entry.path, entry]))
  const divergent = []
  for (const remoteEntry of remoteManifest.entries) {
    const localEntry = localByPath.get(remoteEntry.path)
    if (!localEntry || localEntry.driveFileId !== remoteEntry.driveFileId) {
      divergent.push(remoteEntry.path)
      continue
    }
    if (localEntry.sha256 !== remoteEntry.sha256) {
      const isLocalPendingRetry = localManifest.updatedAt > remoteManifest.updatedAt && localEntry.updatedAt > remoteEntry.updatedAt
      if (!isLocalPendingRetry)
        divergent.push(remoteEntry.path)
    }
  }
  return divergent
}

function manifestsDiffer(left, right, config = {}) {
  const normalizedLeft = validateManifest(left, config)
  const normalizedRight = validateManifest(right, config)
  return (
    JSON.stringify(normalizedLeft.entries) !== JSON.stringify(normalizedRight.entries)
    || JSON.stringify(normalizedLeft.categories) !== JSON.stringify(normalizedRight.categories)
  )
}

export async function initReferences(options = {}, runner = createGdriveRunner(options.gdriveBin, { timeoutMs: options.timeoutMs })) {
  const config = resolveLibraryConfig(options)
  const { dir, videosFolderName, driveSubpath, categories } = config
  const folderCache = new Map()
  const createdFolders = []

  await mkdir(dir, { recursive: true })
  for (const category of categories)
    await mkdir(join(dir, category), { recursive: true })

  let driveRootId = options.driveRootId?.trim()
  if (!driveRootId) {
    const videosFolder = await findFolderByExactName(runner, videosFolderName)
    let parentId = videosFolder.id
    let currentDrivePath = videosFolderName
    for (const segment of driveSubpath) {
      const ensured = await ensureDriveFolder(runner, segment, parentId, folderCache)
      currentDrivePath = `${currentDrivePath}/${segment}`
      if (ensured.created)
        createdFolders.push(currentDrivePath)
      parentId = ensured.id
    }
    driveRootId = parentId
  }

  for (const category of categories) {
    const folder = await ensureDriveFolder(runner, category, driveRootId, folderCache)
    if (folder.created)
      createdFolders.push(`${config.driveRootName}/${category}`)
  }

  const localManifestPath = join(dir, MANIFEST_FILENAME)
  const localManifest = await tryReadManifestFile(localManifestPath, config)
  const remoteManifestItem = await findRemoteManifestItem(runner, driveRootId, folderCache)
  let manifestState = 'existing'

  if (remoteManifestItem) {
    const tempDir = join(tmpdir(), `studio-ref-${randomUUID()}`)
    await mkdir(tempDir, { recursive: true })
    try {
      const downloadedPath = await downloadDriveFileToTemp(runner, remoteManifestItem.id, tempDir)
      const remoteManifest = validateManifest(JSON.parse(await readFile(downloadedPath, 'utf8')), config)
      if (remoteManifest.driveRootId !== driveRootId)
        throw new Error(`Remote manifest driveRootId (${remoteManifest.driveRootId}) does not match folder (${driveRootId})`)
      if (!localManifest) {
        await writeManifestFile(localManifestPath, remoteManifest, dir, config)
        manifestState = 'downloaded'
      }
      else if (localManifest.driveRootId !== driveRootId) {
        throw new Error(`Local manifest driveRootId (${localManifest.driveRootId}) differs from Drive (${driveRootId})`)
      }
    }
    finally {
      await rm(tempDir, { recursive: true, force: true })
    }
  }
  else {
    const manifestToWrite = localManifest ?? createInitialManifest(driveRootId, new Date().toISOString(), config)
    if (manifestToWrite.driveRootId !== driveRootId)
      throw new Error(`Local manifest driveRootId (${manifestToWrite.driveRootId}) differs from Drive (${driveRootId})`)
    await writeManifestFile(localManifestPath, manifestToWrite, dir, config)
    await publishManifestToDrive(runner, driveRootId, localManifestPath, null, config)
    manifestState = 'created_and_uploaded'
  }

  return {
    dir,
    driveRootId,
    categories: [...categories],
    createdFolders,
    manifestState,
  }
}

export async function getReferencesStatus(options = {}) {
  const config = resolveLibraryConfig(options)
  const { dir } = config
  const manifest = await readManifestFile(join(dir, MANIFEST_FILENAME), config)
  const localFiles = await scanLocalReferences(dir)

  const localByPath = new Map(localFiles.map(file => [file.path, file]))
  const manifestByPath = new Map(manifest.entries.map(entry => [entry.path, entry]))

  const unchanged = []
  const newLocal = []
  const modifiedLocal = []
  const missingLocal = []
  const ignoredInManifest = []

  for (const file of localFiles) {
    const existing = manifestByPath.get(file.path)
    if (!existing) {
      newLocal.push(file.path)
      continue
    }
    if (existing.sha256 === file.sha256)
      unchanged.push(file.path)
    else
      modifiedLocal.push(file.path)
  }

  for (const entry of manifest.entries) {
    if (!localByPath.has(entry.path)) {
      if (isTransientIgnoredPath(entry.path))
        ignoredInManifest.push(entry.path)
      else
        missingLocal.push(entry.path)
    }
  }

  return {
    dir,
    driveRootId: manifest.driveRootId,
    unchanged,
    newLocal,
    modifiedLocal,
    missingLocal,
    ignoredInManifest,
  }
}

export function planPush(localFiles, manifest) {
  const manifestByPath = new Map(manifest.entries.map(entry => [entry.path, entry]))
  const localByPath = new Map(localFiles.map(file => [file.path, file]))
  const operations = []
  const missingLocal = []
  const prunedIgnored = []

  for (const file of localFiles) {
    const existing = manifestByPath.get(file.path)
    if (!existing) {
      operations.push({ action: 'upload', file })
      continue
    }
    if (existing.sha256 === file.sha256 && existing.driveFileId)
      operations.push({ action: 'skip', file, existing })
    else
      operations.push({ action: 'update', file, existing })
  }

  for (const entry of manifest.entries) {
    if (!localByPath.has(entry.path)) {
      if (isTransientIgnoredPath(entry.path))
        prunedIgnored.push(entry)
      else
        missingLocal.push(entry)
    }
  }

  return { operations, missingLocal, prunedIgnored }
}

export async function pushReferences(options = {}, runner = createGdriveRunner(options.gdriveBin, { timeoutMs: options.timeoutMs })) {
  const config = resolveLibraryConfig(options)
  const { dir } = config
  const dryRun = Boolean(options.dryRun)
  const writeManifest = options.writeManifest
    ?? ((targetPath, targetManifest, rootDir) => writeManifestFile(targetPath, targetManifest, rootDir, config))
  const manifestPath = join(dir, MANIFEST_FILENAME)
  const manifest = await readManifestFile(manifestPath, config)
  const localFiles = await scanLocalReferences(dir)
  const { operations, missingLocal, prunedIgnored } = planPush(localFiles, manifest)
  const nextCategories = mergeCategories(manifest.categories, config.categories)
  const categoriesChanged = JSON.stringify(nextCategories) !== JSON.stringify(manifest.categories)

  const summary = {
    dir,
    driveRootId: manifest.driveRootId,
    dryRun,
    uploaded: [],
    updated: [],
    skipped: [],
    missingLocal: missingLocal.map(entry => entry.path),
    prunedIgnored: prunedIgnored.map(entry => entry.path),
    manifestUpdated: false,
  }

  const folderCache = new Map()
  const initialRemote = await fetchRemoteManifestSnapshot(runner, manifest.driveRootId, folderCache, config)
  const remoteManifest = initialRemote?.manifest ?? null
  const remoteManifestItem = initialRemote?.item ?? null
  if (remoteManifest) {
    const divergent = findRemoteManifestDivergence(manifest, remoteManifest)
    if (divergent.length > 0) {
      throw new Error(
        `Remote ${MANIFEST_FILENAME} is ahead of local ${MANIFEST_FILENAME} (${divergent.join(', ')}). Run "${config.commandName} pull" first.`,
      )
    }
  }
  const pendingManifestPublish = Boolean(remoteManifest && manifestsDiffer(manifest, remoteManifest, config))

  if (dryRun) {
    for (const op of operations) {
      if (op.action === 'upload')
        summary.uploaded.push(op.file.path)
      else if (op.action === 'update')
        summary.updated.push(op.file.path)
      else
        summary.skipped.push(op.file.path)
    }
    summary.manifestUpdated = (
      summary.uploaded.length > 0
      || summary.updated.length > 0
      || prunedIgnored.length > 0
      || categoriesChanged
      || pendingManifestPublish
    )
    return summary
  }

  const stageDir = join(tmpdir(), `studio-ref-stage-${randomUUID()}`)
  const nextEntries = []
  const stagedDriveFileIds = []
  const supersededDriveFileIds = []
  const now = new Date().toISOString()
  let nextManifestToSave = null
  let remoteCommitted = false

  try {
    for (const op of operations) {
      if (op.action === 'skip') {
        nextEntries.push(op.existing)
        summary.skipped.push(op.file.path)
        continue
      }

      const sourceStat = await lstat(op.file.absPath)
      if (sourceStat.isSymbolicLink() || !sourceStat.isFile())
        throw new Error(`Refusing to upload non-regular file ${op.file.path}`)

      const stagedParent = posix.dirname(op.file.path) === '.' ? stageDir : join(stageDir, ...posix.dirname(op.file.path).split('/'))
      await mkdir(stagedParent, { recursive: true })
      const stagedPath = join(stagedParent, posix.basename(op.file.path))
      await copyFile(op.file.absPath, stagedPath)
      const [stagedStat, stagedSha256] = await Promise.all([lstat(stagedPath), sha256File(stagedPath)])
      if (stagedSha256 !== op.file.sha256)
        throw new Error(`Local file changed during push: ${op.file.path}`)

      const parentDir = posix.dirname(op.file.path)
      const parentFolderId = await ensureDriveSubpath(runner, manifest.driveRootId, parentDir, folderCache)
      const stdout = await runner(['mutate', 'upload', stagedPath, '--parent', parentFolderId, '--json'])
      const driveFileId = extractDriveFileId(stdout, `gdrive mutate upload ${op.file.path}`)
      stagedDriveFileIds.push(driveFileId)

      if (op.action === 'upload') {
        nextEntries.push({
          path: op.file.path,
          category: op.file.category,
          driveFileId,
          sha256: stagedSha256,
          sizeBytes: stagedStat.size,
          updatedAt: now,
        })
        summary.uploaded.push(op.file.path)
        continue
      }

      supersededDriveFileIds.push(op.existing.driveFileId)
      nextEntries.push({
        ...pickOptionalMetadata(op.existing),
        path: op.file.path,
        category: op.file.category,
        driveFileId,
        sha256: stagedSha256,
        sizeBytes: stagedStat.size,
        updatedAt: now,
      })
      summary.updated.push(op.file.path)
    }

    for (const missingEntry of missingLocal)
      nextEntries.push(missingEntry)

    for (const ignoredEntry of prunedIgnored) {
      if (ignoredEntry.driveFileId)
        supersededDriveFileIds.push(ignoredEntry.driveFileId)
    }

    const hasManifestContentUpdate = (
      summary.uploaded.length > 0
      || summary.updated.length > 0
      || prunedIgnored.length > 0
      || categoriesChanged
    )

    if (hasManifestContentUpdate || pendingManifestPublish || !remoteManifest) {
      const latestRemote = await fetchRemoteManifestSnapshot(runner, manifest.driveRootId, new Map(), config)
      const concurrentChange = remoteManifest
        ? (!latestRemote
          || latestRemote.item.id !== remoteManifestItem.id
          || latestRemote.manifest.updatedAt !== remoteManifest.updatedAt
          || manifestsDiffer(remoteManifest, latestRemote.manifest, config))
        : Boolean(latestRemote)
      if (concurrentChange)
        throw new Error(`Remote ${MANIFEST_FILENAME} changed concurrently during push. Run "${config.commandName} pull" first.`)
    }

    if (hasManifestContentUpdate) {
      const nextManifest = validateManifest({
        ...manifest,
        categories: nextCategories,
        updatedAt: now,
        entries: nextEntries,
      }, config)
      const tempManifestDir = join(tmpdir(), `studio-ref-manifest-${randomUUID()}`)
      let tempManifestCreated = false
      try {
        await mkdir(tempManifestDir, { recursive: true })
        tempManifestCreated = true
        const tempManifestPath = join(tempManifestDir, MANIFEST_FILENAME)
        await writeFile(tempManifestPath, `${JSON.stringify(nextManifest, null, 2)}\n`, 'utf8')
        await publishManifestToDrive(runner, manifest.driveRootId, tempManifestPath, remoteManifestItem?.id ?? null, config)
        remoteCommitted = true
        nextManifestToSave = nextManifest
        summary.manifestUpdated = true
      }
      finally {
        if (tempManifestCreated) {
          try {
            await rm(tempManifestDir, { recursive: true, force: true })
          }
          catch {}
        }
      }
    }
    else if (pendingManifestPublish || !remoteManifest) {
      await publishManifestToDrive(runner, manifest.driveRootId, manifestPath, remoteManifestItem?.id ?? null, config)
      remoteCommitted = true
      summary.manifestUpdated = true
    }
  }
  catch (error) {
    if (!remoteCommitted && !error?.ambiguousCommit) {
      for (const stagedId of stagedDriveFileIds) {
        try {
          await runner(['mutate', 'trash', stagedId])
        }
        catch {}
      }
    }
    throw error
  }
  finally {
    try {
      await rm(stageDir, { recursive: true, force: true })
    }
    catch {}
  }

  const activeDriveFileIds = new Set(nextEntries.map(entry => entry.driveFileId))
  for (const oldFileId of supersededDriveFileIds) {
    if (activeDriveFileIds.has(oldFileId))
      continue
    try {
      await runner(['mutate', 'trash', oldFileId])
    }
    catch {}
  }

  if (nextManifestToSave)
    await writeManifest(manifestPath, nextManifestToSave, dir)

  return summary
}

export function planPull(localFiles, remoteManifest, { force = false, localManifest } = {}) {
  const localByPath = new Map(localFiles.map(file => [file.path, file]))
  const baselineByPath = new Map((localManifest?.entries ?? []).map(entry => [normalizeRelativePath(entry.path), entry]))
  const operations = []
  const conflicts = []

  for (const entry of remoteManifest.entries) {
    const path = normalizeRelativePath(entry.path)
    const local = localByPath.get(path)
    if (!local) {
      operations.push({ action: 'download', entry, expectedLocalSha256: null })
      continue
    }
    if (local.sha256 === entry.sha256) {
      operations.push({ action: 'skip', entry })
      continue
    }
    const baseline = baselineByPath.get(path)
    if (force || (baseline && local.sha256 === baseline.sha256)) {
      operations.push({ action: 'overwrite', entry, expectedLocalSha256: local.sha256 })
      continue
    }
    conflicts.push({
      path,
      localSha256: local.sha256,
      remoteSha256: entry.sha256,
    })
  }

  return { operations, conflicts }
}

async function installFileExclusive(srcPath, destPath, fsOps = { copyFile, link }) {
  try {
    await fsOps.link(srcPath, destPath)
  }
  catch (linkError) {
    if (linkError?.code === 'EPERM' || linkError?.code === 'EXDEV' || linkError?.code === 'ENOTSUP') {
      await fsOps.copyFile(srcPath, destPath, fsConstants.COPYFILE_EXCL)
      return
    }
    throw linkError
  }
}

export async function pullReferences(options = {}, runner = createGdriveRunner(options.gdriveBin, { timeoutMs: options.timeoutMs })) {
  const config = resolveLibraryConfig(options)
  const { dir } = config
  const dryRun = Boolean(options.dryRun)
  const force = Boolean(options.force)
  const fsOps = options.fsOps ?? { copyFile, link }
  const manifestPath = join(dir, MANIFEST_FILENAME)

  const localManifest = await tryReadManifestFile(manifestPath, config)
  const driveRootId = options.driveRootId?.trim() || localManifest?.driveRootId
  assert(driveRootId, `No driveRootId found. Run "${config.commandName} init" or pass --drive-root-id.`)

  const remoteManifestItem = await findRemoteManifestItem(runner, driveRootId, new Map())
  assert(remoteManifestItem, `Remote ${MANIFEST_FILENAME} not found in Google Drive folder ${driveRootId}.`)

  const tempDir = join(tmpdir(), `studio-ref-pull-${randomUUID()}`)
  await mkdir(tempDir, { recursive: true })
  let remoteManifest
  try {
    const downloadedManifestPath = await downloadDriveFileToTemp(runner, remoteManifestItem.id, tempDir)
    remoteManifest = validateManifest(JSON.parse(await readFile(downloadedManifestPath, 'utf8')), config)
    if (remoteManifest.driveRootId !== driveRootId)
      throw new Error(`Remote manifest driveRootId (${remoteManifest.driveRootId}) does not match folder (${driveRootId})`)
  }
  finally {
    await rm(tempDir, { recursive: true, force: true })
  }

  const localFiles = await scanLocalReferences(dir)
  const { operations, conflicts } = planPull(localFiles, remoteManifest, { force, localManifest })

  const summary = {
    dir,
    driveRootId,
    dryRun,
    force,
    downloaded: [],
    overwritten: [],
    skipped: [],
    conflicts,
    hasConflicts: conflicts.length > 0,
    manifestUpdated: false,
  }

  if (conflicts.length > 0 && !force)
    return summary

  if (dryRun) {
    for (const op of operations) {
      if (op.action === 'download')
        summary.downloaded.push(op.entry.path)
      else if (op.action === 'overwrite')
        summary.overwritten.push(op.entry.path)
      else
        summary.skipped.push(op.entry.path)
    }
    return summary
  }

  await mkdir(dir, { recursive: true })

  for (const op of operations) {
    if (op.action === 'skip') {
      summary.skipped.push(op.entry.path)
      continue
    }

    const destPath = resolve(dir, ...op.entry.path.split('/'))
    const realRoot = await realpath(dir)
    const destParent = dirname(destPath)
    await mkdir(destParent, { recursive: true })
    const realParent = await realpath(destParent)
    assertInsideRoot(realRoot, realParent, op.entry.path)

    const tempFile = await downloadDriveFileToTemp(runner, op.entry.driveFileId, destParent)
    let backupPath
    try {
      const actualSha = await sha256File(tempFile)
      if (actualSha.toLowerCase() !== op.entry.sha256.toLowerCase())
        throw new Error(`SHA-256 mismatch for ${op.entry.path}: expected ${op.entry.sha256}, got ${actualSha}`)
      if (!force) {
        if (op.expectedLocalSha256 === null) {
          let exists = true
          try {
            await lstat(destPath)
          }
          catch (statError) {
            if (statError?.code === 'ENOENT')
              exists = false
            else
              throw statError
          }
          if (exists)
            throw new Error(`Local file changed during pull: ${op.entry.path}`)
          await options.onBeforeInstall?.(op)
          try {
            await installFileExclusive(tempFile, destPath, fsOps)
          }
          catch (installError) {
            if (installError?.code === 'EEXIST')
              throw new Error(`Local file changed during pull: ${op.entry.path}`)
            throw installError
          }
          await rm(tempFile, { force: true }).catch(() => {})
        }
        else {
          let currentStat
          try {
            currentStat = await lstat(destPath)
          }
          catch (statError) {
            if (statError?.code === 'ENOENT')
              throw new Error(`Local file changed during pull: ${op.entry.path}`)
            throw statError
          }
          if (currentStat.isSymbolicLink() || !currentStat.isFile())
            throw new Error(`Local file changed during pull: ${op.entry.path}`)

          // Move destination to a temporary backup before hashing so concurrent edits between verify and swap cannot be clobbered.
          const candidateBackup = join(destParent, `.tmp-backup-${process.pid}-${randomUUID()}`)
          await rename(destPath, candidateBackup)
          backupPath = candidateBackup
          const currentLocalSha = await sha256File(backupPath)
          await options.onDuringOverwriteVerify?.(op)
          if (currentLocalSha !== op.expectedLocalSha256)
            throw new Error(`Local file changed during pull: ${op.entry.path}`)
          try {
            await installFileExclusive(tempFile, destPath, fsOps)
          }
          catch (installError) {
            if (installError?.code === 'EEXIST')
              throw new Error(`Local file changed during pull: ${op.entry.path}`)
            throw installError
          }
          await rm(backupPath, { force: true }).catch(() => {})
          backupPath = undefined
          await rm(tempFile, { force: true }).catch(() => {})
        }
      }
      else {
        await rename(tempFile, destPath)
      }
    }
    catch (error) {
      await rm(tempFile, { force: true }).catch(() => {})
      if (backupPath) {
        try {
          await installFileExclusive(backupPath, destPath, fsOps)
          await rm(backupPath, { force: true }).catch(() => {})
        }
        catch {
          const baseMessage = error instanceof Error ? error.message : String(error)
          throw new Error(`${baseMessage} (original file preserved at ${backupPath})`, { cause: error })
        }
      }
      throw error
    }

    if (op.action === 'overwrite')
      summary.overwritten.push(op.entry.path)
    else
      summary.downloaded.push(op.entry.path)
  }

  await writeManifestFile(manifestPath, remoteManifest, dir, config)
  summary.manifestUpdated = true
  return summary
}

function parseCliArgs(argv, defaults = {}) {
  const args = argv.filter(arg => arg !== '--')
  const command = args[0] && !args[0].startsWith('-') ? args[0] : null
  const flags = {
    dir: defaults.defaultDir ?? DEFAULT_REFERENCE_DIR,
    videosFolderName: defaults.videosFolderName ?? DEFAULT_VIDEOS_FOLDER_NAME,
    driveRootId: undefined,
    gdriveBin: undefined,
    timeoutMs: undefined,
    dryRun: false,
    force: false,
    json: false,
  }

  for (let i = command ? 1 : 0; i < args.length; i += 1) {
    const token = args[i]
    if (token === '--dry-run') {
      flags.dryRun = true
    }
    else if (token === '--force') {
      flags.force = true
    }
    else if (token === '--json') {
      flags.json = true
    }
    else if (token === '--help' || token === '-h') {
      flags.help = true
    }
    else if (token === '--dir' || token === '--drive-root-id' || token === '--videos-folder-name' || token === '--gdrive-bin' || token === '--timeout-ms') {
      const value = args[i + 1]
      assert(value && !value.startsWith('--'), `Missing value for ${token}`)
      if (token === '--dir') {
        flags.dir = value
      }
      else if (token === '--drive-root-id') {
        flags.driveRootId = value
      }
      else if (token === '--videos-folder-name') {
        flags.videosFolderName = value
      }
      else if (token === '--timeout-ms') {
        const parsedTimeout = Number(value)
        assert(Number.isInteger(parsedTimeout) && parsedTimeout > 0, `Invalid value for --timeout-ms: ${value}`)
        flags.timeoutMs = parsedTimeout
      }
      else {
        flags.gdriveBin = value
      }
      i += 1
    }
    else {
      throw new Error(`Unknown option: ${token}`)
    }
  }

  return { command, flags }
}

function printHumanSummary(command, result, config = {}) {
  const label = config.label ?? 'Reference'
  const lowerLabel = label.toLowerCase()
  if (command === 'init') {
    process.stdout.write(`Initialized ${lowerLabel}s at ${result.dir} (Drive folder ${result.driveRootId}, manifest: ${result.manifestState})\n`)
    if (result.createdFolders.length > 0)
      process.stdout.write(`Created Drive folders: ${result.createdFolders.join(', ')}\n`)
    return
  }

  if (command === 'status') {
    process.stdout.write(`${label} status for ${result.dir} (Drive folder ${result.driveRootId})\n`)
    process.stdout.write(`- unchanged: ${result.unchanged.length}\n`)
    process.stdout.write(`- new local: ${result.newLocal.length}${result.newLocal.length ? ` (${result.newLocal.join(', ')})` : ''}\n`)
    process.stdout.write(`- modified local: ${result.modifiedLocal.length}${result.modifiedLocal.length ? ` (${result.modifiedLocal.join(', ')})` : ''}\n`)
    process.stdout.write(`- missing local: ${result.missingLocal.length}${result.missingLocal.length ? ` (${result.missingLocal.join(', ')})` : ''}\n`)
    if (result.ignoredInManifest?.length > 0)
      process.stdout.write(`- ignored in manifest (will prune on push): ${result.ignoredInManifest.length} (${result.ignoredInManifest.join(', ')})\n`)
    return
  }

  if (command === 'push') {
    const prefix = result.dryRun ? '[dry-run] ' : ''
    process.stdout.write(`${prefix}Push summary for ${result.dir} -> Drive ${result.driveRootId}\n`)
    process.stdout.write(`- uploaded: ${result.uploaded.length}\n`)
    process.stdout.write(`- updated: ${result.updated.length}\n`)
    process.stdout.write(`- skipped: ${result.skipped.length}\n`)
    if (result.prunedIgnored?.length > 0)
      process.stdout.write(`- pruned ignored: ${result.prunedIgnored.length} (${result.prunedIgnored.join(', ')})\n`)
    if (result.missingLocal.length > 0)
      process.stdout.write(`- missing local (kept on Drive): ${result.missingLocal.join(', ')}\n`)
    return
  }

  if (command === 'pull') {
    if (result.hasConflicts) {
      process.stderr.write(`Conflicts detected in ${result.dir} (pass --force to overwrite local files):\n`)
      for (const conflict of result.conflicts)
        process.stderr.write(`- ${conflict.path} (local ${conflict.localSha256.slice(0, 12)} != remote ${conflict.remoteSha256.slice(0, 12)})\n`)
      return
    }
    const prefix = result.dryRun ? '[dry-run] ' : ''
    process.stdout.write(`${prefix}Pull summary for Drive ${result.driveRootId} -> ${result.dir}\n`)
    process.stdout.write(`- downloaded: ${result.downloaded.length}\n`)
    process.stdout.write(`- overwritten: ${result.overwritten.length}\n`)
    process.stdout.write(`- skipped: ${result.skipped.length}\n`)
  }
}

export async function runCli(argv = process.argv.slice(2), libraryDefaults = {}) {
  const { command, flags } = parseCliArgs(argv, libraryDefaults)
  const mergedOptions = {
    ...libraryDefaults,
    ...flags,
  }
  const config = resolveLibraryConfig(mergedOptions)

  if (flags.help || !command) {
    process.stdout.write(
      `Usage: ${config.commandName} <init|status|push|pull> [options]\n`
      + `Options:\n`
      + `  --dir <path>                 Local directory (default: ${config.defaultDir})\n`
      + `  --drive-root-id <id>         Explicit Google Drive folder ID\n`
      + `  --videos-folder-name <name>  Root Drive folder name (default: ${config.videosFolderName})\n`
      + `  --gdrive-bin <path>          Override gdrive CLI binary path\n`
      + `  --timeout-ms <ms>            Per-command gdrive CLI timeout in ms (default: ${DEFAULT_GDRIVE_TIMEOUT_MS})\n`
      + `  --dry-run                    Plan push/pull without mutating files or Drive\n`
      + `  --force                      Overwrite conflicting local files during pull\n`
      + `  --json                       Print JSON output\n`,
    )
    return 0
  }

  let result
  if (command === 'init')
    result = await initReferences(mergedOptions)
  else if (command === 'status')
    result = await getReferencesStatus(mergedOptions)
  else if (command === 'push')
    result = await pushReferences(mergedOptions)
  else if (command === 'pull')
    result = await pullReferences(mergedOptions)
  else
    throw new Error(`Unknown command: ${command}`)

  if (flags.json)
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`)
  else
    printHumanSummary(command, result, config)

  if (command === 'pull' && result.hasConflicts)
    return 1
  return 0
}

const isEntrypoint = process.argv[1] && pathToFileURL(fileURLToPath(import.meta.url)).href === pathToFileURL(resolve(process.argv[1])).href
if (isEntrypoint) {
  runCli().then((code) => {
    if (code !== 0)
      process.exitCode = code
  }).catch((error) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
    process.exitCode = 1
  })
}
