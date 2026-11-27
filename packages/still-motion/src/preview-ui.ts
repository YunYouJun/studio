import type { PreviewFile } from './types'
import { Buffer } from 'node:buffer'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'

/** Build the local Vue preview workbench in memory so preview always reflects source edits. */
export async function buildPreviewUi(): Promise<ReadonlyMap<string, PreviewFile>> {
  const result = await build({
    configFile: fileURLToPath(new URL('../vite.config.ts', import.meta.url)),
    logLevel: 'warn',
    build: { write: false },
  })
  const files = new Map<string, PreviewFile>()
  for (const bundle of Array.isArray(result) ? result : [result]) {
    if (!('output' in bundle))
      throw new Error('Preview UI must be built without watch mode')
    for (const output of bundle.output) {
      const content = output.type === 'chunk' ? output.code : Buffer.from(output.source).toString('utf8')
      const contentType = output.fileName.endsWith('.html')
        ? 'text/html; charset=utf-8'
        : output.fileName.endsWith('.css')
          ? 'text/css; charset=utf-8'
          : 'text/javascript; charset=utf-8'
      files.set(output.fileName === 'index.html' ? '/' : `/${output.fileName}`, { content, contentType })
    }
  }
  return files
}
