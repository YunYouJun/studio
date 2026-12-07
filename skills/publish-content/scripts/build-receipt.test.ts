import { execFile } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'
import { promisify } from 'node:util'
import { afterEach, describe, expect, it } from 'vitest'
import { skillReceiptSchema } from '../../../apps/web/server/utils/studio-schemas'

const execFileAsync = promisify(execFile)
const temporaryDirectories: string[] = []
const scriptPath = new URL('./build-receipt.mjs', import.meta.url)

async function createFixture(pack: object): Promise<{ campaignPath: string, outputPath: string, packPath: string }> {
  const directory = await mkdtemp(join(tmpdir(), 'studio-publish-content-'))
  temporaryDirectories.push(directory)
  const campaignPath = join(directory, 'campaign.json')
  const packPath = join(directory, 'pack.json')
  const outputPath = join(directory, 'receipt.json')

  await Promise.all([
    writeFile(campaignPath, JSON.stringify({
      id: 'xiaohongshu-launch',
      revision: 2,
      targetPlatforms: ['xiaohongshu'],
      title: 'Xiaohongshu launch',
    })),
    writeFile(packPath, JSON.stringify({
      artifacts: [{
        kind: 'copy',
        platform: 'xiaohongshu',
        ref: '.studio/publish/xiaohongshu-launch/2026-08-07/xiaohongshu.md',
      }],
      invocationId: 'publish-content-xiaohongshu-launch-r2',
      retryable: false,
      warnings: [],
      ...pack,
    })),
  ])

  return { campaignPath, outputPath, packPath }
}

afterEach(async () => {
  await Promise.all(temporaryDirectories.splice(0).map(directory => rm(directory, { force: true, recursive: true })))
})

describe('publish-content receipt builder', () => {
  it('validates Xiaohongshu target coverage and emits a Studio-compatible receipt', async () => {
    const paths = await createFixture({
      outputs: [{
        label: 'Xiaohongshu publish pack',
        platform: 'xiaohongshu',
        value: '.studio/publish/xiaohongshu-launch/2026-08-07/xiaohongshu.md',
      }],
      status: 'requires_action',
      summary: 'Prepared a Xiaohongshu note pack',
    })

    await execFileAsync(process.execPath, [scriptPath.pathname, '--campaign', paths.campaignPath, '--pack', paths.packPath, '--output', paths.outputPath])

    const receipt = JSON.parse(await readFile(paths.outputPath, 'utf8'))
    expect(skillReceiptSchema.parse(receipt)).toEqual(receipt)
    expect(receipt).toMatchObject({
      artifacts: [{
        kind: 'copy',
        platform: 'xiaohongshu',
        ref: '.studio/publish/xiaohongshu-launch/2026-08-07/xiaohongshu.md',
      }],
      campaignId: 'xiaohongshu-launch',
      invocationId: 'publish-content-xiaohongshu-launch-r2',
      requiresApproval: true,
      retryable: false,
      skillId: 'publish-content',
      status: 'requires_action',
      warnings: [],
    })
    expect(receipt.outputs).toContainEqual({
      label: 'Xiaohongshu publish pack',
      value: '.studio/publish/xiaohongshu-launch/2026-08-07/xiaohongshu.md',
    })
    expect(receipt.outputs.some((output: Record<string, unknown>) => 'platform' in output)).toBe(false)
  })

  it('rejects a pack that omits the Xiaohongshu campaign target', async () => {
    const paths = await createFixture({
      outputs: [],
      status: 'requires_action',
      summary: 'Incomplete pack',
    })

    await expect(execFileAsync(process.execPath, [scriptPath.pathname, '--campaign', paths.campaignPath, '--pack', paths.packPath, '--output', paths.outputPath]))
      .rejects
      .toMatchObject({ stderr: expect.stringContaining('pack.outputs is missing the xiaohongshu campaign target') })
  })

  it('records a retryable failed run without fabricating platform artifacts', async () => {
    const paths = await createFixture({
      artifacts: [],
      outputs: [],
      retryable: true,
      retryGuidance: 'Verify the source repository and run the skill again.',
      status: 'failed',
      summary: 'Source verification failed',
      warnings: ['The project source could not be verified.'],
    })

    await execFileAsync(process.execPath, [scriptPath.pathname, '--campaign', paths.campaignPath, '--pack', paths.packPath, '--output', paths.outputPath])

    const receipt = JSON.parse(await readFile(paths.outputPath, 'utf8'))
    expect(receipt).toMatchObject({
      artifacts: [],
      retryable: true,
      retryGuidance: 'Verify the source repository and run the skill again.',
      status: 'failed',
      warnings: ['The project source could not be verified.'],
    })
  })

  it('rejects Xiaohongshu outputs containing anti-diversion violations', async () => {
    const paths = await createFixture({
      outputs: [{
        body: '点击 https://dao.yunle.fun 或搜官网',
        label: 'Xiaohongshu publish pack',
        platform: 'xiaohongshu',
        value: '.studio/publish/xiaohongshu-launch/2026-08-07/xiaohongshu.md',
      }],
      status: 'requires_action',
      summary: 'Prepared a Xiaohongshu note pack',
    })

    await expect(execFileAsync(process.execPath, [scriptPath.pathname, '--campaign', paths.campaignPath, '--pack', paths.packPath, '--output', paths.outputPath]))
      .rejects
      .toMatchObject({ stderr: expect.stringContaining('violates Xiaohongshu anti-diversion rules') })
  })
})
