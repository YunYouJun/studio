import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import process from 'node:process'
import { z } from 'zod'
import { buildHyperFramesProject } from './compiler'
import { DEFAULT_PORT } from './constants'
import { buildPreviewUi } from './preview-ui'
import { loadProjectState, loadRigFile } from './project'
import { directorSchema } from './schema'
import { createPreviewServer } from './server'

function parseFlags(args: string[]): Record<string, string> {
  const out: Record<string, string> = {}
  for (let i = 0; i < args.length; i++) {
    const token = args[i]
    if (!token.startsWith('--'))
      continue
    const key = token.slice(2)
    const next = args[i + 1]
    if (!next || next.startsWith('--')) {
      out[key] = 'true'
    }
    else {
      out[key] = next
      i++
    }
  }
  return out
}

function usage(): string {
  return [
    '用法: pnpm still:motion <validate|preview|build|schema> [选项]',
    '  validate --rig <rig.json> [--assets <assetRoot>] [--director <director.json>]',
    '  preview  --rig <rig.json> [--director <director.json>] [--audio <audio.wav>] [--assets <assetRoot>] [--port 3034]',
    '  build    --rig <rig.json> --out <outputDir> [--director <director.json>] [--assets <assetRoot>]',
    '  schema   [--output <schema.json>]',
  ].join('\n')
}

async function main() {
  const [command, ...rest] = process.argv.slice(2)
  const flags = parseFlags(rest)
  const callerCwd = process.env.INIT_CWD || process.cwd()
  const fromCaller = (p?: string) => (p ? resolve(callerCwd, p) : undefined)

  if (!command || command === 'help' || flags.help === 'true') {
    console.log(usage())
    return
  }

  if (command === 'schema') {
    const schemaJson = `${JSON.stringify(z.toJSONSchema(directorSchema), null, 2)}\n`
    if (flags.output) {
      const target = fromCaller(flags.output)!
      await mkdir(dirname(target), { recursive: true })
      await writeFile(target, schemaJson, 'utf8')
      console.log(`Wrote director schema -> ${target}`)
    }
    else {
      process.stdout.write(schemaJson)
    }
    return
  }

  const rigPath = fromCaller(flags.rig)
  if (!rigPath)
    throw new Error(`缺少 --rig 参数\n${usage()}`)

  const directorFlag = fromCaller(flags.director)
  const assetsFlag = fromCaller(flags.assets)
  const audioFlag = fromCaller(flags.audio)

  if (command === 'validate') {
    const { rig, assetRoot } = await loadRigFile(rigPath, assetsFlag)
    const state = await loadProjectState(rigPath, directorFlag, assetRoot)
    console.log(JSON.stringify({
      ok: true,
      rigVersion: rig.version,
      theme: rig.theme,
      charSize: rig.charSize,
      layers: rig.layers.length,
      preset: state.director.preset,
      directorPath: state.directorPath,
      directorHash: state.directorHash,
      assetRoot,
    }, null, 2))
    return
  }

  if (command === 'build') {
    if (!flags.out)
      throw new Error(`build 子命令缺少 --out 参数\n${usage()}`)
    const outDir = fromCaller(flags.out)!
    const state = await loadProjectState(rigPath, directorFlag, assetsFlag)
    const receipt = await buildHyperFramesProject({
      rigPath: state.rigPath,
      director: state.director,
      outDir,
      assetRoot: state.assetRoot,
    })
    console.log(JSON.stringify(receipt, null, 2))
    return
  }

  if (command === 'preview') {
    const port = Number(flags.port || DEFAULT_PORT)
    const previewFiles = await buildPreviewUi()
    const state = await loadProjectState(rigPath, directorFlag, assetsFlag, Boolean(audioFlag))
    const server = await createPreviewServer({
      rigPath: state.rigPath,
      directorPath: state.directorPath,
      assetRoot: state.assetRoot,
      audioPath: audioFlag,
      previewFiles,
    })
    await new Promise<void>((resolveListen, rejectListen) => {
      server.once('error', rejectListen)
      server.listen(port, '127.0.0.1', () => resolveListen())
    })
    console.log(`Still-motion workbench listening on http://127.0.0.1:${port}`)
    console.log(`  rig:      ${state.rigPath}`)
    console.log(`  director: ${state.directorPath}`)
    if (audioFlag)
      console.log(`  audio:    ${audioFlag}`)
    return
  }

  throw new Error(`未知子命令 "${command}"\n${usage()}`)
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error))
  process.exit(1)
})
