#!/usr/bin/env node
import { resolve } from 'node:path'
import process from 'node:process'
import { fileURLToPath, pathToFileURL } from 'node:url'
import {
  getSharedAssetsStatus,
  initSharedAssets,
  pullSharedAssets,
  pushSharedAssets,
} from '../assets/sync.mjs'
import {
  getControlStoreStatus,
  initControlStore,
  pullControlStore,
  pushControlStore,
} from '../control/sync.mjs'
import {
  getModelsStatus,
  initModels,
  pullModels,
  pushModels,
} from '../models/sync.mjs'
import {
  DEFAULT_GDRIVE_TIMEOUT_MS,
  getReferencesStatus,
  initReferences,
  pullReferences,
  pushReferences,
} from '../references/sync.mjs'

export const SYNC_TARGETS = ['control', 'assets', 'models', 'references']
const VALID_COMMANDS = new Set(['init', 'status', 'push', 'pull'])

const DEFAULT_HANDLERS = {
  control: {
    init: initControlStore,
    status: getControlStoreStatus,
    push: pushControlStore,
    pull: pullControlStore,
  },
  assets: {
    init: initSharedAssets,
    status: getSharedAssetsStatus,
    push: pushSharedAssets,
    pull: pullSharedAssets,
  },
  models: {
    init: initModels,
    status: getModelsStatus,
    push: pushModels,
    pull: pullModels,
  },
  references: {
    init: initReferences,
    status: getReferencesStatus,
    push: pushReferences,
    pull: pullReferences,
  },
}

function assert(condition, message) {
  if (!condition)
    throw new Error(message)
}

export function parseAllSyncArgs(argv = process.argv.slice(2)) {
  const args = argv.filter(arg => arg !== '--')
  const command = args[0] && !args[0].startsWith('-') ? args[0] : null
  const flags = {
    only: [...SYNC_TARGETS],
    dryRun: false,
    force: false,
    json: false,
    help: false,
    gdriveBin: undefined,
    timeoutMs: undefined,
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
    else if (token === '--only' || token === '--timeout-ms' || token === '--gdrive-bin') {
      const value = args[i + 1]
      assert(value && !value.startsWith('--'), `Missing value for ${token}`)
      if (token === '--only') {
        const selected = value.split(',').map(item => item.trim()).filter(Boolean)
        assert(selected.length > 0, 'At least one target must be specified for --only')
        const deduped = []
        for (const item of selected) {
          assert(SYNC_TARGETS.includes(item), `Unknown sync target: ${item}. Expected one of: ${SYNC_TARGETS.join(', ')}`)
          if (!deduped.includes(item))
            deduped.push(item)
        }
        flags.only = deduped
      }
      else if (token === '--timeout-ms') {
        const parsed = Number(value)
        assert(Number.isInteger(parsed) && parsed > 0, `Invalid value for --timeout-ms: ${value}`)
        flags.timeoutMs = parsed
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

export async function runAllSync(command, options = {}, handlers = DEFAULT_HANDLERS) {
  assert(VALID_COMMANDS.has(command), `Unknown command: ${command}`)
  const targets = Array.isArray(options.only) && options.only.length > 0 ? options.only : [...SYNC_TARGETS]
  for (const target of targets)
    assert(SYNC_TARGETS.includes(target), `Unknown sync target: ${target}`)

  const sharedOptions = {
    ...(options.dryRun !== undefined ? { dryRun: Boolean(options.dryRun) } : {}),
    ...(options.force !== undefined ? { force: Boolean(options.force) } : {}),
    ...(options.gdriveBin !== undefined ? { gdriveBin: options.gdriveBin } : {}),
    ...(options.timeoutMs !== undefined ? { timeoutMs: options.timeoutMs } : {}),
  }

  const results = {}
  let hasConflicts = false
  for (const target of targets) {
    const handler = handlers[target]?.[command]
    assert(typeof handler === 'function', `Missing ${command} handler for sync target: ${target}`)
    const res = await handler(sharedOptions)
    results[target] = res
    if (res?.hasConflicts)
      hasConflicts = true
  }

  return {
    command,
    targets,
    hasConflicts,
    results,
  }
}

function printHumanSummary(payload) {
  const { command, targets, results } = payload
  for (const target of targets) {
    const res = results[target]
    if (command === 'init') {
      process.stdout.write(`[${target}] initialized ${res.dir} (Drive ${res.driveRootId}, manifest: ${res.manifestState})\n`)
    }
    else if (command === 'status') {
      const ignoredSuffix = res.ignoredInManifest?.length ? ` ignoredInManifest=${res.ignoredInManifest.length}` : ''
      process.stdout.write(
        `[${target}] unchanged=${res.unchanged.length} new=${res.newLocal.length} modified=${res.modifiedLocal.length} missing=${res.missingLocal.length}${ignoredSuffix}\n`,
      )
    }
    else if (command === 'push') {
      const prefix = res.dryRun ? '[dry-run] ' : ''
      const prunedSuffix = res.prunedIgnored?.length ? ` prunedIgnored=${res.prunedIgnored.length}` : ''
      process.stdout.write(
        `[${target}] ${prefix}uploaded=${res.uploaded.length} updated=${res.updated.length} skipped=${res.skipped.length} missingLocal=${res.missingLocal.length}${prunedSuffix}\n`,
      )
    }
    else if (command === 'pull') {
      if (res.hasConflicts) {
        process.stderr.write(`[${target}] conflicts=${res.conflicts.length} (${res.conflicts.map(c => c.path).join(', ')})\n`)
      }
      else {
        const prefix = res.dryRun ? '[dry-run] ' : ''
        process.stdout.write(
          `[${target}] ${prefix}downloaded=${res.downloaded.length} overwritten=${res.overwritten.length} skipped=${res.skipped.length}\n`,
        )
      }
    }
  }
}

export async function runCli(argv = process.argv.slice(2), handlers = DEFAULT_HANDLERS) {
  const { command, flags } = parseAllSyncArgs(argv)

  if (flags.help || !command) {
    process.stdout.write(
      `Usage: pnpm studio:sync <init|status|push|pull> [options]\n`
      + `Targets (default: ${SYNC_TARGETS.join(',')}):\n`
      + `  control      .studio/control <-> YunYouJun-Videos/_shared/control\n`
      + `  assets       .studio/assets/_shared <-> YunYouJun-Videos/_shared/assets\n`
      + `  models       .studio/models <-> YunLeFun-Models\n`
      + `  references   .studio/references <-> YunYouJun-Videos/_shared/references\n`
      + `Options:\n`
      + `  --only <list>        Comma-separated subset of targets (control,assets,models,references)\n`
      + `  --gdrive-bin <path>  Override gdrive CLI binary path\n`
      + `  --timeout-ms <ms>    Per-command gdrive CLI timeout in ms (default: ${DEFAULT_GDRIVE_TIMEOUT_MS})\n`
      + `  --dry-run            Plan push/pull without mutating files or Drive\n`
      + `  --force              Overwrite conflicting local files during pull\n`
      + `  --json               Print JSON output\n`,
    )
    return 0
  }

  const payload = await runAllSync(command, flags, handlers)
  if (flags.json)
    process.stdout.write(`${JSON.stringify(payload, null, 2)}\n`)
  else
    printHumanSummary(payload)

  return command === 'pull' && payload.hasConflicts ? 1 : 0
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
