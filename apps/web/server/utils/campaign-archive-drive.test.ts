import { Buffer } from 'node:buffer'
import { createHash } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'
import { verifyCampaignArchiveArtifact } from './campaign-archive-drive'

const content = '{"schema":"studio-campaign-archive/v1"}\n'
const artifact = {
  byteLength: Buffer.byteLength(content),
  content,
  mediaType: 'application/json' as const,
  name: 'campaign-test-2026.08.17.1.archive.json',
  sha256: createHash('sha256').update(content).digest('hex'),
}

describe('verifyCampaignArchiveArtifact', () => {
  it('accepts exact Drive bytes', async () => {
    const drive = { getDownload: vi.fn().mockResolvedValue({ url: 'https://download.example/archive' }) }
    const fetcher = vi.fn().mockResolvedValue(new Response(content))
    await expect(verifyCampaignArchiveArtifact(drive, 'asset-1', artifact, fetcher)).resolves.toBeUndefined()
  })

  it('rejects changed Drive bytes', async () => {
    const drive = { getDownload: vi.fn().mockResolvedValue({ url: 'https://download.example/archive' }) }
    const fetcher = vi.fn().mockResolvedValue(new Response(`${content}changed`))
    await expect(verifyCampaignArchiveArtifact(drive, 'asset-1', artifact, fetcher)).rejects.toThrow('byte length')
  })
})
