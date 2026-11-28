import { randomUUID } from 'node:crypto'
import { lstat, mkdir, open, readdir, readFile, rename, rm, stat, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

interface LocalControlLockOptions {
  heartbeatIntervalMs?: number
  onBeforeReleaseCommit?: () => Promise<void>
  retryDelayMs?: number
  staleAfterMs?: number
  timeoutMs?: number
}

interface LockLeaseMetadata {
  fenced?: boolean
  heartbeatAt?: number
  lockId?: string
  startedAt?: number
  state?: 'aborted' | 'active' | 'claiming' | 'released'
}

interface EpochInspectionResult {
  lockId?: string
  nextHbSeq: number
  status: 'aborted' | 'fresh' | 'missing' | 'released' | 'stale'
}

interface PriorStaleEpoch {
  epochName: string
  lockId?: string
  nextHbSeq: number
}

const DEFAULT_LOCK_TIMEOUT_MS = 15_000
const DEFAULT_LOCK_RETRY_MS = 25
const DEFAULT_STALE_LOCK_MS = 60_000
const LEGACY_LOCK_NAME = '.studio-control.lock'
const LEGACY_LOCK_META_NAME = '.studio-control.lock.meta'
const LEGACY_OWNER_FILE_NAME = 'owner.json'
const EPOCH_DIRECTORY_NAME = '.studio-control.lock.d'
const EPOCH_LOCK_PATTERN = /^epoch-(\d+)\.lock$/u
const EPOCH_RELEASE_TMP_PATTERN = /^epoch-(\d+)\.release\.tmp$/u
const HB_SEQ_PATTERN = /^hb-([\w-]+)-(\d+)\.json$/u
const HB_LEGACY_PATTERN = /^hb-([\w-]+)\.(?:json|tmp)$/u

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms))
}

function parseTimestamp(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value))
    return value
  if (typeof value === 'string') {
    const parsed = Date.parse(value)
    if (Number.isFinite(parsed))
      return parsed
  }
  return undefined
}

function parseLockMetadata(raw: string): LockLeaseMetadata | undefined {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  }
  catch {
    return undefined
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
    return undefined

  const record = parsed as Record<string, unknown>
  const lockId = typeof record.lockId === 'string' && /^[\w-]+$/u.test(record.lockId)
    ? record.lockId
    : undefined
  const startedAt = parseTimestamp(record.startedAt)
  const heartbeatAt = parseTimestamp(record.heartbeatAt)
  const fenced = record.fenced === true
  const state = record.state === 'released'
    ? 'released'
    : record.state === 'aborted'
      ? 'aborted'
      : record.state === 'claiming'
        ? 'claiming'
        : record.state === 'active'
          ? 'active'
          : undefined

  return { fenced, heartbeatAt, lockId, startedAt, state }
}

async function readLegacyHeartbeatFile(dir: string, lockId: string | undefined): Promise<number> {
  if (!lockId)
    return 0
  try {
    const raw = await readFile(join(dir, `hb-${lockId}.json`), 'utf8')
    return parseLockMetadata(raw)?.heartbeatAt ?? 0
  }
  catch {
    return 0
  }
}

async function readLegacyDirectoryActivity(
  lockDir: string,
  dirMtimeMs: number,
): Promise<{ lastBeatMs: number }> {
  const ownerPath = join(lockDir, LEGACY_OWNER_FILE_NAME)
  let ownerRaw: string
  let ownerMtimeMs: number
  try {
    const [raw, ownerStat] = await Promise.all([
      readFile(ownerPath, 'utf8'),
      stat(ownerPath),
    ])
    ownerRaw = raw
    ownerMtimeMs = ownerStat.mtimeMs
  }
  catch {
    return { lastBeatMs: dirMtimeMs }
  }

  const owner = parseLockMetadata(ownerRaw)
  let lastBeatMs = owner?.heartbeatAt ?? owner?.startedAt ?? ownerMtimeMs

  if (owner?.lockId) {
    const hbBeat = await readLegacyHeartbeatFile(lockDir, owner.lockId)
    if (hbBeat > lastBeatMs)
      lastBeatMs = hbBeat
  }

  return { lastBeatMs }
}

async function isLegacyLockFresh(
  legacyLockPath: string,
  referenceNowMs: number,
  staleAfterMs: number,
): Promise<boolean> {
  let info: Awaited<ReturnType<typeof lstat>>
  try {
    info = await lstat(legacyLockPath)
  }
  catch {
    return false
  }

  if (!info.isDirectory()) {
    let parsed: LockLeaseMetadata | undefined
    if (info.size > 0 && info.size <= 4096) {
      try {
        parsed = parseLockMetadata(await readFile(legacyLockPath, 'utf8'))
      }
      catch {
        parsed = undefined
      }
    }
    const lastBeatMs = parsed?.heartbeatAt ?? parsed?.startedAt ?? info.mtimeMs
    return referenceNowMs - lastBeatMs <= staleAfterMs
  }

  // Read legacy directory metadata read-only without mutating files so ownerless mtime stays untouched.
  const { lastBeatMs } = await readLegacyDirectoryActivity(legacyLockPath, info.mtimeMs)
  return referenceNowMs - lastBeatMs <= staleAfterMs
}

async function inspectOwnerHeartbeats(
  epochDir: string,
  lockId: string | undefined,
): Promise<{ freshUnknown: boolean, lastBeatMs: number, nextHbSeq: number }> {
  if (!lockId)
    return { freshUnknown: false, lastBeatMs: 0, nextHbSeq: 1 }

  let entries: string[]
  try {
    entries = await readdir(epochDir)
  }
  catch {
    return { freshUnknown: true, lastBeatMs: 0, nextHbSeq: 1 }
  }

  const ownedSeqs: Array<{ name: string, seq: number }> = []
  for (const name of entries) {
    const match = HB_SEQ_PATTERN.exec(name)
    if (match && match[1] === lockId)
      ownedSeqs.push({ name, seq: Number(match[2]) })
  }
  ownedSeqs.sort((left, right) => right.seq - left.seq)

  const highestSeq = ownedSeqs[0]?.seq ?? 0
  let lastBeatMs = 0

  for (const item of ownedSeqs) {
    const hbPath = join(epochDir, item.name)
    try {
      const [raw, hbStat] = await Promise.all([
        readFile(hbPath, 'utf8'),
        stat(hbPath),
      ])
      const parsed = parseLockMetadata(raw)
      if (parsed?.fenced)
        continue
      lastBeatMs = parsed?.heartbeatAt ?? hbStat.mtimeMs
      break
    }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT')
        continue
      return { freshUnknown: true, lastBeatMs: 0, nextHbSeq: highestSeq + 1 }
    }
  }

  return {
    freshUnknown: false,
    lastBeatMs,
    nextHbSeq: highestSeq + 1,
  }
}

async function inspectEpochLock(
  epochDir: string,
  epochName: string,
  referenceNowMs: number,
  staleAfterMs: number,
): Promise<EpochInspectionResult> {
  const epochPath = join(epochDir, epochName)
  let raw: string
  let epochStat: Awaited<ReturnType<typeof stat>>
  try {
    ;[raw, epochStat] = await Promise.all([
      readFile(epochPath, 'utf8'),
      stat(epochPath),
    ])
  }
  catch (error) {
    return {
      nextHbSeq: 1,
      status: (error as NodeJS.ErrnoException).code === 'ENOENT' ? 'missing' : 'fresh',
    }
  }

  const parsed = parseLockMetadata(raw)
  if (parsed?.state === 'released') {
    return { lockId: parsed.lockId, nextHbSeq: 1, status: 'released' }
  }
  if (parsed?.state === 'aborted') {
    return { lockId: parsed.lockId, nextHbSeq: 1, status: 'aborted' }
  }

  const hb = await inspectOwnerHeartbeats(epochDir, parsed?.lockId)
  if (hb.freshUnknown) {
    return {
      lockId: parsed?.lockId,
      nextHbSeq: hb.nextHbSeq,
      status: 'fresh',
    }
  }

  const lastBeatMs = Math.max(
    parsed?.heartbeatAt ?? parsed?.startedAt ?? epochStat.mtimeMs,
    hb.lastBeatMs,
  )
  return {
    lockId: parsed?.lockId,
    nextHbSeq: hb.nextHbSeq,
    status: referenceNowMs - lastBeatMs <= staleAfterMs ? 'fresh' : 'stale',
  }
}

async function listEpochLocks(epochDir: string): Promise<Array<{ epoch: number, name: string }>> {
  const entries = await readdir(epochDir)
  const locks: Array<{ epoch: number, name: string }> = []
  for (const name of entries) {
    const match = EPOCH_LOCK_PATTERN.exec(name)
    if (!match)
      continue
    locks.push({ epoch: Number(match[1]), name })
  }
  locks.sort((left, right) => right.epoch - left.epoch)
  return locks
}

async function writeEpochState(
  epochPath: string,
  state: 'aborted' | 'active' | 'released',
  lockId: string,
  startedAt: number,
  heartbeatAt = Date.now(),
): Promise<boolean> {
  try {
    await writeFile(epochPath, JSON.stringify({
      heartbeatAt,
      lockId,
      startedAt,
      state,
    }), 'utf8')
    return true
  }
  catch {
    return false
  }
}

async function arePredecessorsSafe(
  epochDir: string,
  priorStales: PriorStaleEpoch[],
  staleAfterMs: number,
): Promise<boolean> {
  for (const prior of priorStales) {
    const inspection = await inspectEpochLock(epochDir, prior.epochName, Date.now(), staleAfterMs)
    if (inspection.status === 'fresh')
      return false
  }
  return true
}

async function fencePredecessors(
  epochDir: string,
  priorStales: PriorStaleEpoch[],
  claimedByEpoch: number,
  staleAfterMs: number,
): Promise<boolean> {
  const nextSeqByLockId = new Map<string, number>()
  for (const prior of priorStales) {
    if (!prior.lockId)
      continue
    const existing = nextSeqByLockId.get(prior.lockId) ?? 0
    if (prior.nextHbSeq > existing)
      nextSeqByLockId.set(prior.lockId, prior.nextHbSeq)
  }

  for (const [targetLockId, targetSeq] of nextSeqByLockId) {
    const fencePath = join(epochDir, `hb-${targetLockId}-${targetSeq}.json`)
    try {
      const fenceHandle = await open(fencePath, 'wx')
      try {
        await fenceHandle.writeFile(JSON.stringify({
          fenced: true,
          fencedByEpoch: claimedByEpoch,
          lockId: targetLockId,
        }))
      }
      finally {
        await fenceHandle.close().catch(() => {})
      }
    }
    catch {
      return false
    }
  }

  return arePredecessorsSafe(epochDir, priorStales, staleAfterMs)
}

/** Explicit fail-closed allowlist: returns only lockIds proven released or aborted with zero read errors. */
async function collectDisposableLockIds(epochDir: string, ownedLockId: string): Promise<Set<string>> {
  const disposable = new Set<string>()
  const nonDisposable = new Set<string>([ownedLockId])

  try {
    const epochs = await listEpochLocks(epochDir)
    for (const entry of epochs) {
      const raw = await readFile(join(epochDir, entry.name), 'utf8')
      const parsed = parseLockMetadata(raw)
      if (!parsed?.lockId)
        continue
      if (parsed.state === 'released' || parsed.state === 'aborted')
        disposable.add(parsed.lockId)
      else
        nonDisposable.add(parsed.lockId)
    }
  }
  catch {
    return new Set()
  }

  for (const id of nonDisposable)
    disposable.delete(id)
  return disposable
}

async function cleanupSupersededArtifacts(
  epochDir: string,
  legacyLockPath: string,
  legacyMetaPath: string,
  ownedEpoch: number,
  ownedLockId: string,
  staleAfterMs: number,
): Promise<void> {
  if (ownedEpoch > 0) {
    const retentionMs = Math.max(staleAfterMs * 4, 10_000)
    const disposableLockIds = await collectDisposableLockIds(epochDir, ownedLockId)

    try {
      const entries = await readdir(epochDir)
      for (const name of entries) {
        const tmpMatch = EPOCH_RELEASE_TMP_PATTERN.exec(name)
        if (tmpMatch && Number(tmpMatch[1]) < ownedEpoch) {
          const tmpPath = join(epochDir, name)
          try {
            const tmpStat = await stat(tmpPath)
            if (Date.now() - tmpStat.mtimeMs > retentionMs)
              await rm(tmpPath, { force: true }).catch(() => {})
          }
          catch {}
          continue
        }

        const hbMatch = HB_SEQ_PATTERN.exec(name) ?? HB_LEGACY_PATTERN.exec(name)
        if (hbMatch && disposableLockIds.has(hbMatch[1]!)) {
          const hbPath = join(epochDir, name)
          try {
            const hbStat = await stat(hbPath)
            if (Date.now() - hbStat.mtimeMs > retentionMs)
              await rm(hbPath, { force: true }).catch(() => {})
          }
          catch {}
        }
      }
    }
    catch {}
  }

  try {
    const legacyInfo = await lstat(legacyLockPath)
    if (Date.now() - legacyInfo.mtimeMs > staleAfterMs && !await isLegacyLockFresh(legacyLockPath, Date.now(), staleAfterMs)) {
      if (!legacyInfo.isDirectory())
        await unlink(legacyLockPath).catch(() => {})
      else
        await rm(legacyLockPath, { force: true, recursive: true }).catch(() => {})
      await rm(legacyMetaPath, { force: true }).catch(() => {})
    }
  }
  catch {
    await rm(legacyMetaPath, { force: true }).catch(() => {})
  }
}

/**
 * Coordinates local `.studio/control` mutations across concurrent web-server and CLI processes
 * using monotonic exclusive epoch lockfiles inside a permanent lock directory.
 */
export async function withLocalControlLock<T>(
  controlDirectory: string,
  task: () => Promise<T>,
  options: LocalControlLockOptions = {},
): Promise<T> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_LOCK_TIMEOUT_MS
  const retryDelayMs = options.retryDelayMs ?? DEFAULT_LOCK_RETRY_MS
  const staleAfterMs = options.staleAfterMs ?? DEFAULT_STALE_LOCK_MS
  const maxClaimWindowMs = Math.max(1, Math.floor(staleAfterMs / 2))
  const maxHbWriteWindowMs = Math.max(1, Math.floor(staleAfterMs / 3))
  const legacyLockPath = join(controlDirectory, LEGACY_LOCK_NAME)
  const legacyMetaPath = join(controlDirectory, LEGACY_LOCK_META_NAME)
  const epochDir = join(controlDirectory, EPOCH_DIRECTORY_NAME)
  const deadline = Date.now() + timeoutMs

  await mkdir(controlDirectory, { recursive: true })

  let myEpoch = -1
  let lockId = ''
  let startedAt = 0
  let attempt = 0

  while (true) {
    // Sample before reading legacy/epoch state so slow reads count against the claim window.
    const claimAttemptAt = Date.now()
    if (attempt > 0 && claimAttemptAt >= deadline)
      throw new Error(`Timed out waiting for local Studio control lock: ${epochDir}`)

    if (await isLegacyLockFresh(legacyLockPath, claimAttemptAt, staleAfterMs)) {
      attempt += 1
      const remainingMs = deadline - Date.now()
      if (remainingMs <= 0)
        throw new Error(`Timed out waiting for local Studio control lock: ${epochDir}`)
      await sleep(Math.min(retryDelayMs, remainingMs))
      continue
    }

    await mkdir(epochDir, { recursive: true })

    const epochs = await listEpochLocks(epochDir)
    const nextEpoch = (epochs[0]?.epoch ?? -1) + 1
    let shouldWait = false
    const priorStales: PriorStaleEpoch[] = []

    for (const entry of epochs) {
      const inspection = await inspectEpochLock(epochDir, entry.name, claimAttemptAt, staleAfterMs)
      if (inspection.status === 'aborted' || inspection.status === 'missing')
        continue
      if (inspection.status === 'released')
        break
      if (inspection.status === 'fresh') {
        shouldWait = true
        break
      }
      priorStales.push({
        epochName: entry.name,
        lockId: inspection.lockId,
        nextHbSeq: inspection.nextHbSeq,
      })
    }

    if (!shouldWait && (attempt === 0 || Date.now() < deadline) && Date.now() - claimAttemptAt < maxClaimWindowMs) {
      const claimPath = join(epochDir, `epoch-${nextEpoch}.lock`)
      let claimHandle: Awaited<ReturnType<typeof open>> | undefined
      let claimed = false
      try {
        claimHandle = await open(claimPath, 'wx')
        claimed = true
      }
      catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST')
          throw error
      }

      if (claimed && claimHandle) {
        const candidateId = randomUUID()
        const timedOutInOpen = Date.now() - claimAttemptAt >= maxClaimWindowMs
        let writeError: unknown
        try {
          await claimHandle.writeFile(JSON.stringify({
            heartbeatAt: timedOutInOpen ? Date.now() : claimAttemptAt,
            lockId: candidateId,
            startedAt: claimAttemptAt,
            state: timedOutInOpen ? 'aborted' : 'claiming',
          }))
        }
        catch (error) {
          writeError = error
        }
        finally {
          await claimHandle.close().catch(() => {})
        }

        if (writeError !== undefined) {
          try {
            await writeFile(claimPath, JSON.stringify({
              heartbeatAt: Date.now(),
              lockId: candidateId,
              startedAt: claimAttemptAt,
              state: 'aborted',
            }), 'utf8')
          }
          catch {
            throw writeError
          }
        }
        else if (!timedOutInOpen) {
          const allFenced = priorStales.length
            ? await fencePredecessors(epochDir, priorStales, nextEpoch, staleAfterMs)
            : true

          if (!allFenced) {
            await writeEpochState(claimPath, 'aborted', candidateId, claimAttemptAt)
          }
          else {
            await cleanupSupersededArtifacts(epochDir, legacyLockPath, legacyMetaPath, nextEpoch, candidateId, staleAfterMs)
            const prePromoteEpochs = await listEpochLocks(epochDir)
            const prePromoteSafe = await arePredecessorsSafe(epochDir, priorStales, staleAfterMs)
            if (
              !prePromoteSafe
              || prePromoteEpochs.some(item => item.epoch > nextEpoch)
              || Date.now() - claimAttemptAt >= maxClaimWindowMs
              || (attempt > 0 && Date.now() >= deadline)
            ) {
              await writeEpochState(claimPath, 'aborted', candidateId, claimAttemptAt)
            }
            else {
              const promoted = await writeEpochState(claimPath, 'active', candidateId, claimAttemptAt, claimAttemptAt)
              if (!promoted) {
                await writeEpochState(claimPath, 'aborted', candidateId, claimAttemptAt)
              }
              else {
                const postPromoteEpochs = await listEpochLocks(epochDir)
                const postPromoteSafe = await arePredecessorsSafe(epochDir, priorStales, staleAfterMs)
                const nowMs = Date.now()
                if (
                  postPromoteSafe
                  && !postPromoteEpochs.some(item => item.epoch > nextEpoch)
                  && nowMs - claimAttemptAt < maxClaimWindowMs
                  && (attempt === 0 || nowMs < deadline)
                ) {
                  myEpoch = nextEpoch
                  lockId = candidateId
                  startedAt = claimAttemptAt
                  break
                }
                await writeEpochState(claimPath, 'aborted', candidateId, claimAttemptAt)
              }
            }
          }
        }
      }
    }

    attempt += 1
    const remainingMs = deadline - Date.now()
    if (remainingMs <= 0)
      throw new Error(`Timed out waiting for local Studio control lock: ${epochDir}`)

    await sleep(Math.min(retryDelayMs, remainingMs))
  }

  let released = false
  let heartbeatFenced = false
  let hbSeq = 0
  let heartbeatInFlight: Promise<void> | undefined
  const heartbeatIntervalMs = options.heartbeatIntervalMs
    ?? Math.max(10, Math.min(1000, Math.floor(staleAfterMs / 3)))

  const heartbeatTimer = heartbeatIntervalMs > 0
    ? setInterval(() => {
        if (released || heartbeatFenced || heartbeatInFlight)
          return
        const hbTickStartedAt = Date.now()
        const seq = hbSeq + 1
        const hbPath = join(epochDir, `hb-${lockId}-${seq}.json`)
        heartbeatInFlight = (async () => {
          try {
            const hbHandle = await open(hbPath, 'wx')
            hbSeq = seq
            try {
              if (Date.now() - hbTickStartedAt < maxHbWriteWindowMs) {
                await hbHandle.writeFile(JSON.stringify({ heartbeatAt: hbTickStartedAt, lockId, seq }))
              }
              else {
                heartbeatFenced = true
                await hbHandle.writeFile(JSON.stringify({ fenced: true, lockId, seq }))
              }
            }
            finally {
              await hbHandle.close().catch(() => {})
            }
          }
          catch (error) {
            if ((error as NodeJS.ErrnoException).code === 'EEXIST')
              heartbeatFenced = true
          }
          finally {
            heartbeatInFlight = undefined
          }
        })()
      }, heartbeatIntervalMs)
    : undefined
  heartbeatTimer?.unref?.()

  try {
    return await task()
  }
  finally {
    released = true
    if (heartbeatTimer)
      clearInterval(heartbeatTimer)
    await heartbeatInFlight?.catch(() => {})

    const releaseTmpPath = join(epochDir, `epoch-${myEpoch}.release.tmp`)
    const ownEpochPath = join(epochDir, `epoch-${myEpoch}.lock`)
    try {
      await writeFile(releaseTmpPath, JSON.stringify({
        heartbeatAt: Date.now(),
        lockId,
        startedAt,
        state: 'released',
      }), 'utf8')
      await options.onBeforeReleaseCommit?.()
      await rename(releaseTmpPath, ownEpochPath)
    }
    catch {
      await rm(releaseTmpPath, { force: true }).catch(() => {})
    }

    try {
      const entries = await readdir(epochDir)
      const hbPrefix = `hb-${lockId}-`
      for (const name of entries) {
        if (name.startsWith(hbPrefix))
          await rm(join(epochDir, name), { force: true }).catch(() => {})
      }
    }
    catch {}
  }
}
