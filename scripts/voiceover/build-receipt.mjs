#!/usr/bin/env node
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import process from 'node:process'
import { pathToFileURL } from 'node:url'

function parseArguments(argv) {
  const result = {}
  for (let index = 0; index < argv.length; index += 2) {
    const key = argv[index]
    const value = argv[index + 1]
    if (!key?.startsWith('--') || !value)
      throw new Error('Expected --meta, --asset-id, --sha256, and --output arguments')
    result[key.slice(2)] = value
  }
  for (const key of ['meta', 'asset-id', 'sha256', 'output']) {
    if (!result[key])
      throw new Error(`Missing --${key}`)
  }
  return result
}

export function buildVoiceoverReceipt(meta, input) {
  if (meta?.kind !== 'voiceover-generation-draft' || meta?.schemaVersion !== 1)
    throw new Error('meta must be a voiceover-generation-draft with schemaVersion 1')
  if (!/^[a-f\d]{64}$/i.test(input.sha256))
    throw new Error('sha256 must contain 64 hexadecimal characters')
  if (typeof input.assetId !== 'string' || input.assetId.trim().length === 0)
    throw new Error('assetId must be a non-empty string')
  if (meta.provider?.voiceKind === 'cloned' && !meta.consentRef)
    throw new Error('cloned voice metadata must include consentRef')

  return {
    schemaVersion: 1,
    kind: 'voiceover-generation',
    audio: {
      assetId: input.assetId,
      kind: 'audio',
      label: input.label ?? 'AI voiceover',
      provider: 'drive',
      sha256: input.sha256.toLowerCase(),
    },
    campaignId: meta.campaignId,
    ...(meta.consentRef ? { consentRef: meta.consentRef } : {}),
    durationMs: meta.durationMs,
    provider: {
      id: meta.provider.id,
      model: meta.provider.model,
      receipt: meta.provider.receipt,
      speed: meta.provider.speed,
      voiceId: meta.provider.voiceId,
      voiceKind: meta.provider.voiceKind,
    },
    sourceRevision: meta.sourceRevision,
    timing: meta.timing,
    warnings: meta.warnings ?? [],
  }
}

async function main() {
  const args = parseArguments(process.argv.slice(2))
  const meta = JSON.parse(await readFile(args.meta, 'utf8'))
  const receipt = buildVoiceoverReceipt(meta, {
    assetId: args['asset-id'],
    label: args.label,
    sha256: args.sha256,
  })
  await mkdir(dirname(args.output), { recursive: true })
  await writeFile(args.output, `${JSON.stringify(receipt, null, 2)}\n`)
  process.stdout.write(`${args.output}\n`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
    process.exitCode = 1
  })
}
