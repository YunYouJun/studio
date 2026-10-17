import type { RecordingCaptureSource, RecordingPreview } from '../../shared/recording-capture-types'
import type { RecordingDeviceReadiness } from '../../shared/recording-preparation-types'
import { afterEach, describe, expect, it } from 'vitest'
import { effectScope, shallowRef } from 'vue'
import { useRecordingPreparation } from './useRecordingPreparation'

const source: RecordingCaptureSource = { label: '当前稿件', revision: 12, contentHash: 'current-hash', campaignId: 'campaign-1', artifactRef: 'git:current', role: 'author' }
const device: RecordingDeviceReadiness = { connected: true, deviceId: 'mic-1', deviceLabel: '外接麦克风' }
const cleanups: (() => void)[] = []

function take(overrides: Partial<RecordingPreview> = {}): RecordingPreview {
  return {
    id: 'take-1',
    source: { ...source },
    blob: new Blob(['synthetic audio'], { type: 'audio/webm' }),
    mimeType: 'audio/webm',
    durationMs: 500,
    recordedAt: '2026-10-07T10:00:00.000Z',
    deviceId: device.deviceId,
    deviceLabel: device.deviceLabel,
    filename: 'take.webm',
    url: 'blob:test',
    cacheState: 'saved',
    audioDownloadRequested: false,
    ...overrides,
  }
}

function setup(takes: RecordingPreview[] = [take()]) {
  const currentSource = shallowRef({ ...source })
  const currentDevice = shallowRef({ ...device })
  const recordings = shallowRef(takes)
  const scope = effectScope()
  const preparation = scope.run(() => useRecordingPreparation(() => currentSource.value, () => currentDevice.value, () => recordings.value))!
  cleanups.push(() => scope.stop())
  return { preparation, currentSource, currentDevice, recordings }
}

afterEach(() => cleanups.splice(0).forEach(cleanup => cleanup()))

describe('recording preparation', () => {
  it('accepts a matching device test only after explicit listening confirmation', () => {
    const { preparation } = setup([take({ source: { ...source, purpose: 'test' } })])
    preparation.scriptChecked.value = true
    expect(preparation.latestTake.value?.source.purpose).toBe('test')
    expect(preparation.ready.value).toBe(false)
    preparation.confirmListening()
    expect(preparation.ready.value).toBe(true)
  })

  it('requires the user to confirm both the displayed script and listening quality', () => {
    const { preparation } = setup()
    expect(preparation.ready.value).toBe(false)
    expect(preparation.nextStep.value).toBe('核对当前显示的稿件')
    preparation.scriptChecked.value = true
    expect(preparation.latestTake.value?.durationMs).toBe(500)
    expect(preparation.ready.value).toBe(false)
    preparation.confirmListening()
    expect(preparation.ready.value).toBe(true)
    expect(preparation.nextStep.value).toContain('留 3 秒安静')
  })

  it.each([
    ['中断恢复', { recovered: true }],
    ['其他设备', { deviceId: 'mic-2' }],
    ['历史未知设备', { deviceId: undefined }],
    ['同 ID 但标签变化', { deviceLabel: '另一麦克风' }],
    ['旧稿件内容', { source: { ...source, contentHash: 'old-hash' } }],
    ['旧稿件版本', { source: { ...source, revision: 11 } }],
    ['其他角色', { source: { ...source, role: 'xiaoyun' } }],
    ['其他活动', { source: { ...source, campaignId: 'campaign-2' } }],
  ] satisfies [string, Partial<RecordingPreview>][])('does not confirm a take from %s', (_, overrides) => {
    const { preparation } = setup([take(overrides)])
    preparation.scriptChecked.value = true
    preparation.confirmListening()
    expect(preparation.latestTake.value).toBeUndefined()
    expect(preparation.listened.value).toBe(false)
    expect(preparation.ready.value).toBe(false)
  })

  it.each(['revision', 'contentHash', 'role'] as const)('resets script and listening confirmation when %s changes', (field) => {
    const { preparation, currentSource } = setup()
    preparation.scriptChecked.value = true
    preparation.confirmListening()
    currentSource.value = { ...currentSource.value, [field]: field === 'revision' ? 13 : 'changed' }
    expect(preparation.scriptChecked.value).toBe(false)
    expect(preparation.listened.value).toBe(false)
    currentSource.value = { ...source }
    expect(preparation.ready.value).toBe(false)
  })

  it('requires a new listening confirmation after changing microphones or reconnecting', () => {
    const { preparation, currentDevice } = setup()
    preparation.scriptChecked.value = true
    preparation.confirmListening()
    currentDevice.value = { ...device, deviceId: 'mic-2' }
    expect(preparation.scriptChecked.value).toBe(true)
    expect(preparation.listened.value).toBe(false)
    currentDevice.value = { ...device }
    expect(preparation.listened.value).toBe(false)
    preparation.confirmListening()
    expect(preparation.ready.value).toBe(true)
    currentDevice.value = { ...device, connected: false }
    currentDevice.value = { ...device }
    expect(preparation.listened.value).toBe(false)
  })

  it('keeps confirmation across normal segment changes and later takes', () => {
    const { preparation, currentSource, recordings } = setup()
    preparation.scriptChecked.value = true
    preparation.confirmListening()
    currentSource.value = { ...source, segmentId: 'segment-2', segmentTitle: '下一段' }
    recordings.value = [take(), take({ id: 'take-2', recordedAt: '2026-10-07T10:01:00.000Z' })]
    expect(preparation.latestTake.value?.id).toBe('take-2')
    expect(preparation.ready.value).toBe(true)
  })

  it('does not restore confirmations in another session', () => {
    const first = setup().preparation
    first.scriptChecked.value = true
    first.confirmListening()
    expect(first.ready.value).toBe(true)
    expect(setup().preparation.ready.value).toBe(false)
  })
})
