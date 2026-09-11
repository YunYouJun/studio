import { describe, expect, it, vi } from 'vitest'
import { createStudioDriveConsumerClient } from './drive-consumer-client'

describe('studio Drive consumer BFF', () => {
  it('preserves nested Nitro errors and distinguishes upstream credentials from the Studio session', async () => {
    const client = createStudioDriveConsumerClient({
      apiBase: 'https://drive.yunle.fun/api/v1',
      bearerToken: 'cred_studio_202608.server-secret-with-at-least-32-characters',
      delegatedUserId: 'yunyoujun',
      spaceId: 'spc_studio',
      fetch: vi.fn(async () => Response.json({
        error: true,
        statusCode: 401,
        statusMessage: 'Authorization required',
        data: { error: { code: 'UNAUTHENTICATED', message: 'Authorization required', requestId: 'req_upstream', retryable: false, details: { secret: 'private' } } },
      }, { status: 401 })),
    })
    const failure = await client.completeUpload('upl_audio', 'studio-complete-audio-20260811').catch(error => error)
    expect(failure).toMatchObject({ statusCode: 502, data: {
      code: 'UNAUTHENTICATED',
      origin: 'drive',
      upstreamStatus: 401,
      requestId: 'req_upstream',
      retryable: false,
    } })
    expect(failure.data).not.toHaveProperty('details')
  })
  it('fixes the Drive Space server-side and preserves the delegated Studio user', async () => {
    const fetch = vi.fn(async () => Response.json({
      capability: { credentials: {}, expiresAt: '2026-08-11T12:15:00.000Z', stagingKey: 'staging/exact' },
      item: { id: 'itm_audio' },
      uploadId: 'upl_audio',
    }))
    const client = createStudioDriveConsumerClient({
      apiBase: 'https://drive.yunle.fun/api/v1',
      bearerToken: 'cred_studio_202608.server-secret-with-at-least-32-characters',
      delegatedUserId: 'yunyoujun',
      fetch,
      spaceId: 'spc_studio',
    })

    await client.createUpload({
      bytes: 576_102,
      contentType: 'audio/wav',
      name: 'narration.wav',
      parentId: null,
    }, 'studio-reserve-audio-20260811')

    expect(fetch).toHaveBeenCalledWith('https://drive.yunle.fun/api/v1/uploads', expect.objectContaining({
      body: JSON.stringify({
        bytes: 576_102,
        contentType: 'audio/wav',
        name: 'narration.wav',
        parentId: null,
        spaceId: 'spc_studio',
      }),
      headers: expect.objectContaining({
        'authorization': 'Bearer cred_studio_202608.server-secret-with-at-least-32-characters',
        'idempotency-key': 'studio-reserve-audio-20260811',
        'x-drive-delegated-user-id': 'yunyoujun',
      }),
    }))
  })

  it('returns only safe Drive problem metadata on control-plane failure', async () => {
    const fetch = vi.fn(async () => Response.json({
      error: {
        code: 'QUOTA_EXCEEDED',
        details: { private: 'must not cross the BFF' },
        message: 'Space quota exceeded',
        requestId: 'req_quota_1',
        retryable: false,
        status: 409,
      },
    }, { status: 409 }))
    const client = createStudioDriveConsumerClient({
      apiBase: 'https://drive.yunle.fun/api/v1',
      bearerToken: 'cred_studio_202608.server-secret-with-at-least-32-characters',
      delegatedUserId: 'yunyoujun',
      fetch,
      spaceId: 'spc_studio',
    })

    const failure = await client.completeUpload('upl_audio', 'studio-complete-audio-20260811').catch(error => error)

    expect(failure).toMatchObject({
      data: { code: 'QUOTA_EXCEEDED', requestId: 'req_quota_1', retryable: false },
      statusCode: 409,
      statusMessage: 'Space quota exceeded',
    })
    expect(failure.data).not.toHaveProperty('details')
  })

  it('requests an exact-item download capability with the scoped credential', async () => {
    const fetch = vi.fn(async () => Response.json({
      contentDisposition: 'attachment; filename="ak-ui.gif"',
      expiresAt: '2026-08-16T13:15:00.000Z',
      url: 'https://private.example.test/signed-ak-ui.gif',
    }))
    const client = createStudioDriveConsumerClient({
      apiBase: 'https://drive.yunle.fun/api/v1',
      bearerToken: 'cred_studio_202608.server-secret-with-at-least-32-characters',
      delegatedUserId: 'yunyoujun',
      fetch,
      spaceId: 'spc_studio',
    })

    await expect(client.getDownload('itm_ak_ui_gif')).resolves.toMatchObject({
      expiresAt: '2026-08-16T13:15:00.000Z',
    })
    expect(fetch).toHaveBeenCalledWith(
      'https://drive.yunle.fun/api/v1/items/itm_ak_ui_gif/download',
      expect.objectContaining({
        headers: expect.objectContaining({
          'authorization': 'Bearer cred_studio_202608.server-secret-with-at-least-32-characters',
          'x-drive-delegated-user-id': 'yunyoujun',
        }),
        method: 'GET',
      }),
    )
  })
})
