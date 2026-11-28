#!/usr/bin/env node
import { resolve } from 'node:path'
import process from 'node:process'
import { fileURLToPath, pathToFileURL } from 'node:url'
import {
  getReferencesStatus,
  initReferences,
  pullReferences,
  pushReferences,
  runCli as runLibraryCli,
} from '../references/sync.mjs'
import { CONTROL_LIBRARY_DEFAULTS } from './constants.mjs'

function withDefaults(options = {}) {
  return {
    ...CONTROL_LIBRARY_DEFAULTS,
    ...options,
    dir: options.dir ?? CONTROL_LIBRARY_DEFAULTS.dir,
  }
}

export function initControlStore(options = {}, runner) {
  return initReferences(withDefaults(options), runner)
}

export function getControlStoreStatus(options = {}) {
  return getReferencesStatus(withDefaults(options))
}

export function pushControlStore(options = {}, runner) {
  return pushReferences(withDefaults(options), runner)
}

export function pullControlStore(options = {}, runner) {
  return pullReferences(withDefaults(options), runner)
}

export function runCli(argv = process.argv.slice(2)) {
  return runLibraryCli(argv, CONTROL_LIBRARY_DEFAULTS)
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
