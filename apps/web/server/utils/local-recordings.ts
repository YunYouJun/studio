import type { Dirent } from 'node:fs'
import type { LocalRecordingExports } from '../../shared/local-recording-types'
import type { TeleprompterExport } from '../../shared/teleprompter-types'
import { Buffer } from 'node:buffer'
import { constants } from 'node:fs'
import { open, readdir, realpath } from 'node:fs/promises'
import { isAbsolute, join, relative, sep } from 'node:path'
import { createError } from 'h3'
import { localRecordingExportSchema, localRecordingIdSchema } from './local-recording-schemas'

function isMissing(error: unknown): boolean {
  return !!error && typeof error === 'object' && 'code' in error && (error.code === 'ENOENT' || error.code === 'ENOTDIR')
}

function invalidExport() {
  return createError({ statusCode: 400, statusMessage: 'Local recording export is invalid or unavailable' })
}

async function exportRoot(repositoryRoot: string): Promise<string> {
  if (!isAbsolute(repositoryRoot))
    throw invalidExport()
  try {
    const root = join(await realpath(repositoryRoot), '.studio/videos')
    if (await realpath(root) !== root)
      throw invalidExport()
    return root
  }
  catch (error) {
    if (isMissing(error))
      throw createError({ statusCode: 404, statusMessage: 'Local recording export was not found' })
    throw invalidExport()
  }
}

async function readExport(root: string, id: string) {
  if (!localRecordingIdSchema.safeParse(id).success)
    throw createError({ statusCode: 400, statusMessage: 'Invalid local recording export ID' })
  try {
    const path = await realpath(join(root, id, 'teleprompter-data.json'))
    const within = relative(root, path)
    if (!within || isAbsolute(within) || within === '..' || within.startsWith(`..${sep}`))
      throw invalidExport()
    const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW)
    try {
      const info = await file.stat()
      const maximum = 1024 * 1024
      if (!info.isFile() || info.size > maximum)
        throw invalidExport()
      const bytes = Buffer.alloc(maximum + 1)
      let length = 0
      while (length < bytes.length) {
        const { bytesRead } = await file.read(bytes, length, bytes.length - length, length)
        if (!bytesRead)
          break
        length += bytesRead
      }
      if (length > maximum)
        throw invalidExport()
      const data = localRecordingExportSchema.parse(JSON.parse(bytes.subarray(0, length).toString('utf8')))
      return { data, updatedAt: info.mtime.toISOString() }
    }
    finally { await file.close() }
  }
  catch (error) {
    if (isMissing(error))
      throw createError({ statusCode: 404, statusMessage: 'Local recording export was not found' })
    throw invalidExport()
  }
}

export async function readLocalRecordingExport(repositoryRoot: string, id: string): Promise<TeleprompterExport> {
  if (!localRecordingIdSchema.safeParse(id).success)
    throw createError({ statusCode: 400, statusMessage: 'Invalid local recording export ID' })
  return (await readExport(await exportRoot(repositoryRoot), id)).data
}

export async function listLocalRecordingExports(repositoryRoot: string): Promise<LocalRecordingExports> {
  const result: LocalRecordingExports = { exports: [], warnings: [] }
  let root: string
  let entries: Dirent[]
  try {
    root = await exportRoot(repositoryRoot)
    entries = await readdir(root, { encoding: 'utf8', withFileTypes: true })
  }
  catch (error) {
    if (!(error && typeof error === 'object' && 'statusCode' in error && error.statusCode === 404))
      result.warnings.push({ code: 'unavailable', message: '本机录音导出目录暂不可读取。' })
    return result
  }
  for (const entry of entries) {
    if (!entry.isDirectory() && !entry.isSymbolicLink())
      continue
    if (!localRecordingIdSchema.safeParse(entry.name).success) {
      result.warnings.push({ code: 'invalid_id', message: '有一个导出目录名称无效，未加载。' })
      continue
    }
    try {
      const { data, updatedAt } = await readExport(root, entry.name)
      result.exports.push({
        id: entry.name,
        label: data.title ?? entry.name,
        sourceRevision: data.sourceRevision,
        sourceUrl: data.sourceUrl,
        counts: { author: data.counts.author.segments, xiaoyun: data.counts.xiaoyun.segments, candidates: data.segments.filter(segment => segment.candidate).length },
        updatedAt,
      })
    }
    catch (error) {
      if (!(error && typeof error === 'object' && 'statusCode' in error && error.statusCode === 404))
        result.warnings.push({ id: entry.name, code: 'invalid_export', message: '这份导出无法读取或未通过校验，请重新核对导出文件。' })
    }
  }
  result.exports.sort((left, right) => right.updatedAt.localeCompare(left.updatedAt) || left.id.localeCompare(right.id))
  return result
}
