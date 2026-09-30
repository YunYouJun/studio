import type { IncomingMessage, ServerResponse } from 'node:http'
import type { CharacterAssets, PreviewFile } from './types'
import { Buffer } from 'node:buffer'
import { randomUUID } from 'node:crypto'
import { readFile, rename, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { gzipSync } from 'node:zlib'
import { sha256 } from './assets'
import { buildComposition, compileSvg } from './compiler'
import { gsapRuntime, loadMotion } from './project'
import { parseMotion } from './schema'

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message)
  }
}

async function readJson(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = []
  let length = 0
  for await (const chunk of request) {
    length += chunk.length
    if (length > 256 * 1024)
      throw new HttpError(413, '动作文件过大')
    chunks.push(chunk)
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

export async function createPreviewServer(assets: CharacterAssets, configPath: string, previewFiles: ReadonlyMap<string, PreviewFile> = new Map()) {
  const gsap = await gsapRuntime()
  const { maps } = compileSvg(assets)
  let saving = false
  function send(request: IncomingMessage, response: ServerResponse, status: number, contentType: string, body: string) {
    const compressed = body.length > 1024 && /\bgzip\b/u.test(request.headers['accept-encoding'] || '')
    response.writeHead(status, { 'Content-Type': contentType, 'Cache-Control': 'no-store', 'Vary': 'Accept-Encoding', ...(compressed ? { 'Content-Encoding': 'gzip' } : {}) })
    response.end(compressed ? gzipSync(body) : body)
  }
  return createServer(async (request, response) => {
    try {
      const path = request.url?.split('?')[0]
      const method = request.method || 'GET'
      if (!/^(?:127\.0\.0\.1|localhost)(?::\d+)?$/u.test(request.headers.host || ''))
        throw new HttpError(403, '预览仅接受本机地址')
      if (method !== 'GET') {
        if (request.headers['x-xiaoyun-preview'] !== '1')
          throw new HttpError(403, '请通过本地预览页面操作')
        const origin = request.headers.origin
        if (origin && origin !== `http://${request.headers.host}`)
          throw new HttpError(403, '预览来源不匹配')
      }
      const previewFile = path ? previewFiles.get(path) : undefined
      if (previewFile && method === 'GET') {
        send(request, response, 200, previewFile.contentType, previewFile.content)
      }
      else if (path === '/state' && method === 'GET') {
        const state = await loadMotion(configPath)
        buildComposition(assets, state.motion)
        send(request, response, 200, 'application/json', JSON.stringify(state))
      }
      else if (path === '/composition' && (method === 'GET' || method === 'POST')) {
        const motion = method === 'GET' ? (await loadMotion(configPath)).motion : parseMotion(await readJson(request))
        send(request, response, 200, 'text/html; charset=utf-8', buildComposition(assets, motion).html)
      }
      else if (path === '/config' && method === 'PUT') {
        if (saving)
          throw new HttpError(409, '保存正在进行，请稍后重试')
        saving = true
        try {
          const input = await readJson(request) as { motion: unknown, expectedHash: unknown }
          const motion = parseMotion(input.motion)
          buildComposition(assets, motion)
          const text = `${JSON.stringify(motion, null, 2)}\n`
          const temporary = `${configPath}.${randomUUID()}.tmp`
          try {
            await writeFile(temporary, text, { flag: 'wx' })
            if (sha256(await readFile(configPath)) !== input.expectedHash)
              throw new HttpError(409, '文件已被 Codex 或其他预览修改，请重新载入文件')
            await rename(temporary, configPath)
          }
          finally {
            await rm(temporary, { force: true })
          }
          send(request, response, 200, 'application/json', JSON.stringify({ hash: sha256(text) }))
        }
        finally {
          saving = false
        }
      }
      else if (path === '/assets/gsap.min.js' && method === 'GET') {
        send(request, response, 200, 'text/javascript', gsap)
      }
      else if (method === 'GET' && path?.startsWith('/assets/') && path.endsWith('-map.svg')) {
        const name = path.slice('/assets/'.length, -'-map.svg'.length)
        if (!Object.hasOwn(maps, name))
          throw new HttpError(404, '找不到资源')
        send(request, response, 200, 'image/svg+xml', maps[name])
      }
      else {
        throw new HttpError(404, '找不到页面')
      }
    }
    catch (error) {
      const status = error instanceof HttpError ? error.status : 400
      send(request, response, status, 'application/json', JSON.stringify({ error: error instanceof Error ? error.message : '请求失败' }))
    }
  })
}
