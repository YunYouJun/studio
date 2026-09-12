import { createHash } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'
import { readArchiveReferences } from './campaign-archive-references'

const hash = (value: string) => createHash('sha256').update(value).digest('hex')
function fixture() {
  const manifest = JSON.stringify({ archiveId: 'archive', campaignId: 'campaign', assets: [{ assetId: 'itm_master', sha256: 'a'.repeat(64), label: '母版', kind: 'video' }] })
  const bundle = JSON.stringify({ files: [{ path: 'manifest.json', content: manifest }] })
  const archive = { archiveId: 'archive', campaignId: 'campaign', bundleAssetId: 'itm_bundle', bundleSha256: hash(bundle), manifestHash: hash(manifest) }
  const drive = { getDownload: vi.fn().mockResolvedValue({ url: 'https://cos.example/signed' }) }
  return { archive, drive, bundle }
}

describe('archive originals', () => {
  it('reads only the canonical bundle and returns hash-pinned authenticated download links', async () => {
    const { archive, drive, bundle } = fixture()
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(bundle))
    const result = await readArchiveReferences(drive, archive, fetcher)
    expect(drive.getDownload).toHaveBeenCalledExactlyOnceWith('itm_bundle', archive.bundleSha256)
    expect(fetcher).toHaveBeenCalledOnce()
    expect(result.assets[0]?.url).toBe(`/api/drive/items/itm_master/download?sha256=${'a'.repeat(64)}`)
    expect(JSON.stringify(result)).not.toContain('signed')
  })
  it('rejects replaced bundles and independently checks the pinned manifest hash', async () => {
    const { archive, drive, bundle } = fixture()
    await expect(readArchiveReferences(drive, archive, vi.fn<typeof fetch>().mockResolvedValue(new Response('{}')))).rejects.toThrow('bundle hash')
    await expect(readArchiveReferences(drive, { ...archive, manifestHash: '0'.repeat(64) }, vi.fn<typeof fetch>().mockResolvedValue(new Response(bundle)))).rejects.toThrow('manifest hash')
  })
  it('cancels an oversized stream without reading media or trusting Content-Length', async () => {
    const { archive, drive } = fixture()
    const cancel = vi.fn()
    const stream = new ReadableStream({ start(controller) {
      controller.enqueue(new Uint8Array(4 * 1024 * 1024 + 1))
    }, cancel })
    await expect(readArchiveReferences(drive, archive, vi.fn<typeof fetch>().mockResolvedValue(new Response(stream)))).rejects.toThrow('too large')
    expect(cancel).toHaveBeenCalledOnce()
  })
})
