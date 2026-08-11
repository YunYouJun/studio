#!/usr/bin/env node
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import process from 'node:process'
import { pathToFileURL } from 'node:url'

function parseArguments(argv) {
  const result = {}
  for (let index = 0; index < argv.length; index += 1) {
    const key = argv[index]
    if (key === '--')
      continue
    const value = argv[index + 1]
    if (!key?.startsWith('--') || !value)
      throw new Error('Expected named arguments with values')
    result[key.slice(2)] = value
    index += 1
  }
  for (const key of ['meta', 'original-asset-id', 'output']) {
    if (!result[key])
      throw new Error(`Missing --${key}`)
  }
  return result
}

function assertNonEmptyString(value, field) {
  if (typeof value !== 'string' || value.trim().length === 0)
    throw new Error(`${field} must be a non-empty string`)
}

function assertSha256(value, field) {
  if (!/^[a-f\d]{64}$/i.test(value))
    throw new Error(`${field} must contain 64 hexadecimal characters`)
}

function driveAsset(local, assetId) {
  assertNonEmptyString(assetId, 'assetId')
  assertSha256(local.sha256, 'local sha256')
  return {
    assetId: assetId.trim(),
    kind: local.kind,
    label: local.label,
    provider: 'drive',
    sha256: local.sha256.toLowerCase(),
  }
}

export function buildRecordingTakeReceipt(meta, input) {
  if (meta?.kind !== 'recording-take-processing-draft' || meta?.schemaVersion !== 1)
    throw new Error('meta must be a recording-take-processing-draft with schemaVersion 1')
  assertNonEmptyString(input.originalAssetId, 'originalAssetId')
  if (meta.processed && !input.processedAssetId)
    throw new Error('processedAssetId is required for the processed output')
  if (!meta.processed && input.processedAssetId)
    throw new Error('processedAssetId is not valid when the draft has no processed output')
  if (meta.transcript && !input.transcriptRef)
    throw new Error('transcriptRef is required for the generated transcript')
  if (!meta.transcript && input.transcriptRef)
    throw new Error('transcriptRef is not valid when the draft has no transcript')
  if (meta.operations?.includes('transcribe') !== Boolean(meta.transcript))
    throw new Error('transcribe operation must match the generated transcript')
  if (input.transcriptRef)
    assertNonEmptyString(input.transcriptRef, 'transcriptRef')

  return {
    schemaVersion: 1,
    kind: 'recording-take',
    campaignId: meta.campaignId,
    durationMs: meta.durationMs,
    operations: meta.operations,
    original: driveAsset(meta.original, input.originalAssetId),
    ...(meta.processed ? { processed: driveAsset(meta.processed, input.processedAssetId) } : {}),
    ...(meta.processor ? { processor: meta.processor } : {}),
    quality: meta.quality,
    role: meta.role,
    sourceRevision: meta.sourceRevision,
    status: meta.status,
    takeId: meta.takeId,
    ...(input.transcriptRef ? { transcriptRef: input.transcriptRef.trim() } : {}),
    warnings: meta.warnings ?? [],
  }
}

export function buildRecordingImportPayload(meta, input) {
  return {
    expectedRevision: meta.sourceRevision,
    receipt: buildRecordingTakeReceipt(meta, input),
  }
}

async function main() {
  const args = parseArguments(process.argv.slice(2))
  const meta = JSON.parse(await readFile(resolve(args.meta), 'utf8'))
  const payload = buildRecordingImportPayload(meta, {
    originalAssetId: args['original-asset-id'],
    processedAssetId: args['processed-asset-id'],
    transcriptRef: args['transcript-ref'],
  })
  const outputPath = resolve(args.output)
  await mkdir(dirname(outputPath), { recursive: true })
  await writeFile(outputPath, `${JSON.stringify(payload, null, 2)}\n`)
  process.stdout.write(`${outputPath}\n`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
    process.exitCode = 1
  })
}
