#!/usr/bin/env node
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import process from 'node:process'

const allowedStatuses = new Set(['failed', 'requires_action', 'succeeded'])

function parseArguments(argv) {
  const result = {}
  for (let index = 0; index < argv.length; index += 2) {
    const key = argv[index]
    const value = argv[index + 1]
    if (!key?.startsWith('--') || !value)
      throw new Error('Expected --campaign, --pack, and --output arguments')
    result[key.slice(2)] = value
  }
  for (const key of ['campaign', 'pack', 'output']) {
    if (!result[key])
      throw new Error(`Missing --${key}`)
  }
  return result
}

function assertNonEmptyString(value, field) {
  if (typeof value !== 'string' || value.trim().length === 0)
    throw new Error(`${field} must be a non-empty string`)
}

function validateCampaign(campaign) {
  if (!campaign || typeof campaign !== 'object' || Array.isArray(campaign))
    throw new Error('campaign must be an object')
  assertNonEmptyString(campaign.id, 'campaign.id')
  assertNonEmptyString(campaign.title, 'campaign.title')
  if (!Number.isInteger(campaign.revision) || campaign.revision < 1)
    throw new Error('campaign.revision must be a positive integer')
  if (campaign.authorNarrative !== undefined) {
    if (!campaign.authorNarrative || typeof campaign.authorNarrative !== 'object' || Array.isArray(campaign.authorNarrative))
      throw new Error('campaign.authorNarrative must be an object')
    if (campaign.authorNarrative.source !== 'user_confirmed')
      throw new Error('campaign.authorNarrative.source must be user_confirmed')
    assertNonEmptyString(campaign.authorNarrative.originalText, 'campaign.authorNarrative.originalText')
  }
}

function validatePack(pack) {
  if (!pack || typeof pack !== 'object' || Array.isArray(pack))
    throw new Error('pack must be an object')
  assertNonEmptyString(pack.summary, 'pack.summary')
  const status = pack.status ?? 'requires_action'
  if (!allowedStatuses.has(status))
    throw new Error('pack.status is invalid')
  if (pack.outputs !== undefined && !Array.isArray(pack.outputs))
    throw new Error('pack.outputs must be an array')

  for (const [index, output] of (pack.outputs ?? []).entries()) {
    if (!output || typeof output !== 'object' || Array.isArray(output))
      throw new Error(`pack.outputs[${index}] must be an object`)
    assertNonEmptyString(output.label, `pack.outputs[${index}].label`)
    assertNonEmptyString(output.value, `pack.outputs[${index}].value`)
    if (output.url !== undefined) {
      const parsedUrl = new URL(output.url)
      if (!['http:', 'https:'].includes(parsedUrl.protocol))
        throw new Error(`pack.outputs[${index}].url must use HTTP or HTTPS`)
    }
  }
}

async function readJson(path) {
  return JSON.parse(await readFile(path, 'utf8'))
}

async function main() {
  const paths = parseArguments(process.argv.slice(2))
  const [campaign, pack] = await Promise.all([
    readJson(paths.campaign),
    readJson(paths.pack),
  ])
  validateCampaign(campaign)
  validatePack(pack)

  const receipt = {
    skillId: 'publish-content',
    summary: pack.summary,
    status: pack.status ?? 'requires_action',
    requiresApproval: true,
    outputs: [
      {
        label: 'Campaign revision',
        value: String(campaign.revision),
      },
      ...(campaign.authorNarrative?.originalText
        ? [{
            label: 'Author narrative SHA-256',
            value: createHash('sha256').update(campaign.authorNarrative.originalText).digest('hex'),
          }]
        : []),
      ...(pack.outputs ?? []),
    ],
  }

  await mkdir(dirname(paths.output), { recursive: true })
  await writeFile(paths.output, `${JSON.stringify(receipt, null, 2)}\n`, 'utf8')
  process.stdout.write(`${paths.output}\n`)
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
  process.exitCode = 1
})
