import { describe, expect, it } from 'vitest'
import { getApiErrorMessage } from './api-errors'

describe('aPI error presentation', () => {
  it('shows the actionable server message instead of the ofetch request wrapper', () => {
    const error = Object.assign(new Error('[POST] /api/drive/uploads: 409'), {
      data: { statusMessage: 'Storage limit reached', data: { origin: 'drive', code: 'QUOTA_EXCEEDED', requestId: 'req_123' } },
    })
    expect(getApiErrorMessage(error)).toContain('空间不足')
    expect(getApiErrorMessage(error)).toContain('req_123')
    expect(getApiErrorMessage(error)).not.toContain('[POST]')
  })
  it('does not ask the user to log in again for an upstream service credential failure', () => {
    const error = { data: { statusCode: 502, data: { origin: 'drive', upstreamStatus: 401 } } }
    expect(getApiErrorMessage(error)).toContain('服务凭据')
    expect(getApiErrorMessage(error)).not.toContain('重新登录')
  })
  it('preserves validation details when Nitro uses the generic HTTP status text', () => {
    const message = '读字窗口止秒必须大于起秒'
    expect(getApiErrorMessage({ data: { statusCode: 400, statusMessage: 'Server Error', message } })).toBe(message)
  })
  it('asks for login only when the Studio session itself expired', () => {
    expect(getApiErrorMessage({ data: { statusCode: 401 } })).toContain('重新登录')
  })
})
