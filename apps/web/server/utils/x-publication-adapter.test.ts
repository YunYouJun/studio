import type { Campaign, Publication } from '@yunyoujun/studio-core'
import { createHash } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'
import { createXPublicationAdapter, XPublicationAdapterError } from './x-publication-adapter'

const gif = new TextEncoder().encode('GIF89a-studio-test')
const gifSha256 = createHash('sha256').update(gif).digest('hex')

function campaign(publication: Publication): Campaign {
  return {
    assets: publication.pack?.assetIds.length
      ? [{ assetId: publication.pack.assetIds[0]!, kind: 'image', label: 'Loop GIF', provider: 'drive', sha256: gifSha256 }]
      : [],
    createdAt: '2026-08-16T12:00:00.000Z',
    id: 'ak-ui-x',
    nextAction: 'Review X',
    projectUrl: 'https://github.com/YunYouJun/ak-ui',
    publications: [publication],
    revision: 8,
    stage: 'prepared',
    summary: 'ak-ui launch',
    targetPlatforms: ['x'],
    title: 'ak-ui launch',
    updatedAt: '2026-08-16T12:00:00.000Z',
  }
}

function xPublication(assetIds: string[] = ['itm_gif']): Publication {
  return {
    pack: {
      assetIds,
      body: '七年前咕掉的 ak-ui，被我用 AI 重新启动了。\nhttps://ak-ui.yyj.moe',
      contentHash: 'a'.repeat(64),
      preparedAt: '2026-08-16T12:00:00.000Z',
      sourceRevision: 1,
      summary: 'Chinese X launch',
      tags: ['opensource', 'aicoding'],
      title: 'ak-ui revival',
    },
    platform: 'x',
    status: 'publishing',
  }
}

describe('x publication adapter', () => {
  it('verifies the Drive GIF, uploads it in chunks, and creates one post', async () => {
    const fetch = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      const url = String(input)
      if (url.endsWith('/2/oauth2/token'))
        return Response.json({ access_token: 'x-access-token' })
      if (url === 'https://private.example.test/ak-ui.gif')
        return new Response(gif, { headers: { 'content-type': 'image/gif' } })
      if (url.endsWith('/2/media/upload') && init?.body instanceof FormData) {
        const command = init.body.get('command')
        if (command === 'INIT')
          return Response.json({ data: { id: '1880028106020515840' } })
        if (command === 'APPEND')
          return new Response(null, { status: 204 })
        if (command === 'FINALIZE')
          return Response.json({ data: { id: '1880028106020515840' } })
      }
      if (url.endsWith('/2/tweets'))
        return Response.json({ data: { id: '1957000000000000000' } }, { status: 201 })
      return Response.json({}, { status: 500 })
    })
    const drive = {
      completeUpload: vi.fn(),
      createUpload: vi.fn(),
      getDownload: vi.fn(async () => ({
        contentDisposition: 'attachment; filename="ak-ui.gif"',
        expiresAt: '2026-08-16T13:00:00.000Z',
        url: 'https://private.example.test/ak-ui.gif',
      })),
    }
    const publication = xPublication()
    const adapter = createXPublicationAdapter({
      config: { clientId: 'client-id', clientSecret: 'client-secret', refreshToken: 'refresh-token' },
      drive,
      fetch: fetch as typeof globalThis.fetch,
      now: () => new Date('2026-08-16T12:00:10.000Z'),
    })

    await expect(adapter.publish(campaign(publication), publication)).resolves.toEqual({
      contentId: '1957000000000000000',
      publishedAt: '2026-08-16T12:00:10.000Z',
      url: 'https://x.com/i/web/status/1957000000000000000',
    })
    const createPostCall = fetch.mock.calls.find(([url]) => String(url).endsWith('/2/tweets'))
    expect(JSON.parse(String(createPostCall?.[1]?.body))).toEqual({
      media: { media_ids: ['1880028106020515840'] },
      text: '七年前咕掉的 ak-ui，被我用 AI 重新启动了。\nhttps://ak-ui.yyj.moe\n\n#opensource #aicoding',
    })
  })

  it('marks only an indeterminate create-post response as unknown and never retries it', async () => {
    const fetch = vi.fn(async (input: string | URL | Request) => {
      if (String(input).endsWith('/2/oauth2/token'))
        return Response.json({ access_token: 'x-access-token' })
      throw new TypeError('connection closed')
    })
    const publication = xPublication([])
    const adapter = createXPublicationAdapter({
      config: { clientId: 'client-id', clientSecret: 'client-secret', refreshToken: 'refresh-token' },
      drive: { completeUpload: vi.fn(), createUpload: vi.fn(), getDownload: vi.fn() },
      fetch: fetch as typeof globalThis.fetch,
    })

    const failure = await adapter.publish(campaign(publication), publication).catch(error => error)
    expect(failure).toBeInstanceOf(XPublicationAdapterError)
    expect(failure).toMatchObject({ code: 'POST_RESULT_UNKNOWN', outcome: 'unknown' })
    expect(fetch).toHaveBeenCalledTimes(2)
  })
})
