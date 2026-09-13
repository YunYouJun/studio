import { expect, it } from 'vitest'
import { getLocalCodexStatus } from './local-codex-status'

it('does not confuse an available CLI with a started publication', () => {
  expect(getLocalCodexStatus({ available: true, monitorOnly: true }).label).toBe('尚未启动')
  expect(getLocalCodexStatus({}).label).toBe('正在检查')
  expect(getLocalCodexStatus({ available: false }).label).toBe('执行器不可用')
})
it('shows startup and queue failures instead of a misleading ready badge', () => {
  expect(getLocalCodexStatus({ available: true, blocked: '等待小红书' })).toMatchObject({ label: '未启动 · 等待前置平台', detail: '等待小红书' })
  expect(getLocalCodexStatus({ available: true, error: '登录失效' })).toMatchObject({ label: '未能启动', detail: '登录失效' })
})
it('separates executor completion from verified publication', () => {
  expect(getLocalCodexStatus({ status: 'completed', monitorOnly: true }).detail).toContain('不等于发布成功')
  expect(getLocalCodexStatus({ starting: true }).label).toBe('正在启动')
})
