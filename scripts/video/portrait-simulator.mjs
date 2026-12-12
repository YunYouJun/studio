#!/usr/bin/env node
import { createReadStream } from 'node:fs'
import { readdir, realpath, stat } from 'node:fs/promises'
import http from 'node:http'
import { extname, join, relative, resolve } from 'node:path'
import process from 'node:process'
import { fileURLToPath, pathToFileURL } from 'node:url'

const DEFAULT_REPO_ROOT = resolve(dirnameFromMeta(), '../..')
const DEFAULT_PORT = 4179

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
}

function dirnameFromMeta() {
  return resolve(fileURLToPath(import.meta.url), '..')
}

export function getMediaKind(filePath) {
  const ext = extname(filePath).toLowerCase()
  if (ext === '.mp4' || ext === '.webm' || ext === '.mov')
    return 'video'
  if (ext === '.png' || ext === '.jpg' || ext === '.jpeg' || ext === '.webp')
    return 'image'
  return null
}

/** Check the relative path first. Check real paths again before listing or streaming. */
export function resolveSafeMediaPath(repoRoot, requestedPath) {
  if (typeof requestedPath !== 'string' || !requestedPath.trim())
    return null
  const root = resolve(repoRoot)
  const resolved = resolve(root, requestedPath.replace(/^\/+/, ''))
  const rel = relative(root, resolved)
  if (!rel || rel.startsWith('..') || rel.includes('\0'))
    return null
  return resolved
}

async function canPreview(root, path, extraPaths) {
  const rel = relative(root, path).replaceAll('\\', '/')
  const allowed = (rel.startsWith('.studio/videos/') && rel.includes('/renders/') && getMediaKind(path) === 'video')
    || (rel.startsWith('.studio/publish/') && rel.includes('/qa/'))
    || extraPaths.some(item => resolveSafeMediaPath(root, item) === path)
  if (!allowed || !getMediaKind(path))
    return false
  const actual = await realpath(path).catch(() => null)
  return actual !== null && actual === resolve(await realpath(root), rel)
}

async function collectFiles(dir, predicate) {
  const results = []
  let entries = []
  try {
    entries = await readdir(dir, { withFileTypes: true })
  }
  catch {
    return results
  }

  for (const entry of entries) {
    const fullPath = join(dir, entry.name)
    if (entry.isDirectory()) {
      results.push(...await collectFiles(fullPath, predicate))
    }
    else if (entry.isFile() && predicate(fullPath)) {
      results.push(fullPath)
    }
  }
  return results
}

/** Discover portrait renders and QA stills inside `.studio/` sorted by mtime descending. */
export async function discoverStudioMedia(repoRoot = DEFAULT_REPO_ROOT, extraPaths = []) {
  const root = resolve(repoRoot)
  const candidates = new Set()

  for (const p of extraPaths) {
    const safe = resolveSafeMediaPath(root, p)
    if (safe && getMediaKind(safe))
      candidates.add(safe)
  }

  const videoRenders = await collectFiles(join(root, '.studio/videos'), (file) => {
    const rel = relative(root, file)
    return rel.includes('/renders/') && getMediaKind(file) === 'video'
  })
  const qaImages = await collectFiles(join(root, '.studio/publish'), (file) => {
    const rel = relative(root, file)
    return rel.includes('/qa/') && getMediaKind(file) !== null
  })

  for (const file of [...videoRenders, ...qaImages])
    candidates.add(file)

  const entries = []
  for (const fullPath of candidates) {
    try {
      if (!await canPreview(root, fullPath, extraPaths))
        continue
      const info = await stat(fullPath)
      if (!info.isFile())
        continue
      const rel = relative(root, fullPath).replace(/\\/g, '/')
      entries.push({
        label: rel,
        kind: getMediaKind(fullPath),
        url: `/media?path=${encodeURIComponent(rel)}`,
        mtimeMs: info.mtimeMs,
        size: info.size,
      })
    }
    catch {
      // Ignore vanished files
    }
  }

  entries.sort((a, b) => {
    if (a.kind !== b.kind)
      return a.kind === 'video' ? -1 : 1
    return b.mtimeMs - a.mtimeMs
  })

  return entries
}

async function serveMediaFile(req, res, filePath) {
  const info = await stat(filePath)
  const total = info.size
  const ext = extname(filePath).toLowerCase()
  const contentType = MIME_TYPES[ext] || 'application/octet-stream'
  const rangeHeader = req.headers.range

  if (rangeHeader) {
    const match = rangeHeader.match(/bytes=(\d*)-(\d*)/)
    if (!match) {
      res.writeHead(416, { 'Content-Range': `bytes */${total}` })
      res.end()
      return
    }
    const start = match[1] ? Number.parseInt(match[1], 10) : 0
    const end = match[2] ? Math.min(total - 1, Number.parseInt(match[2], 10)) : total - 1
    if (start >= total || start > end) {
      res.writeHead(416, { 'Content-Range': `bytes */${total}` })
      res.end()
      return
    }
    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${total}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': String(end - start + 1),
      'Content-Type': contentType,
      'Cache-Control': 'no-store',
    })
    createReadStream(filePath, { start, end }).pipe(res)
    return
  }

  res.writeHead(200, {
    'Accept-Ranges': 'bytes',
    'Content-Length': String(total),
    'Content-Type': contentType,
    'Cache-Control': 'no-store',
  })
  createReadStream(filePath).pipe(res)
}

export function createPortraitSimulatorServer(options = {}) {
  const repoRoot = resolve(options.repoRoot || DEFAULT_REPO_ROOT)
  const htmlPath = join(repoRoot, 'tools/portrait-preview/index.html')
  const extraPaths = options.extraPaths ?? []

  return http.createServer(async (req, res) => {
    try {
      const reqUrl = new URL(req.url || '/', 'http://127.0.0.1')
      if (reqUrl.pathname === '/' || reqUrl.pathname === '/index.html') {
        await serveMediaFile(req, res, htmlPath)
        return
      }
      if (reqUrl.pathname === '/api/media') {
        const items = await discoverStudioMedia(repoRoot, extraPaths)
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
        })
        res.end(JSON.stringify(items))
        return
      }
      if (reqUrl.pathname === '/media') {
        const requested = reqUrl.searchParams.get('path') || ''
        const safePath = resolveSafeMediaPath(repoRoot, requested)
        if (!safePath || !await canPreview(repoRoot, safePath, extraPaths)) {
          res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' })
          res.end('Forbidden path')
          return
        }
        await serveMediaFile(req, res, safePath)
        return
      }
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
      res.end('Not found')
    }
    catch (error) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' })
      res.end(error?.message || 'Server error')
    }
  })
}

function parseCliArgs(argv) {
  let port = DEFAULT_PORT
  const extraPaths = []
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--port' && argv[i + 1]) {
      port = Number.parseInt(argv[++i], 10) || DEFAULT_PORT
    }
    else if (!arg.startsWith('-')) {
      extraPaths.push(arg)
    }
  }
  return { port, extraPaths }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { port, extraPaths } = parseCliArgs(process.argv.slice(2))
  const server = createPortraitSimulatorServer({ extraPaths })
  server.listen(port, '127.0.0.1', () => {
    const addr = server.address()
    const boundPort = typeof addr === 'object' && addr ? addr.port : port
    console.log(`Studio Portrait Occlusion Simulator running at http://127.0.0.1:${boundPort}/`)
    if (extraPaths[0]) {
      console.log(`Direct link: http://127.0.0.1:${boundPort}/?src=${encodeURIComponent(`/media?path=${encodeURIComponent(extraPaths[0])}`)}`)
    }
  })
}
