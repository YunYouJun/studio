import type { ReleasePlan, ReleasePolicy } from '../../../shared/drive-releases'
import type { Drive, DriveItem } from './drive'
import type { Candidate, LocalFile, Version } from './source'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { folderMime } from './drive'
import { check, digest, label, order, ReleaseError, validatePack } from './source'

interface RemoteFile {
  name: string
  sha256: string
  driveFileId: string
  remoteName: string
}
interface Snapshot extends Version {
  files: RemoteFile[]
  fingerprint: string
}
export interface State extends ReleasePolicy {
  folderId?: string
  manifest?: RemoteFile
  versions: Snapshot[]
  cleanup: RemoteFile[]
  lastError?: string
  lastSyncedAt?: string
  // Persist verified Drive IDs between operations so a failed upload can be resumed.
  pending?: {
    fingerprint: string
    candidate: string
    copies: RemoteFile[]
    uploaded: RemoteFile[]
    manifestHash?: string
  }
}
type Save = (state: State) => Promise<void>
const indexName = 'MANIFEST.json'

async function folder(drive: Drive, rootId: string, projectId: string, create: boolean) {
  let parent = rootId
  for (const name of [projectId, '04-renders']) {
    const matches = (await drive.list(parent)).filter(row => row.name === name)
    if (!matches.length) {
      if (!create)
        return undefined
      parent = await drive.mkdir(parent, name)
    }
    else {
      check(matches.length === 1 && matches[0]?.mimeType === folderMime, 'Drive 同名目录不唯一或类型不符')
      parent = matches[0].id
    }
  }
  return parent
}

function named(rows: DriveItem[], name: string) {
  const matches = rows.filter(i => i.name === name)
  check(matches.length <= 1 && matches[0]?.mimeType !== folderMime, `Drive 同名冲突 · ${name}`)
  return matches[0]?.id
}

function current(state: State, name: string) {
  return state.versions.flatMap(v => v.files).find(f => f.remoteName === name)
}

async function inspect(drive: Drive, state: State, files: LocalFile[]) {
  const rootId = await drive.root()
  const folderId = await folder(drive, rootId, state.projectId, false)
  check(!state.folderId || folderId === state.folderId, 'Drive 项目目录已更换，已停止同步')
  const rows = folderId ? await drive.list(folderId) : []
  const manifestId = named(rows, indexName)
  const manifestHash = manifestId ? await drive.hash(manifestId) : undefined
  const resuming = manifestHash && manifestHash === state.pending?.manifestHash
  check((state.manifest?.driveFileId === manifestId && state.manifest?.sha256 === manifestHash)
    || (resuming && (!state.manifest || state.manifest.driveFileId === manifestId)), 'Drive 清单与本机记录不一致，拒绝接管或覆盖')
  for (const f of files) {
    const managed = state.pending?.uploaded.find(m => m.name === f.name) ?? current(state, f.name)
    check(named(rows, f.name) === managed?.driveFileId, `文件不属于当前项目或已移动 · ${f.name}`)
  }
  for (const f of state.versions.flatMap(v => v.files))
    check(named(rows, f.remoteName) === f.driveFileId, `已归档文件缺失或被移动 · ${f.remoteName}`)
  for (const f of state.pending?.copies ?? [])
    check(named(rows, f.remoteName) === f.driveFileId, '同步中断后的历史副本已移动')
  return { rootId, folderId, manifestHash, manifestId }
}

// Verify the previous snapshots before replacing anything. A resumed in-place
// update may already have switched to the new bytes while the journal is behind.
async function verifySnapshots(state: State, drive: Drive, files: LocalFile[]) {
  const seen = new Set<string>()
  for (const f of state.versions.flatMap(v => v.files)) {
    if (seen.has(f.driveFileId))
      continue
    seen.add(f.driveFileId)
    const backup = state.pending?.copies.find(c => c.name === f.remoteName)
    const replacement = backup && files.find(file => file.name === f.remoteName)
    const actual = await drive.hash(f.driveFileId)
    check(actual === f.sha256 || actual === replacement?.sha256, `Drive 文件校验失败 · ${f.remoteName}`)
    if (backup)
      await verify(drive, backup)
  }
}

function header(item: Candidate): Version {
  const { version, campaignId, createdAt, sourceRevision } = item
  return { version, campaignId, createdAt, sourceRevision }
}

async function planSync(item: Candidate, policy: ReleasePolicy, state: State, drive: Drive, stage?: string) {
  check(item.projectId === state.projectId && state.projectId === policy.projectId, '项目不匹配')
  const files = await validatePack(item, stage)
  const fingerprint = digest(JSON.stringify([header(item), files.map(f => [f.name, f.sha256])]))
  const head = state.versions[0]
  const same = head?.fingerprint === fingerprint
  check(!head || same || order(item, head) < 0, '不能回退定稿或覆盖同一版号，请使用更高的版本号')
  check(!state.pending || state.pending.fingerprint === fingerprint, '前一次同步未完成，请先恢复原定稿包并重试')
  const versions = same ? state.versions : [item, ...state.versions]
  const plan: ReleasePlan = {
    ...policy,
    candidate: label(item),
    files: files.map(({ name, sha256, bytes }) => {
      const prior = current(state, name)
      return { name, bytes, action: prior ? prior.sha256 === sha256 ? 'skip' : 'update' : 'upload' }
    }),
    expired: versions.slice(policy.keep).map(label),
    retained: versions.slice(0, policy.keep).map(label),
    cleanupPending: state.cleanup.length,
  }
  try {
    const remote = await inspect(drive, state, files)
    await verifySnapshots(state, drive, files)
    plan.planId = digest(JSON.stringify([plan, fingerprint, state.versions, state.cleanup, state.pending, state.keep, state.automatic, remote]))
    return { files, plan, remote, fingerprint, same }
  }
  catch (error) {
    if (stage || !(error instanceof ReleaseError))
      throw error
    plan.blocked = error.message
    return { files, plan, fingerprint, same }
  }
}

export async function preview(item: Candidate, policy: ReleasePolicy, state: State, drive: Drive) {
  return (await planSync(item, policy, state, drive)).plan
}

async function verify(drive: Drive, f: RemoteFile) {
  check(await drive.hash(f.driveFileId) === f.sha256, `Drive 文件校验失败 · ${f.remoteName}`)
}

async function stageFiles(state: State, folderId: string, files: LocalFile[], drive: Drive, dir: string, save: Save) {
  const pending = state.pending!
  for (const f of files) {
    const prior = current(state, f.name)
    const done = pending.uploaded.find(row => row.name === f.name)
    if (done || prior?.sha256 === f.sha256) {
      if (done)
        await verify(drive, done)
      continue
    }
    let id: string
    if (prior) {
      id = prior.driveFileId
      const backup = pending.copies.find(row => row.name === f.name)
      if (!backup) {
        const source = state.versions.find(v => v.files.includes(prior))!
        const remoteName = `${source.campaignId}--${source.version}--${f.name}`
        check(!named(await drive.list(folderId), remoteName), '历史文件重名，已停止更新')
        const copy = { ...prior, remoteName, driveFileId: await drive.copy(id, folderId, remoteName) }
        await verify(drive, copy)
        pending.copies.push(copy)
        await save(state)
      }
      const before = await drive.hash(id)
      check(before === prior.sha256 || before === f.sha256, '同步中发现远端文件已修改')
      if (before !== f.sha256)
        await drive.update(id, join(dir, f.name))
    }
    else {
      check(!named(await drive.list(folderId), f.name), '出现同名文件，已停止上传')
      id = await drive.upload(folderId, join(dir, f.name))
    }
    const uploaded = { name: f.name, remoteName: f.name, driveFileId: id, sha256: f.sha256 }
    pending.uploaded.push(uploaded)
    await save(state)
    await verify(drive, uploaded)
  }
}

async function cleanup(state: State, drive: Drive, save: Save) {
  const active = new Set(state.versions.flatMap(v => v.files.map(f => f.driveFileId)))
  while (state.cleanup.length) {
    const f = state.cleanup[0]!
    check(!active.has(f.driveFileId) && state.manifest && f.driveFileId !== state.manifest.driveFileId, '待清理文件仍被使用')
    const rows = await drive.list(state.folderId!)
    check(named(rows, indexName) === state.manifest.driveFileId, '清理前云端清单已更换')
    await verify(drive, state.manifest)
    if (rows.some(row => row.id === f.driveFileId)) {
      check(named(rows, f.remoteName) === f.driveFileId, '清理前文件已改名')
      await verify(drive, f)
      await drive.trash(f.driveFileId)
    }
    state.cleanup.shift()
    await save(state)
  }
}

export async function apply(item: Candidate, policy: ReleasePolicy, state: State, drive: Drive, save: Save, planId: string) {
  const dir = await mkdtemp(join(tmpdir(), 'studio-drive-release-'))
  try {
    const { files, plan, fingerprint, remote, same } = await planSync(item, policy, state, drive, dir)
    check(remote && plan.planId === planId, '同步预演已过期，请重新预演')
    const folderId = remote.folderId ?? await folder(drive, remote.rootId, state.projectId, true)
    check(folderId, '无法建立项目目录')
    state.folderId = folderId
    const pending: NonNullable<State['pending']> = state.pending ?? { fingerprint, candidate: label(item), copies: [], uploaded: [] }
    state.pending = pending
    await save(state)
    await stageFiles(state, folderId, files, drive, dir, save)
    const previous = state.versions.map(v => ({
      ...v,
      files: v.files.map(f => pending.copies.find(c => c.name === f.remoteName) ?? f),
    }))
    const latest: Snapshot = {
      ...header(item),
      fingerprint,
      files: files.map(f => pending.uploaded.find(m => m.name === f.name) ?? current(state, f.name)!),
    }
    const versions = (same ? previous : [latest, ...previous]).slice(0, policy.keep)
    const live = new Set(versions.flatMap(v => v.files.map(f => f.driveFileId)))
    const unused = [...state.cleanup, ...previous.flatMap(v => v.files)].filter(f => !live.has(f.driveFileId))
    const manifest = JSON.stringify({ schema: 1, projectId: policy.projectId, versions }, null, 2)
    const sha256 = digest(manifest)
    const before = await inspect(drive, state, files)
    check(before.folderId === folderId && before.manifestHash === remote.manifestHash, '同步期间远端清单变更')
    let id = before.manifestId
    pending.manifestHash = sha256
    await save(state)
    if (before.manifestHash !== sha256) {
      const path = join(dir, indexName)
      await writeFile(path, manifest)
      if (id)
        await drive.update(id, path)
      else id = await drive.upload(folderId, path)
    }
    check(id, '缺少 Drive 清单')
    const index = { name: indexName, remoteName: indexName, driveFileId: id, sha256 }
    await verify(drive, index)
    state.versions = versions
    state.manifest = index
    state.cleanup = [...new Map(unused.map(f => [f.driveFileId, f])).values()]
    state.keep = policy.keep
    state.automatic = policy.automatic
    state.lastSyncedAt = new Date().toISOString()
    delete state.lastError
    delete state.pending
    await save(state)
    try {
      await cleanup(state, drive, save)
    }
    catch (error) {
      throw new ReleaseError(`新版已同步，过期文件清理未完成，请重新预演。${error instanceof ReleaseError ? error.message : ''}`)
    }
    return { ...plan, completed: true, cleanupPending: 0, planId: undefined }
  }
  finally {
    await rm(dir, { recursive: true, force: true })
  }
}
