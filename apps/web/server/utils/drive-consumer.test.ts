import { describe, expect, it, vi } from 'vitest'
import { createStudioDriveConsumerClient } from './drive-consumer-client'

describe('studio Drive consumer BFF', () => {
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
})
