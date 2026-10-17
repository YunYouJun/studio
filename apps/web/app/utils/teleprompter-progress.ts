import type { RecordingCaptureSession, RecordingCaptureSource } from '../../shared/recording-capture-types'

type ScriptIdentity = Pick<RecordingCaptureSource, 'revision' | 'contentHash' | 'role'>

/**
 * Counts formal takes per segment for the script version and role currently on screen.
 * Test takes, empty captures and takes recorded against another revision do not count as progress.
 */
export function countSegmentTakes(takes: readonly Pick<RecordingCaptureSession, 'durationMs' | 'source'>[], script: ScriptIdentity): Map<string, number> {
  const counts = new Map<string, number>()
  for (const take of takes) {
    const { source } = take
    if (source.purpose === 'test' || !source.segmentId || take.durationMs <= 0)
      continue
    if (String(source.revision) !== String(script.revision) || source.contentHash !== script.contentHash || (source.role ?? '') !== (script.role ?? ''))
      continue
    counts.set(source.segmentId, (counts.get(source.segmentId) ?? 0) + 1)
  }
  return counts
}
