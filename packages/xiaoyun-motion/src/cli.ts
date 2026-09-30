import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { z } from 'zod'
import { loadAssets } from './assets'
import { buildComposition } from './compiler'
import { buildPreviewUi } from './preview-ui'
import { buildProject, loadMotion } from './project'
import { motionSchema } from './schema'
import { createPreviewServer } from './server'

const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url))
const { positionals, values } = parseArgs({ allowPositionals: true, options: {
  assets: { type: 'string' },
  config: { type: 'string' },
  output: { type: 'string' },
  port: { type: 'string', default: '3033' },
  help: { type: 'boolean' },
} })
const command = positionals[0] || 'preview'
try {
  if (values.help) {
    console.log('pnpm xiaoyun:motion [validate|build|preview|schema] [--assets PATH] [--config FILE] [--output DIR] [--port 3033]')
  }
  else if (command === 'schema') {
    const json = `${JSON.stringify(z.toJSONSchema(motionSchema, { target: 'draft-2020-12' }), null, 2)}\n`
    if (values.output) {
      const path = resolve(repositoryRoot, values.output)
      await mkdir(dirname(path), { recursive: true })
      await writeFile(path, json)
      console.log(`JSON Schema: ${path}`)
    }
    else {
      console.log(json)
    }
  }
  else {
    if (!['validate', 'build', 'preview'].includes(command))
      throw new Error(`Unknown command: ${command}`)
    const assetsRoot = values.assets ? resolve(repositoryRoot, values.assets) : resolve(repositoryRoot, '../yun/images/chibi/flat-v2')
    const configPath = values.config ? resolve(repositoryRoot, values.config) : resolve(assetsRoot, 'motions/face-v2.json')
    const assets = await loadAssets(assetsRoot)
    const { motion, hash } = await loadMotion(configPath)
    const output = values.output ? resolve(repositoryRoot, values.output) : resolve(repositoryRoot, '.studio/xiaoyun-motion')
    const compiled = buildComposition(assets, motion)
    if (command === 'validate') {
      // Build validation also checks that the motion points at the accepted asset.
      console.log(JSON.stringify({ ok: true, sourceSha256: assets.sourceSha256, motionSha256: hash, duration: compiled.duration }, null, 2))
    }
    else if (command === 'build') {
      console.log(JSON.stringify(await buildProject(assets, motion, output), null, 2))
    }
    else {
      const port = Number(values.port)
      if (!Number.isInteger(port) || port < 1 || port > 65535)
        throw new Error('Port must be an integer between 1 and 65535')
      const server = await createPreviewServer(assets, configPath, await buildPreviewUi())
      await new Promise<void>((resolve, reject) => {
        server.once('error', reject)
        server.listen(port, '127.0.0.1', () => resolve())
      })
      console.log(`小云动作预览：http://127.0.0.1:${port}\n动作文件：${configPath}\nCodex 改文件后，点击「重新载入文件」。`)
    }
  }
}
catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
}
