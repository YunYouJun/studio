#!/usr/bin/env node
import { readFile, stat, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import process from 'node:process'
import { pathToFileURL } from 'node:url'
import { inspectMediaQualityWithFfmpeg, probeMediaWithFfprobe, sha256File } from './media.mjs'

const hashPattern = /^[a-f\d]{64}$/iu
function assert(condition, message) {
  if (!condition)
    throw new Error(message)
}

/** Verify exact local exports without depending on a particular editor's timeline format. */
export async function verifyExports(request, basePath = '.', probe = probeMediaWithFfprobe, options = {}) {
  const {
    qc = false,
    qcInspector = inspectMediaQualityWithFfmpeg,
    contactSheetDir,
  } = options
  const runQc = Boolean(qc || contactSheetDir)
  assert(['chatcut', 'hyperframes', 'remotion', 'other'].includes(request.engine), 'An explicit supported engine is required')
  assert(typeof request.engineVersion === 'string' && request.engineVersion.trim(), 'Record the actual engine version')
  assert(typeof request.projectRef === 'string' && request.projectRef.trim(), 'A stable project reference is required')
  assert(typeof request.campaignId === 'string' && request.campaignId, 'campaignId is required')
  assert(Number.isInteger(request.sourceRevision) && request.sourceRevision > 0 && hashPattern.test(request.sourceHash), 'An exact production source is required')
  assert(Array.isArray(request.inputAssets) && request.inputAssets.every(item => typeof item.assetId === 'string' && hashPattern.test(item.sha256)), 'Input asset IDs and hashes are required')
  assert(new Set(request.inputAssets.map(item => item.assetId)).size === request.inputAssets.length, 'Duplicate input assets')
  assert(Array.isArray(request.targets) && request.targets.length > 0 && request.targets.length <= 20, 'Provide 1–20 requested outputs')
  assert(new Set(request.targets.map(item => item.id)).size === request.targets.length, 'Output IDs must be unique')
  assert(typeof request.allowSilent === 'boolean', 'allowSilent must be explicit')
  const tolerance = request.durationToleranceMs ?? 1000
  assert(Number.isFinite(tolerance) && tolerance >= 0 && tolerance <= 10000, 'Invalid duration tolerance')
  const artifacts = []
  for (const target of request.targets) {
    assert(typeof target.id === 'string' && /^[\w.-]{1,120}$/u.test(target.id), 'Invalid output ID')
    assert(typeof target.label === 'string' && target.label.trim(), 'Output label is required')
    assert(['16:9', '9:16'].includes(target.aspectRatio), 'Unsupported aspect ratio')
    assert(Number.isInteger(target.width) && target.width > 0 && Number.isInteger(target.height) && target.height > 0, 'Expected dimensions are required')
    assert(Number.isInteger(target.durationTargetMs) && target.durationTargetMs > 0, 'Expected duration is required')
    const expectedRatio = target.aspectRatio === '16:9' ? 16 / 9 : 9 / 16
    assert(Math.abs(target.width / target.height - expectedRatio) <= 0.01, 'Expected dimensions do not match the aspect ratio')
    const localPath = resolve(basePath, target.path)
    const before = await stat(localPath)
    assert(before.isFile() && before.size > 0, 'Output must be a nonempty file')
    const media = await probe(localPath)
    const sha256 = await sha256File(localPath)
    const after = await stat(localPath)
    assert(before.size === after.size && before.mtimeMs === after.mtimeMs, 'Output changed while being verified')
    assert(media.width === target.width && media.height === target.height, `Output dimensions differ: ${target.id}`)
    assert(Number.isFinite(media.durationMs) && Math.abs(media.durationMs - target.durationTargetMs) <= tolerance, `Output duration differs: ${target.id}`)
    assert(request.allowSilent || media.audioStreamCount > 0, `Audio is missing: ${target.id}`)
    const qcReport = runQc
      ? await qcInspector(localPath, {
          allowSilent: request.allowSilent,
          audioStreamCount: media.audioStreamCount,
          durationMs: media.durationMs,
          ...(contactSheetDir ? { contactSheetPath: resolve(contactSheetDir, `${target.id}-contact-sheet.png`) } : {}),
        })
      : undefined
    artifacts.push({
      id: target.id,
      kind: 'video',
      label: target.label,
      aspectRatio: target.aspectRatio,
      localPath,
      sizeBytes: after.size,
      sha256,
      media,
      ...(qcReport ? { qc: qcReport } : {}),
    })
    if (target.subtitlePath) {
      const subtitlePath = resolve(basePath, target.subtitlePath)
      const subtitleStat = await stat(subtitlePath)
      assert(subtitleStat.isFile() && subtitleStat.size > 0, 'Subtitle must be a nonempty file')
      artifacts.push({ id: `${target.id}.subtitle`, kind: 'subtitle', label: `${target.label} 字幕`, localPath: subtitlePath, sizeBytes: subtitleStat.size, sha256: await sha256File(subtitlePath) })
    }
  }
  assert(new Set(artifacts.map(item => item.id)).size === artifacts.length, 'Output and subtitle IDs must be unique')
  return {
    schemaVersion: 1,
    kind: 'studio-video-export',
    campaignId: request.campaignId,
    sourceRevision: request.sourceRevision,
    sourceHash: request.sourceHash,
    engine: request.engine,
    engineVersion: request.engineVersion,
    projectRef: request.projectRef,
    inputAssets: request.inputAssets,
    verifiedAt: new Date().toISOString(),
    state: 'awaiting-drive-assets',
    artifacts,
  }
}

function documentInput(document) {
  const { contentHash: _hash, kind: _kind, sourceRevision: _revision, ...input } = document
  return input
}

/** Bind Drive-accepted bytes to the existing master-import contract; never invent asset IDs. */
export function buildMasterReceipt(campaign, verification, uploads) {
  assert(verification.schemaVersion === 1 && verification.kind === 'studio-video-export' && verification.state === 'awaiting-drive-assets', 'Expected a successful local verification receipt')
  assert(campaign.id === verification.campaignId && campaign.content?.sourceRevision === verification.sourceRevision && campaign.content.contentHash === verification.sourceHash, 'Campaign source changed; verify the current source')
  assert(verification.inputAssets.every(input => campaign.assets.some(asset => asset.assetId === input.assetId && asset.sha256?.toLowerCase() === input.sha256.toLowerCase())), 'Input asset hashes changed')
  assert(Array.isArray(uploads.artifacts), 'Drive upload artifacts are required')
  assert(new Set(uploads.artifacts.map(item => item.id)).size === uploads.artifacts.length, 'Duplicate upload artifact IDs')
  assert(new Set(uploads.artifacts.map(item => item.assetId)).size === uploads.artifacts.length, 'Duplicate Drive asset IDs')
  assert(Array.isArray(verification.artifacts) && verification.artifacts.some(item => item.kind === 'video'), 'Verified video outputs are required')
  const assets = verification.artifacts.map((artifact) => {
    const upload = uploads.artifacts.find(item => item.id === artifact.id)
    assert(upload && typeof upload.assetId === 'string' && upload.assetId.trim() && hashPattern.test(upload.sha256) && upload.sha256.toLowerCase() === artifact.sha256.toLowerCase(), `Missing or mismatched Drive verification: ${artifact.id}`)
    return { assetId: upload.assetId, provider: 'drive', kind: artifact.kind, label: artifact.label, sha256: upload.sha256.toLowerCase() }
  })
  const uploaded = id => uploads.artifacts.find(item => item.id === id)
  const previews = verification.artifacts.filter(item => item.kind === 'video').map(artifact => ({
    id: artifact.id,
    label: artifact.label,
    artifactRef: uploaded(artifact.id).assetId,
    assetId: uploaded(artifact.id).assetId,
    aspectRatio: artifact.aspectRatio,
    durationMs: artifact.media.durationMs,
    status: 'ready',
    production: {
      engine: verification.engine,
      engineVersion: verification.engineVersion,
      projectRef: verification.projectRef,
      inputSourceRevision: verification.sourceRevision,
      inputContentHash: verification.sourceHash,
      inputAssets: verification.inputAssets,
      ...(uploaded(`${artifact.id}.subtitle`) ? { subtitleAssetId: uploaded(`${artifact.id}.subtitle`).assetId } : {}),
      verification: { durationMs: artifact.media.durationMs, width: artifact.media.width, height: artifact.media.height, hasAudio: artifact.media.audioStreamCount > 0, sha256: artifact.sha256, verifiedAt: verification.verifiedAt },
    },
  }))
  const replaced = new Set(previews.map(item => item.id))
  return {
    campaignId: campaign.id,
    assets,
    content: {
      expectedRevision: campaign.revision,
      expectedSourceRevision: campaign.content.sourceRevision,
      brief: documentInput(campaign.content.brief),
      script: documentInput(campaign.content.script),
      storyboard: documentInput(campaign.content.storyboard),
      variants: campaign.content.variants.map(documentInput),
      videoPreviews: [...campaign.content.videoPreviews.filter(item => !replaced.has(item.id)).map(documentInput), ...previews],
    },
  }
}

async function cli() {
  const [command, ...args] = process.argv.slice(2)
  if (command === '--help') {
    process.stdout.write('verify --request request.json --out verification.json [--qc] [--contact-sheet dir]\nmaster --campaign campaign.json --verification verification.json --uploads uploads.json --out master.json\n')
    return
  }
  const option = (key) => {
    const index = args.indexOf(key)
    assert(index >= 0 && args[index + 1], `${key} is required`)
    return resolve(args[index + 1])
  }
  const optionalOption = (key) => {
    const index = args.indexOf(key)
    if (index < 0)
      return undefined
    assert(args[index + 1], `${key} requires a value`)
    return resolve(args[index + 1])
  }
  const read = async path => JSON.parse(await readFile(path, 'utf8'))
  let output
  if (command === 'verify') {
    const path = option('--request')
    const contactSheetDir = optionalOption('--contact-sheet')
    const qc = args.includes('--qc') || Boolean(contactSheetDir)
    output = await verifyExports(await read(path), dirname(path), probeMediaWithFfprobe, {
      qc,
      ...(contactSheetDir ? { contactSheetDir } : {}),
    })
  }
  else {
    assert(command === 'master', 'Use verify, master or --help')
    output = buildMasterReceipt(await read(option('--campaign')), await read(option('--verification')), await read(option('--uploads')))
  }
  await writeFile(option('--out'), `${JSON.stringify(output, null, 2)}\n`, { flag: 'wx', mode: 0o600 })
  process.stdout.write(`${command} completed; output saved without overwriting an existing file\n`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  cli().catch((error) => {
    process.stderr.write(`${error.message}\n`)
    process.exitCode = 1
  })
}
