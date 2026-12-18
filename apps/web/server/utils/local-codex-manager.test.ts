import { demoCampaigns } from '@yunyoujun/studio-core'
import { describe, expect, it } from 'vitest'
import { driveConfirmationSchema, localCodexResponseSchema, localCodexTurnSchema } from './local-codex-schemas'
import { buildCampaignTaskPrompt, buildSanitizedCodexEnvironment } from './local-codex-task'

describe('local Codex manager', () => {
  it('allows only single-purpose Studio Drive confirmations in the MCP prompt', () => {
    const form = {
      serverName: 'studio_drive',
      message: 'Google Drive · demo · v1',
      mode: 'form',
      requestedSchema: { type: 'object', properties: { confirmSync: { type: 'boolean' } }, required: ['confirmSync'] },
    }
    expect(driveConfirmationSchema.safeParse(form).success).toBe(true)
    expect(driveConfirmationSchema.safeParse({ ...form, serverName: 'other' }).success).toBe(false)
    expect(driveConfirmationSchema.safeParse({ ...form, mode: 'url' }).success).toBe(false)
    expect(driveConfirmationSchema.safeParse({ ...form, requestedSchema: { ...form.requestedSchema, properties: { ...form.requestedSchema.properties, another: {} } } }).success).toBe(false)
  })

  it('passes only the local bridge token and safe process settings to Codex', () => {
    const environment = buildSanitizedCodexEnvironment({
      CLOUDBASE_APIKEY: 'cloud-secret',
      CODEX_HOME: '/tmp/codex-home',
      HOME: '/tmp/home',
      NUXT_STUDIO_X_CLIENT_SECRET: 'x-secret',
      PATH: '/usr/bin',
    }, 'http://localhost:3000', 'local-token')

    expect(environment).toEqual({
      CODEX_HOME: '/tmp/codex-home',
      HOME: '/tmp/home',
      PATH: '/usr/bin',
      STUDIO_AUTOMATION_TOKEN: 'local-token',
      STUDIO_URL: 'http://localhost:3000',
    })
  })

  it('binds user instructions to the current Campaign snapshot', () => {
    const campaign = demoCampaigns[0]
    expect(campaign).toBeDefined()
    const prompt = buildCampaignTaskPrompt(campaign!, '准备分平台发布包', false)

    expect(prompt).toContain(`"campaignId": "${campaign!.id}"`)
    expect(prompt).toContain(`"revision": ${campaign!.revision}`)
    expect(prompt).toContain('GOAL:\n准备分平台发布包')
    expect(prompt).toContain('DELIVERABLES:')
    expect(prompt).toContain('BOUNDARY:')
    expect(prompt).toContain('Never grant approval or publish autonomously')
    expect(prompt).toContain('Fix failures and recheck')
    expect(buildCampaignTaskPrompt(campaign!, '准备分平台发布包', true)).toBe(prompt.replace(/^Start/u, 'Continue'))
    expect(prompt).toContain('DESIGN.md')
    expect(prompt).toContain('Preserve the Campaign\'s adopted source')
    expect(prompt).toContain('VERIFY:')
    expect(prompt).toContain('finish the unblocked parts')
  })

  it('validates bounded turns and pending request responses', () => {
    expect(localCodexTurnSchema.parse({ instruction: '继续生成脚本' })).toEqual({ instruction: '继续生成脚本' })
    expect(localCodexResponseSchema.parse({ decision: 'decline', requestId: 4 })).toEqual({ decision: 'decline', requestId: 4 })
    expect(() => localCodexResponseSchema.parse({ requestId: 4 })).toThrow()
  })
})
