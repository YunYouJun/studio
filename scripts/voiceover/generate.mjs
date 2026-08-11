#!/usr/bin/env node
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import process from 'node:process'
import { pathToFileURL } from 'node:url'
import { promisify } from 'node:util'
import { synthesizeElevenLabs } from './providers/elevenlabs.mjs'
import { synthesizeMiniMax } from './providers/minimax.mjs'
import { validateVoiceoverRequest } from './request.mjs'

const execFileAsync = promisify(execFile)

function parseArguments(argv) {
  const result = { dryRun: false }
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index]
    if (argument === '--dry-run') {
      result.dryRun = true
      continue
    }
    if (!argument?.startsWith('--') || !argv[index + 1])
      throw new Error('Expected --request and --out arguments')
    result[argument.slice(2)] = argv[index + 1]
    index += 1
  }
  if (!result.request || !result.out)
    throw new Error('Expected --request and --out arguments')
  return result
}

function safeFileName(value) {
  const name = value.normalize('NFKC').replace(/[^\w-]+/g, '-').replace(/^-|-$/g, '')
  if (!name)
    throw new Error('Voiceover line id cannot be converted to a safe file name')
  return name
}

async function mixTimeline(lines, outputPath, durationMs) {
  const inputs = lines.flatMap(line => ['-i', line.path])
  const delayed = lines.map((line, index) => `[${index}:a]adelay=${line.startMs}|${line.startMs}[a${index}]`)
  const sources = lines.map((_, index) => `[a${index}]`).join('')
  const durationSeconds = (durationMs / 1000).toFixed(3)
  const filter = `${delayed.join(';')};${sources}amix=inputs=${lines.length}:normalize=0:dropout_transition=0,apad=whole_dur=${durationSeconds},atrim=duration=${durationSeconds}[out]`
  await execFileAsync('ffmpeg', [
    '-hide_banner',
    '-loglevel',
    'error',
    '-y',
    ...inputs,
    '-filter_complex',
    filter,
    '-map',
    '[out]',
    '-ac',
    '1',
    '-ar',
    '48000',
    '-c:a',
    'pcm_s16le',
    outputPath,
  ])
}

export async function generateVoiceover(request, options = {}) {
  const normalized = validateVoiceoverRequest(request)
  if (options.dryRun) {
    return {
      ...normalized,
      kind: 'voiceover-generation-plan',
    }
  }

  const outputPath = options.outputPath
  if (!outputPath)
    throw new Error('outputPath is required')
  const outputDirectory = dirname(outputPath)
  const voiceDirectory = join(outputDirectory, 'voice')
  await mkdir(voiceDirectory, { recursive: true })

  const synthesize = normalized.provider === 'minimax' ? synthesizeMiniMax : synthesizeElevenLabs
  const generatedLines = []
  const warnings = []
  let cursorMs = 0

  for (const line of normalized.lines) {
    const generated = await synthesize({
      language: normalized.language,
      model: normalized.model,
      speed: normalized.speed,
      text: line.text,
      voiceId: normalized.voice.id,
    }, options.providerOptions)
    const startMs = line.startMs ?? cursorMs
    if (startMs < cursorMs)
      warnings.push(`${line.id} starts before the previous generated line ends; the timeline will overlap.`)
    const path = join(voiceDirectory, `${safeFileName(line.id)}.mp3`)
    await writeFile(path, generated.audio)
    generatedLines.push({
      durationMs: generated.durationMs,
      id: line.id,
      path,
      receipt: generated.receipt,
      startMs,
      text: line.text,
      timing: generated.timing.map(word => ({
        endMs: word.endMs + startMs,
        startMs: word.startMs + startMs,
        text: word.text,
      })),
    })
    cursorMs = Math.max(cursorMs, startMs + generated.durationMs + 220)
  }

  const durationMs = Math.max(...generatedLines.map(line => line.startMs + line.durationMs))
  const narrationPath = join(outputDirectory, 'narration.wav')
  await mixTimeline(generatedLines, narrationPath, durationMs)
  const providerReceipts = generatedLines.map(line => line.receipt)
  const providerReceipt = `${normalized.provider}:sha256:${createHash('sha256').update(JSON.stringify(providerReceipts)).digest('hex')}`
  const timingGranularity = normalized.provider === 'elevenlabs' ? 'word' : 'segment'
  const metadata = {
    campaignId: normalized.campaignId,
    ...(normalized.voice.consentRef ? { consentRef: normalized.voice.consentRef } : {}),
    durationMs,
    kind: 'voiceover-generation-draft',
    lines: generatedLines,
    narrationPath,
    provider: {
      id: normalized.provider,
      model: normalized.model,
      receipt: providerReceipt,
      receipts: providerReceipts,
      speed: normalized.speed,
      voiceId: normalized.voice.id,
      voiceKind: normalized.voice.kind,
    },
    schemaVersion: 1,
    sourceRevision: normalized.sourceRevision,
    timing: {
      granularity: timingGranularity,
      words: generatedLines.flatMap(line => line.timing),
    },
    warnings,
  }
  await writeFile(outputPath, `${JSON.stringify(metadata, null, 2)}\n`)
  return metadata
}

async function main() {
  const args = parseArguments(process.argv.slice(2))
  const request = JSON.parse(await readFile(args.request, 'utf8'))
  const result = await generateVoiceover(request, {
    dryRun: args.dryRun,
    outputPath: args.out,
  })
  if (args.dryRun)
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`)
  else
    process.stdout.write(`${args.out}\n`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
    process.exitCode = 1
  })
}
