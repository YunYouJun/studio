#!/usr/bin/env node

import process from 'node:process'

const [, , operation, ...rawArguments] = process.argv
const options = new Map()

for (let index = 0; index < rawArguments.length; index += 1) {
  const argument = rawArguments[index]
  if (!argument?.startsWith('--'))
    fail(`Unexpected argument: ${argument}`)
  const name = argument.slice(2)
  const value = rawArguments[index + 1]
  if (!value || value.startsWith('--'))
    fail(`Option --${name} requires a value`)
  options.set(name, value)
  index += 1
}

const allowedOperations = new Set([
  'add',
  'archive',
  'enqueue',
  'list',
  'move',
  'review',
  'start',
  'update',
  'withdraw',
])

if (!operation || !allowedOperations.has(operation))
  fail('Usage: studio-planning.mjs <list|review|add|update|enqueue|move|withdraw|start|archive> [options]')

const baseUrl = (options.get('url') || process.env.STUDIO_URL || 'http://localhost:3000').replace(/\/$/u, '')
const token = options.get('token') || process.env.STUDIO_AUTOMATION_TOKEN || process.env.NUXT_STUDIO_AUTOMATION_TOKEN
if (!token)
  fail('Set STUDIO_AUTOMATION_TOKEN or pass --token')

const payload = parseJson(options.get('json') || '{}')

try {
  if (operation === 'list' || operation === 'review') {
    const planning = await request('/api/planning')
    print(operation === 'review' ? createReview(planning) : planning)
  }
  else if (operation === 'add') {
    const invocationId = requireOption('invocation-id')
    const result = await request('/api/campaigns', {
      body: { ...payload, invocationId, kind: 'candidate' },
      method: 'POST',
    })
    print(result)
  }
  else {
    const campaignId = requireOption('campaign-id')
    const invocationId = requireOption('invocation-id')
    const expectedRevision = Number(requireOption('revision'))
    if (!Number.isInteger(expectedRevision) || expectedRevision < 1)
      fail('--revision must be a positive integer')
    const result = await request(`/api/campaigns/${encodeURIComponent(campaignId)}/planning`, {
      body: { ...payload, action: operation, expectedRevision, invocationId },
      method: 'PATCH',
    })
    print(result)
  }
}
catch (error) {
  fail(error instanceof Error ? error.message : String(error))
}

function requireOption(name) {
  const value = options.get(name)
  if (!value)
    fail(`--${name} is required for ${operation}`)
  return value
}

function parseJson(value) {
  try {
    const parsed = JSON.parse(value)
    if (!parsed || Array.isArray(parsed) || typeof parsed !== 'object')
      fail('--json must contain a JSON object')
    return parsed
  }
  catch (error) {
    fail(`Invalid --json value: ${error instanceof Error ? error.message : String(error)}`)
  }
}

async function request(path, init = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    ...init,
    body: init.body ? JSON.stringify(init.body) : undefined,
    headers: {
      accept: 'application/json',
      authorization: `Bearer ${token}`,
      ...(init.body ? { 'content-type': 'application/json' } : {}),
    },
  })
  const text = await response.text()
  let data
  try {
    data = text ? JSON.parse(text) : null
  }
  catch {
    data = text
  }
  if (!response.ok) {
    const message = data && typeof data === 'object'
      ? data.statusMessage || data.message || JSON.stringify(data)
      : String(data || response.statusText)
    throw new Error(`${response.status} ${message}`)
  }
  return data
}

function createReview(planning) {
  const candidates = Array.isArray(planning?.candidates) ? planning.candidates : []
  const queue = Array.isArray(planning?.queue) ? planning.queue : []
  const today = new Intl.DateTimeFormat('en-CA', {
    day: '2-digit',
    month: '2-digit',
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
  }).format(new Date())
  const overdue = [...candidates, ...queue]
    .filter(campaign => campaign.targetDate && campaign.targetDate < today)
    .map(campaign => ({ id: campaign.id, stage: campaign.stage, targetDate: campaign.targetDate, title: campaign.title }))
  return {
    candidateCount: candidates.length,
    overdue,
    queue: queue.map((campaign, index) => ({
      id: campaign.id,
      position: index + 1,
      projectTitle: campaign.projectTitle,
      revision: campaign.revision,
      targetDate: campaign.targetDate,
      title: campaign.title,
    })),
    queueCount: queue.length,
    queueOverSoftLimit: queue.length > 5,
  }
}

function print(value) {
  process.stdout.write(`${JSON.stringify(value, null, 2)}\n`)
}

function fail(message) {
  process.stderr.write(`${message}\n`)
  process.exit(1)
}
