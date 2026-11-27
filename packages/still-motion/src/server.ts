import type { IncomingMessage, ServerResponse } from 'node:http'
import type { PreviewFile } from './types'
import { Buffer } from 'node:buffer'
import { randomUUID } from 'node:crypto'
import { readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { extname } from 'node:path'
import { gzipSync } from 'node:zlib'
import { loadProjectState, resolveSafeAsset, sha256 } from './project'
import { parseDirector } from './schema'

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message)
  }
}

export interface PreviewServerOptions {
  rigPath: string
  directorPath?: string
  assetRoot?: string
  audioPath?: string
  previewFiles?: ReadonlyMap<string, PreviewFile>
}

const MIME_MAP: Record<string, string> = {
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.json': 'application/json',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.ogg': 'audio/ogg',
}

async function readJson(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = []
  let length = 0
  for await (const chunk of request) {
    length += chunk.length
    if (length > 256 * 1024)
      throw new HttpError(413, '配置文件过大')
    chunks.push(chunk)
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

export async function createPreviewServer(options: PreviewServerOptions) {
  const previewFiles = options.previewFiles ?? new Map<string, PreviewFile>()
  let saving = false

  function sendText(request: IncomingMessage, response: ServerResponse, status: number, contentType: string, body: string) {
    const compressed = body.length > 1024 && /\bgzip\b/u.test(request.headers['accept-encoding'] || '')
    response.writeHead(status, {
      'Content-Type': contentType,
      'Cache-Control': 'no-store',
      'Vary': 'Accept-Encoding',
      ...(compressed ? { 'Content-Encoding': 'gzip' } : {}),
    })
    response.end(compressed ? gzipSync(body) : body)
  }

  return createServer(async (request, response) => {
    try {
      const path = request.url?.split('?')[0] || '/'
      const method = request.method || 'GET'
      if (!/^(?:127\.0\.0\.1|localhost)(?::\d+)?$/u.test(request.headers.host || ''))
        throw new HttpError(403, '预览仅接受本机地址')

      if (method !== 'GET') {
        if (request.headers['x-still-motion-preview'] !== '1')
          throw new HttpError(403, '请通过本地工作台页面操作')
        const origin = request.headers.origin
        if (origin && origin !== `http://${request.headers.host}`)
          throw new HttpError(403, '预览来源不匹配')
      }

      const previewFile = previewFiles.get(path)
      if (previewFile && method === 'GET') {
        sendText(request, response, 200, previewFile.contentType, previewFile.content)
        return
      }

      const hasAudio = Boolean(options.audioPath)
      if (path === '/state' && method === 'GET') {
        const state = await loadProjectState(options.rigPath, options.directorPath, options.assetRoot, hasAudio)
        sendText(request, response, 200, 'application/json', JSON.stringify(state))
        return
      }

      if (path === '/director' && method === 'PUT') {
        if (saving)
          throw new HttpError(409, '保存正在进行，请稍后重试')
        saving = true
        try {
          const state = await loadProjectState(options.rigPath, options.directorPath, options.assetRoot, hasAudio)
          const input = await readJson(request) as { director: unknown, expectedHash: unknown }
          const director = parseDirector(input.director)
          const text = `${JSON.stringify(director, null, 2)}\n`
          const temporary = `${state.directorPath}.${randomUUID()}.tmp`
          try {
            await writeFile(temporary, text, { flag: 'wx' })
            const currentHash = sha256(await readFile(state.directorPath))
            if (currentHash !== input.expectedHash)
              throw new HttpError(409, '配置文件已被 Codex 或其他页面修改，请先重新载入文件')
            await rename(temporary, state.directorPath)
          }
          finally {
            await rm(temporary, { force: true })
          }
          sendText(request, response, 200, 'application/json', JSON.stringify({ hash: sha256(text), director }))
        }
        finally {
          saving = false
        }
        return
      }

      if (method === 'GET' && path.startsWith('/asset/')) {
        const rel = decodeURIComponent(path.slice('/asset/'.length))
        const state = await loadProjectState(options.rigPath, options.directorPath, options.assetRoot, hasAudio)
        let absPath: string
        try {
          absPath = resolveSafeAsset(state.assetRoot, rel)
        }
        catch {
          throw new HttpError(403, '拒绝访问资产目录之外的路径')
        }
        const buf = await readFile(absPath).catch(() => {
          throw new HttpError(404, `找不到素材文件: ${rel}`)
        })
        const mime = MIME_MAP[extname(absPath).toLowerCase()] || 'application/octet-stream'
        response.writeHead(200, { 'Content-Type': mime, 'Cache-Control': 'no-store' })
        response.end(buf)
        return
      }

      if (method === 'GET' && path === '/audio' && options.audioPath) {
        const info = await stat(options.audioPath).catch(() => {
          throw new HttpError(404, '找不到音频文件')
        })
        const mime = MIME_MAP[extname(options.audioPath).toLowerCase()] || 'audio/wav'
        const raw = await readFile(options.audioPath)
        const range = request.headers.range
        if (range) {
          const match = /^bytes=(\d+)-(\d*)$/u.exec(range)
          if (match) {
            const start = Number(match[1])
            const end = match[2] ? Math.min(info.size - 1, Number(match[2])) : info.size - 1
            if (start < info.size && end >= start) {
              response.writeHead(206, {
                'Content-Type': mime,
                'Content-Range': `bytes ${start}-${end}/${info.size}`,
                'Accept-Ranges': 'bytes',
                'Content-Length': String(end - start + 1),
              })
              response.end(raw.subarray(start, end + 1))
              return
            }
          }
        }
        response.writeHead(200, {
          'Content-Type': mime,
          'Accept-Ranges': 'bytes',
          'Content-Length': String(raw.length),
        })
        response.end(raw)
        return
      }

      throw new HttpError(404, '找不到页面')
    }
    catch (error) {
      const status = error instanceof HttpError ? error.status : 400
      sendText(request, response, status, 'application/json', JSON.stringify({
        error: error instanceof Error ? error.message : '请求失败',
      }))
    }
  })
}
