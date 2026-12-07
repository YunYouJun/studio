#!/usr/bin/env node
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import process from 'node:process'
import {
  PLATFORM_IDS,
  RECEIPT_ARTIFACT_KINDS,
  RECEIPT_STATUSES,
} from '../../../packages/core/src/constants.ts'
import { getXiaohongshuAntiDiversionViolations } from '../../../packages/core/src/xiaohongshu-anti-diversion.ts'

const allowedStatuses = new Set(RECEIPT_STATUSES)
const allowedPlatforms = new Set(PLATFORM_IDS)
const allowedArtifactKinds = new Set(RECEIPT_ARTIFACT_KINDS)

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
  if (campaign.targetPlatforms !== undefined) {
    if (!Array.isArray(campaign.targetPlatforms) || campaign.targetPlatforms.length === 0)
      throw new Error('campaign.targetPlatforms must be a non-empty array')
    if (new Set(campaign.targetPlatforms).size !== campaign.targetPlatforms.length)
      throw new Error('campaign.targetPlatforms must be unique')
    for (const platform of campaign.targetPlatforms) {
      if (!allowedPlatforms.has(platform))
        throw new Error(`campaign.targetPlatforms contains unsupported platform: ${platform}`)
    }
  }
  if (campaign.authorNarrative !== undefined) {
    if (!campaign.authorNarrative || typeof campaign.authorNarrative !== 'object' || Array.isArray(campaign.authorNarrative))
      throw new Error('campaign.authorNarrative must be an object')
    if (campaign.authorNarrative.source !== 'user_confirmed')
      throw new Error('campaign.authorNarrative.source must be user_confirmed')
    assertNonEmptyString(campaign.authorNarrative.originalText, 'campaign.authorNarrative.originalText')
  }
}

function validatePack(pack, targetPlatforms = []) {
  if (!pack || typeof pack !== 'object' || Array.isArray(pack))
    throw new Error('pack must be an object')
  assertNonEmptyString(pack.summary, 'pack.summary')
  assertNonEmptyString(pack.invocationId, 'pack.invocationId')
  const status = pack.status ?? 'requires_action'
  if (!allowedStatuses.has(status))
    throw new Error('pack.status is invalid')
  if (pack.outputs !== undefined && !Array.isArray(pack.outputs))
    throw new Error('pack.outputs must be an array')
  if (!Array.isArray(pack.artifacts))
    throw new Error('pack.artifacts must be an array')
  if (!Array.isArray(pack.warnings))
    throw new Error('pack.warnings must be an array')
  for (const [index, warning] of pack.warnings.entries())
    assertNonEmptyString(warning, `pack.warnings[${index}]`)
  if (typeof pack.retryable !== 'boolean')
    throw new Error('pack.retryable must be a boolean')
  if (pack.retryable) {
    assertNonEmptyString(pack.retryGuidance, 'pack.retryGuidance')
    if (pack.warnings.length === 0)
      throw new Error('pack.warnings must explain retryable output')
  }

  const copyArtifactPlatforms = []
  for (const [index, artifact] of pack.artifacts.entries()) {
    if (!artifact || typeof artifact !== 'object' || Array.isArray(artifact))
      throw new Error(`pack.artifacts[${index}] must be an object`)
    if (!allowedArtifactKinds.has(artifact.kind))
      throw new Error(`pack.artifacts[${index}].kind is unsupported`)
    assertNonEmptyString(artifact.ref, `pack.artifacts[${index}].ref`)
    if (artifact.platform !== undefined) {
      if (!allowedPlatforms.has(artifact.platform))
        throw new Error(`pack.artifacts[${index}].platform is unsupported`)
      if (targetPlatforms.length > 0 && !targetPlatforms.includes(artifact.platform))
        throw new Error(`pack.artifacts[${index}].platform is not a campaign target`)
      if (artifact.kind === 'copy')
        copyArtifactPlatforms.push(artifact.platform)
    }
  }
  if (new Set(copyArtifactPlatforms).size !== copyArtifactPlatforms.length)
    throw new Error('pack.artifacts copy platform values must be unique')

  const outputPlatforms = []
  for (const [index, output] of (pack.outputs ?? []).entries()) {
    if (!output || typeof output !== 'object' || Array.isArray(output))
      throw new Error(`pack.outputs[${index}] must be an object`)
    assertNonEmptyString(output.label, `pack.outputs[${index}].label`)
    assertNonEmptyString(output.value, `pack.outputs[${index}].value`)
    if (output.platform !== undefined) {
      assertNonEmptyString(output.platform, `pack.outputs[${index}].platform`)
      if (!allowedPlatforms.has(output.platform))
        throw new Error(`pack.outputs[${index}].platform is unsupported`)
      if (targetPlatforms.length > 0 && !targetPlatforms.includes(output.platform))
        throw new Error(`pack.outputs[${index}].platform is not a campaign target`)
      outputPlatforms.push(output.platform)
    }
    if (output.url !== undefined) {
      const parsedUrl = new URL(output.url)
      if (!['http:', 'https:'].includes(parsedUrl.protocol))
        throw new Error(`pack.outputs[${index}].url must use HTTP or HTTPS`)
    }
    if (output.platform === 'xiaohongshu') {
      const violations = getXiaohongshuAntiDiversionViolations({
        body: output.body ?? (typeof output.value === 'string' && !output.value.startsWith('.') && !output.value.includes('/') ? output.value : undefined),
        coverText: output.coverText,
        ctaText: output.ctaText,
        tags: Array.isArray(output.tags) ? output.tags : undefined,
        title: output.title,
      })
      if (violations.length > 0) {
        const summary = violations.map(item => `${item.field}(${item.reason}: ${item.match})`).join(', ')
        throw new Error(`pack.outputs[${index}] violates Xiaohongshu anti-diversion rules: ${summary}`)
      }
    }
  }

  if (new Set(outputPlatforms).size !== outputPlatforms.length)
    throw new Error('pack.outputs platform values must be unique')
  if (status !== 'failed' && !pack.retryable) {
    for (const platform of targetPlatforms) {
      if (!outputPlatforms.includes(platform))
        throw new Error(`pack.outputs is missing the ${platform} campaign target`)
      if (!copyArtifactPlatforms.includes(platform))
        throw new Error(`pack.artifacts is missing the ${platform} copy artifact`)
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
  validatePack(pack, campaign.targetPlatforms ?? [])

  const receipt = {
    artifacts: pack.artifacts,
    campaignId: campaign.id,
    invocationId: pack.invocationId,
    skillId: 'publish-content',
    summary: pack.summary,
    status: pack.status ?? 'requires_action',
    requiresApproval: true,
    retryable: pack.retryable,
    ...(pack.retryGuidance ? { retryGuidance: pack.retryGuidance } : {}),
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
      ...(pack.outputs ?? []).map(({ platform: _platform, ...output }) => output),
    ],
    warnings: pack.warnings,
  }

  await mkdir(dirname(paths.output), { recursive: true })
  await writeFile(paths.output, `${JSON.stringify(receipt, null, 2)}\n`, 'utf8')
  process.stdout.write(`${paths.output}\n`)
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
  process.exitCode = 1
})
