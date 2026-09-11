import type { Campaign, Publication } from '@yunyoujun/studio-core'
import { describe, expect, it } from 'vitest'
import { assertBilibiliVideoPack, createBilibiliBrowserHandoff } from './bilibili-browser-handoff'

function fixture() {
  const assets = [
    { assetId: 'video', kind: 'video', label: 'Master', provider: 'drive', sha256: 'a'.repeat(64) },
    { assetId: 'cover', kind: 'cover', label: 'Cover', provider: 'drive', sha256: 'b'.repeat(64) },
  ]
  const publication = {
    platform: 'bilibili',
    status: 'publishing',
    pack: { assetIds: ['video', 'cover'], body: 'Description', contentHash: 'c'.repeat(64), format: 'video', preparedAt: '2026-09-10T00:00:00.000Z', sourceRevision: 3, summary: 'Video', tags: ['UI'], title: 'Title' },
    dispatch: { adapter: 'bilibili-browser', assetHashes: { video: 'a'.repeat(64), cover: 'b'.repeat(64) }, attemptId: 'attempt-1', packHash: 'c'.repeat(64), sourceRevision: 3, startedAt: '2026-09-10T00:00:00.000Z', startedBy: 'owner', state: 'in_progress' },
  } as Publication
  return { campaign: { assets, revision: 7 } as Campaign, publication, attemptId: 'attempt-1', receiptId: 'receipt-1' }
}

describe('bilibili browser handoff', () => {
  it('passes exact video, cover, title, body and tags without publishing', () => {
    expect(createBilibiliBrowserHandoff(fixture())).toMatchObject({ outcome: 'handoff', title: 'Title', postText: 'Description', tags: ['UI'], assets: [{ assetId: 'video' }, { assetId: 'cover' }] })
  })
  it('rejects changed media or a mismatched attempt before browser upload', () => {
    const input = fixture()
    input.campaign.assets[0]!.sha256 = 'd'.repeat(64)
    expect(() => createBilibiliBrowserHandoff(input)).toThrow('matching immutable dispatch')
    expect(() => createBilibiliBrowserHandoff({ ...fixture(), attemptId: 'different' })).toThrow('matching immutable dispatch')
  })
  it('rejects missing cover and dynamic packs', () => {
    const input = fixture()
    input.publication.pack!.assetIds = ['video']
    expect(() => assertBilibiliVideoPack(input.campaign, input.publication)).toThrow('one pinned cover')
    input.publication.pack!.format = 'dynamic'
    expect(() => assertBilibiliVideoPack(input.campaign, input.publication)).toThrow()
  })
})
