import { describe, expect, it, vi } from 'vitest'
import { bootstrapStudioSessionFromHost } from './identity-bootstrap'

describe('studio identity bootstrap', () => {
  it('falls back to the standard browser redirect without a host bridge', async () => {
    const requestAuthorization = vi.fn().mockResolvedValue(null)
    const startRedirect = vi.fn().mockResolvedValue(undefined)

    const completed = await bootstrapStudioSessionFromHost({
      cloudbaseEnvId: 'yunlefun-env',
      ssoClientId: 'studio-web',
      ssoExchangeUrl: 'https://api.yunle.fun/sso-ticket',
      ssoOrigin: 'https://www.yunle.fun',
      ssoRedirectUri: 'https://studio.yunyoujun.cn/',
    }, {
      requestAuthorization,
      startRedirect,
    })

    expect(completed).toBe(false)
    expect(requestAuthorization).toHaveBeenCalledWith({
      clientId: 'studio-web',
      redirectUri: 'https://studio.yunyoujun.cn/',
      scope: ['identity:bootstrap'],
      ssoOrigin: 'https://www.yunle.fun',
    })
    expect(startRedirect).toHaveBeenCalledWith({
      clientId: 'studio-web',
      redirectUri: 'https://studio.yunyoujun.cn/',
      scope: ['identity:bootstrap'],
      ssoOrigin: 'https://www.yunle.fun',
    })
  })
})
