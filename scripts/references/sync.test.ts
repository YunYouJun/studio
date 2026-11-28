import { Buffer } from 'node:buffer'
import { createHash } from 'node:crypto'
import { access, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'
import { afterEach, describe, expect, it } from 'vitest'
import { FOLDER_MIME_TYPE, MANIFEST_FILENAME } from './constants.mjs'
import {
  createGdriveRunner,
  getReferencesStatus,
  initReferences,
  isDriveRateLimitError,
  normalizeRelativePath,
  pullReferences,
  pushReferences,
  scanLocalReferences,
} from './sync.mjs'

function sha256(content) {
  return createHash('sha256').update(content).digest('hex')
}

function createMockDrive(initialState = {}) {
  let seq = 1
  const items = new Map()
  const contents = new Map()
  const calls = []

  const videosId = initialState.videosId ?? 'drive-videos-root'
  items.set(videosId, {
    id: videosId,
    name: initialState.videosFolderName ?? 'YunYouJun-Videos',
    mimeType: FOLDER_MIME_TYPE,
    parents: ['root'],
  })

  async function runner(args) {
    calls.push(args)
    const [ns, cmd, ...rest] = args

    if (ns === 'readonly' && cmd === 'search') {
      const exactIdx = rest.indexOf('--name-exact')
      const exactName = exactIdx >= 0 ? rest[exactIdx + 1] : undefined
      const matches = [...items.values()].filter(item => !exactName || item.name === exactName)
      return JSON.stringify(matches)
    }

    if (ns === 'readonly' && cmd === 'ls') {
      const folderId = rest[0]
      const children = [...items.values()].filter(item => item.parents.includes(folderId))
      return JSON.stringify(children)
    }

    if (ns === 'readonly' && cmd === 'download') {
      const fileId = rest[0]
      const outIdx = rest.indexOf('--out')
      const outPath = rest[outIdx + 1]
      const payload = contents.get(fileId)
      if (!payload)
        throw new Error(`Mock file ${fileId} not found`)
      await writeFile(outPath, payload)
      return ''
    }

    if (ns === 'mutate' && cmd === 'mkdir') {
      const name = rest[0]
      const parentIdx = rest.indexOf('--parent')
      const parentId = rest[parentIdx + 1]
      const id = `folder-${seq++}`
      items.set(id, { id, name, mimeType: FOLDER_MIME_TYPE, parents: [parentId] })
      return JSON.stringify({ id, name, mimeType: FOLDER_MIME_TYPE })
    }

    if (ns === 'mutate' && cmd === 'upload') {
      const filePath = rest[0]
      const parentIdx = rest.indexOf('--parent')
      const parentId = rest[parentIdx + 1]
      const id = `file-${seq++}`
      const name = filePath.split('/').pop()
      const data = await readFile(filePath)
      items.set(id, { id, name, mimeType: 'application/octet-stream', parents: [parentId] })
      contents.set(id, data)
      return JSON.stringify({ id, name })
    }

    if (ns === 'mutate' && cmd === 'update') {
      const fileId = rest[0]
      const filePath = rest[1]
      const existing = items.get(fileId)
      if (!existing)
        throw new Error(`Mock file ${fileId} not found for update`)
      const data = await readFile(filePath)
      contents.set(fileId, data)
      return JSON.stringify({ id: fileId, name: existing.name })
    }

    if (ns === 'mutate' && cmd === 'trash') {
      const fileId = rest[0]
      items.delete(fileId)
      contents.delete(fileId)
      return JSON.stringify({ id: fileId, trashed: true })
    }

    throw new Error(`Unexpected mock gdrive command: ${args.join(' ')}`)
  }

  return { runner, items, contents, calls, videosId }
}

const tempRoots = []

async function makeTempDir(prefix = 'studio-ref-test-') {
  const dir = await mkdtemp(join(tmpdir(), prefix))
  tempRoots.push(dir)
  return dir
}

afterEach(async () => {
  await Promise.all(tempRoots.splice(0).map(dir => rm(dir, { recursive: true, force: true })))
})

describe('scripts/references/sync', () => {
  it('validates relative paths and ignores dotfiles, node_modules, and rejects escaping symlinks', async () => {
    expect(() => normalizeRelativePath('../secret.txt')).toThrow()
    expect(() => normalizeRelativePath('/etc/passwd')).toThrow()
    expect(() => normalizeRelativePath('motion\\clip.mp4')).toThrow()
    expect(() => normalizeRelativePath('.DS_Store')).toThrow()
    expect(() => normalizeRelativePath(MANIFEST_FILENAME)).toThrow()
    expect(normalizeRelativePath('motion/2026/sample.mp4')).toBe('motion/2026/sample.mp4')

    const root = await makeTempDir()
    const outside = await makeTempDir('studio-ref-outside-')
    await writeFile(join(outside, 'secret.txt'), 'nope')
    await mkdir(join(root, 'motion'), { recursive: true })
    await mkdir(join(root, 'node_modules/pkg'), { recursive: true })
    await writeFile(join(root, '.DS_Store'), 'junk')
    await writeFile(join(root, '.env.local'), 'SECRET=1')
    await writeFile(join(root, 'node_modules/pkg/index.js'), 'ignore')
    await writeFile(join(root, MANIFEST_FILENAME), '{}')
    await writeFile(join(root, 'motion/clip.mp4'), 'video-bytes')

    const scanned = await scanLocalReferences(root)
    expect(scanned.map(item => item.path)).toEqual(['motion/clip.mp4'])

    await symlink(join(root, '.env.local'), join(root, 'motion/internal-ignored-link.txt'))
    await expect(scanLocalReferences(root)).rejects.toThrow(/Symlinks are not supported/u)
    await rm(join(root, 'motion/internal-ignored-link.txt'))

    await symlink(join(outside, 'secret.txt'), join(root, 'motion/escape.txt'))
    await expect(scanLocalReferences(root)).rejects.toThrow(/escapes reference root/u)
  })

  it('initializes local and Google Drive folders idempotently (including plain-text gdrive output)', async () => {
    const dir = join(await makeTempDir(), 'references')
    const drive = createMockDrive()
    const plainTextRunner = async (args) => {
      const result = await drive.runner(args)
      if (args[0] === 'mutate' && args[1] === 'mkdir') {
        const parsed = JSON.parse(result)
        return `Created folder: ${parsed.name} (ID: ${parsed.id})\n`
      }
      if (args[0] === 'mutate' && args[1] === 'upload') {
        const parsed = JSON.parse(result)
        return `Uploaded file: ${parsed.name} (ID: ${parsed.id})\n`
      }
      return result
    }

    const first = await initReferences({ dir }, plainTextRunner)
    expect(first.manifestState).toBe('created_and_uploaded')
    expect(first.createdFolders).toEqual([
      'YunYouJun-Videos/_shared',
      'YunYouJun-Videos/_shared/references',
      'YunYouJun-Videos/_shared/references/motion',
      'YunYouJun-Videos/_shared/references/composition',
      'YunYouJun-Videos/_shared/references/audio',
    ])

    const callsBeforeSecond = drive.calls.length
    const second = await initReferences({ dir }, plainTextRunner)
    expect(second.createdFolders).toEqual([])
    expect(second.manifestState).toBe('existing')

    const secondCalls = drive.calls.slice(callsBeforeSecond)
    expect(secondCalls.some(args => args[0] === 'mutate')).toBe(false)
  })

  it('reports offline status and runs dry-run + incremental push while preserving metadata', async () => {
    const dir = join(await makeTempDir(), 'references')
    const drive = createMockDrive()
    await initReferences({ dir }, drive.runner)

    await mkdir(join(dir, 'motion/camera'), { recursive: true })
    await writeFile(join(dir, 'motion/camera/pan.mp4'), 'v1-pan-bytes')
    await writeFile(join(dir, 'composition/card.png'), 'card-bytes')

    const offlineStatus = await getReferencesStatus({ dir })
    expect(offlineStatus.newLocal).toEqual(['composition/card.png', 'motion/camera/pan.mp4'])

    const callsBeforeDryRun = drive.calls.length
    const dryPush = await pushReferences({ dir, dryRun: true }, drive.runner)
    expect(dryPush.uploaded).toEqual(['composition/card.png', 'motion/camera/pan.mp4'])
    expect(drive.calls.slice(callsBeforeDryRun).some(args => args[0] === 'mutate')).toBe(false)

    const firstPush = await pushReferences({ dir }, drive.runner)
    expect(firstPush.uploaded).toEqual(['composition/card.png', 'motion/camera/pan.mp4'])
    expect(firstPush.manifestUpdated).toBe(true)

    // Attach optional metadata manually to manifest and modify one file
    const manifestPath = join(dir, MANIFEST_FILENAME)
    const manifest = JSON.parse(await readFile(manifestPath, 'utf8'))
    const panEntry = manifest.entries.find(e => e.path === 'motion/camera/pan.mp4')
    const originalFileId = panEntry.driveFileId
    panEntry.usage = 'Camera push reference'
    panEntry.sourceUrl = 'https://example.com/ref'
    panEntry.timeRange = '00:04-00:09'
    await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`)

    await writeFile(join(dir, 'motion/camera/pan.mp4'), 'v2-pan-bytes')
    const midStatus = await getReferencesStatus({ dir })
    expect(midStatus.unchanged).toEqual(['composition/card.png'])
    expect(midStatus.modifiedLocal).toEqual(['motion/camera/pan.mp4'])

    const secondPush = await pushReferences({ dir }, drive.runner)
    expect(secondPush.updated).toEqual(['motion/camera/pan.mp4'])
    expect(secondPush.skipped).toEqual(['composition/card.png'])

    const updatedManifest = JSON.parse(await readFile(manifestPath, 'utf8'))
    const updatedPan = updatedManifest.entries.find(e => e.path === 'motion/camera/pan.mp4')
    expect(updatedPan.driveFileId).not.toBe(originalFileId)
    expect(drive.items.has(originalFileId)).toBe(false)
    expect(updatedPan.sha256).toBe(sha256('v2-pan-bytes'))
    expect(updatedPan.usage).toBe('Camera push reference')
    expect(updatedPan.sourceUrl).toBe('https://example.com/ref')
    expect(updatedPan.timeRange).toBe('00:04-00:09')
  })

  it('pulls files cleanly when local matches baseline, preserves conflicts, and avoids mkdir on dry-run', async () => {
    const sourceDir = join(await makeTempDir(), 'src-refs')
    const dryDir = join(await makeTempDir(), 'dry-only-refs')
    const targetDir = join(await makeTempDir(), 'dst-refs')
    const drive = createMockDrive()

    const initResult = await initReferences({ dir: sourceDir }, drive.runner)
    await writeFile(join(sourceDir, 'audio/ding.wav'), 'remote-audio-v1')
    await pushReferences({ dir: sourceDir }, drive.runner)

    // pull --dry-run must NOT create a missing destination directory.
    const dryPull = await pullReferences({ dir: dryDir, driveRootId: initResult.driveRootId, dryRun: true }, drive.runner)
    expect(dryPull.downloaded).toEqual(['audio/ding.wav'])
    await expect(access(dryDir)).rejects.toMatchObject({ code: 'ENOENT' })

    // Pull into clean target directory
    const cleanPull = await pullReferences({ dir: targetDir, driveRootId: initResult.driveRootId }, drive.runner)
    expect(cleanPull.downloaded).toEqual(['audio/ding.wav'])
    expect(cleanPull.hasConflicts).toBe(false)
    expect(await readFile(join(targetDir, 'audio/ding.wav'), 'utf8')).toBe('remote-audio-v1')

    // When target local matches its last synced manifest baseline, remote v2 update applies without --force!
    await writeFile(join(sourceDir, 'audio/ding.wav'), 'remote-audio-v2')
    await pushReferences({ dir: sourceDir }, drive.runner)
    const autoUpdatePull = await pullReferences({ dir: targetDir }, drive.runner)
    expect(autoUpdatePull.hasConflicts).toBe(false)
    expect(autoUpdatePull.overwritten).toEqual(['audio/ding.wav'])
    expect(await readFile(join(targetDir, 'audio/ding.wav'), 'utf8')).toBe('remote-audio-v2')

    // Local conflict without --force must preserve local edits and leave local manifest untouched
    await writeFile(join(sourceDir, 'audio/ding.wav'), 'remote-audio-v3')
    await pushReferences({ dir: sourceDir }, drive.runner)
    await writeFile(join(targetDir, 'audio/ding.wav'), 'local-unsaved-edit')

    const conflictPull = await pullReferences({ dir: targetDir }, drive.runner)
    expect(conflictPull.hasConflicts).toBe(true)
    expect(conflictPull.conflicts[0].path).toBe('audio/ding.wav')
    expect(await readFile(join(targetDir, 'audio/ding.wav'), 'utf8')).toBe('local-unsaved-edit')

    // Overwrite with --force
    const forcedPull = await pullReferences({ dir: targetDir, force: true }, drive.runner)
    expect(forcedPull.hasConflicts).toBe(false)
    expect(forcedPull.overwritten).toEqual(['audio/ding.wav'])
    expect(await readFile(join(targetDir, 'audio/ding.wav'), 'utf8')).toBe('remote-audio-v3')

    // Corrupt remote download must fail SHA-256 verification and keep destination intact
    const targetManifest = JSON.parse(await readFile(join(targetDir, MANIFEST_FILENAME), 'utf8'))
    const fileId = targetManifest.entries[0].driveFileId
    drive.contents.set(fileId, Buffer.from('corrupted-bytes'))
    await rm(join(targetDir, 'audio/ding.wav'))
    await expect(pullReferences({ dir: targetDir }, drive.runner)).rejects.toThrow(/SHA-256 mismatch/u)
  })

  it('aborts push on concurrent remote manifest mutation without mutating old Drive file, retries failed publish, and rejects symlinked manifest', async () => {
    const deviceA = join(await makeTempDir(), 'dev-a')
    const deviceB = join(await makeTempDir(), 'dev-b')
    const drive = createMockDrive()
    let failManifestUpdateOnce = false
    let simulateConcurrentUpload = false
    const flakyRunner = async (args) => {
      if (failManifestUpdateOnce && args[0] === 'mutate' && args[1] === 'upload' && args[2].endsWith(MANIFEST_FILENAME)) {
        failManifestUpdateOnce = false
        throw new Error('Transient Drive update error')
      }
      const res = await drive.runner(args)
      // Right when device A uploads its file payload, simulate device B concurrently updating remote MANIFEST.json.
      if (simulateConcurrentUpload && args[0] === 'mutate' && args[1] === 'upload' && !args[2].endsWith(MANIFEST_FILENAME)) {
        simulateConcurrentUpload = false
        const manifestItem = [...drive.items.values()].find(item => item.name === MANIFEST_FILENAME)
        const remote = JSON.parse(drive.contents.get(manifestItem.id).toString('utf8'))
        remote.updatedAt = '2099-01-01T00:00:00.000Z'
        drive.contents.set(manifestItem.id, Buffer.from(JSON.stringify(remote)))
      }
      return res
    }

    const initA = await initReferences({ dir: deviceA }, flakyRunner)
    await initReferences({ dir: deviceB, driveRootId: initA.driveRootId }, flakyRunner)

    // Device A uploads file A
    await writeFile(join(deviceA, 'motion/a.mp4'), 'a-bytes')
    await pushReferences({ dir: deviceA }, flakyRunner)

    // Device B (still stale) tries to push file B -> must abort instead of erasing A
    await writeFile(join(deviceB, 'composition/b.png'), 'b-bytes')
    await expect(pushReferences({ dir: deviceB }, flakyRunner)).rejects.toThrow(/ahead of local MANIFEST\.json/u)

    // Concurrent remote manifest change mid-push aborts and cleans up staged upload while keeping v1 intact.
    const aManifest = JSON.parse(await readFile(join(deviceA, MANIFEST_FILENAME), 'utf8'))
    const aFileId = aManifest.entries[0].driveFileId
    await writeFile(join(deviceA, 'motion/a.mp4'), 'a-bytes-v2-raced')
    simulateConcurrentUpload = true
    await expect(pushReferences({ dir: deviceA }, flakyRunner)).rejects.toThrow(/changed concurrently during push/u)
    expect(drive.contents.get(aFileId).toString('utf8')).toBe('a-bytes')

    // Device A uploads a second file where uploading remote MANIFEST.json fails once, then retries cleanly
    await pullReferences({ dir: deviceA, force: true }, flakyRunner)
    await writeFile(join(deviceA, 'motion/c.mp4'), 'c-bytes')
    failManifestUpdateOnce = true
    await expect(pushReferences({ dir: deviceA }, flakyRunner)).rejects.toThrow(/Transient Drive update error/u)
    expect(JSON.parse(await readFile(join(deviceA, MANIFEST_FILENAME), 'utf8')).entries.some(e => e.path === 'motion/c.mp4')).toBe(false)
    const retryPush = await pushReferences({ dir: deviceA }, flakyRunner)
    expect(retryPush.uploaded).toEqual(['motion/c.mp4'])
    expect(retryPush.manifestUpdated).toBe(true)

    // Post-commit local manifest write failure must NOT trash newly committed Drive files referenced remotely.
    await writeFile(join(deviceA, 'motion/committed.mp4'), 'committed-bytes')
    await expect(pushReferences({
      dir: deviceA,
      writeManifest: async () => {
        throw new Error('Injected local manifest write failure')
      },
    }, flakyRunner)).rejects.toThrow(/Injected local manifest write failure/u)
    const remoteManifestAfterLocalError = [...drive.items.values()].filter(item => item.name === MANIFEST_FILENAME)
    expect(remoteManifestAfterLocalError).toHaveLength(1)
    const remoteParsed = JSON.parse(drive.contents.get(remoteManifestAfterLocalError[0].id).toString('utf8'))
    const committedEntry = remoteParsed.entries.find(e => e.path === 'motion/committed.mp4')
    expect(committedEntry).toBeDefined()
    expect(drive.contents.get(committedEntry.driveFileId)?.toString('utf8')).toBe('committed-bytes')

    // Symlinked MANIFEST.json must be rejected
    const outsideTarget = join(await makeTempDir(), 'outside.json')
    await writeFile(outsideTarget, '{}')
    await rm(join(deviceA, MANIFEST_FILENAME))
    await symlink(outsideTarget, join(deviceA, MANIFEST_FILENAME))
    await writeFile(join(deviceA, 'motion/d.mp4'), 'd-bytes')
    await expect(pushReferences({ dir: deviceA }, flakyRunner)).rejects.toThrow(/symlinked MANIFEST\.json/u)
  })

  it('rejects overlapping concurrent manifest publishes without leaving duplicate manifests or losing prior files', async () => {
    const deviceA = join(await makeTempDir(), 'concurrent-a')
    const deviceB = join(await makeTempDir(), 'concurrent-b')
    const drive = createMockDrive()
    const initA = await initReferences({ dir: deviceA }, drive.runner)
    await initReferences({ dir: deviceB, driveRootId: initA.driveRootId }, drive.runner)

    await writeFile(join(deviceA, 'motion/overlap-a.mp4'), 'overlap-a')
    await writeFile(join(deviceB, 'composition/overlap-b.png'), 'overlap-b')

    let releaseBarrier
    const bothUploadedCandidateManifest = new Promise((resolve) => {
      releaseBarrier = resolve
    })
    let uploadedManifestCount = 0

    const overlappingRunner = async (args) => {
      const result = await drive.runner(args)
      if (args[0] === 'mutate' && args[1] === 'upload' && args[2].endsWith(MANIFEST_FILENAME)) {
        uploadedManifestCount += 1
        if (uploadedManifestCount === 2)
          releaseBarrier()
        await bothUploadedCandidateManifest
      }
      return result
    }

    const [resA, resB] = await Promise.allSettled([
      pushReferences({ dir: deviceA }, overlappingRunner),
      pushReferences({ dir: deviceB }, overlappingRunner),
    ])
    expect(resA.status).toBe('rejected')
    expect(resB.status).toBe('rejected')
    expect(resA.reason.message).toMatch(/changed concurrently during push/u)
    expect(resB.reason.message).toMatch(/changed concurrently during push/u)

    const remainingManifests = [...drive.items.values()].filter(item => item.name === MANIFEST_FILENAME)
    expect(remainingManifests).toHaveLength(1)
    expect(JSON.parse(drive.contents.get(remainingManifests[0].id).toString('utf8')).entries).toEqual([])
  })

  it('resolves ambiguous old-manifest trash responses without deleting committed manifests or staged media', async () => {
    const dir = join(await makeTempDir(), 'ambiguous-trash')
    const drive = createMockDrive()
    await initReferences({ dir }, drive.runner)

    // Case 1: trashing old manifest actually succeeded on Drive before erroring -> re-list confirms commit and keeps media.
    await writeFile(join(dir, 'motion/ambig-ok.mp4'), 'ok-bytes')
    let trashOldAndThrowOnce = true
    const okAfterTrashRunner = async (args) => {
      const res = await drive.runner(args)
      if (trashOldAndThrowOnce && args[0] === 'mutate' && args[1] === 'trash') {
        trashOldAndThrowOnce = false
        throw new Error('Lost response after trashing old manifest')
      }
      return res
    }
    const pushOk = await pushReferences({ dir }, okAfterTrashRunner)
    expect(pushOk.uploaded).toEqual(['motion/ambig-ok.mp4'])
    const manifestsAfterOk = [...drive.items.values()].filter(item => item.name === MANIFEST_FILENAME)
    expect(manifestsAfterOk).toHaveLength(1)
    const okParsed = JSON.parse(drive.contents.get(manifestsAfterOk[0].id).toString('utf8'))
    expect(drive.contents.get(okParsed.entries[0].driveFileId)?.toString('utf8')).toBe('ok-bytes')

    // Case 2: trashing old manifest throws AND re-list fails -> ambiguous error must not delete candidate manifest or staged media.
    await writeFile(join(dir, 'motion/ambig-fail.mp4'), 'keep-staged-bytes')
    let failTrashWithoutDeleting = true
    let failNextList = false
    const uncertainRunner = async (args) => {
      if (failTrashWithoutDeleting && args[0] === 'mutate' && args[1] === 'trash') {
        failTrashWithoutDeleting = false
        failNextList = true
        throw new Error('Drive timeout on trash')
      }
      if (failNextList && args[0] === 'readonly' && args[1] === 'ls') {
        failNextList = false
        throw new Error('Drive timeout on re-list')
      }
      return drive.runner(args)
    }
    await expect(pushReferences({ dir }, uncertainRunner)).rejects.toThrow(/Drive timeout on trash/u)
    const stagedUploadCalls = drive.calls.filter(args => args[0] === 'mutate' && args[1] === 'upload' && args[2].endsWith('ambig-fail.mp4'))
    expect(stagedUploadCalls).toHaveLength(1)
    const manifestsDuringAmbiguity = [...drive.items.values()].filter(item => item.name === MANIFEST_FILENAME)
    expect(manifestsDuringAmbiguity).toHaveLength(2)
    expect([...drive.contents.values()].some(buf => buf.toString('utf8') === 'keep-staged-bytes')).toBe(true)
  })

  it('rejects TOCTOU local edits during push upload and during pull download', async () => {
    const sourceDir = join(await makeTempDir(), 'toctou-src')
    const pullDir = join(await makeTempDir(), 'toctou-pull')
    const drive = createMockDrive()
    const initRes = await initReferences({ dir: sourceDir }, drive.runner)

    await writeFile(join(sourceDir, 'motion/race.mp4'), 'v1-initial')
    let mutateSourceDuringPush = true
    const pushToctouRunner = async (args) => {
      if (mutateSourceDuringPush && args[0] === 'readonly' && args[1] === 'ls') {
        mutateSourceDuringPush = false
        await writeFile(join(sourceDir, 'motion/race.mp4'), 'v1-edited-mid-push')
      }
      return drive.runner(args)
    }
    await expect(pushReferences({ dir: sourceDir }, pushToctouRunner)).rejects.toThrow(/Local file changed during push/u)

    // Reset clean push from sourceDir, then race a local edit during pull download without --force.
    await pushReferences({ dir: sourceDir }, drive.runner)
    await pullReferences({ dir: pullDir, driveRootId: initRes.driveRootId }, drive.runner)

    await writeFile(join(sourceDir, 'motion/race.mp4'), 'v2-remote')
    await pushReferences({ dir: sourceDir }, drive.runner)

    let downloadCount = 0
    const pullToctouRunner = async (args) => {
      const res = await drive.runner(args)
      if (args[0] === 'readonly' && args[1] === 'download') {
        downloadCount += 1
        // 1st download is remote MANIFEST.json; 2nd download is the media payload before rename().
        if (downloadCount === 2)
          await writeFile(join(pullDir, 'motion/race.mp4'), 'local-edit-during-download')
      }
      return res
    }
    await expect(pullReferences({ dir: pullDir }, pullToctouRunner)).rejects.toThrow(/Local file changed during pull/u)
    expect(await readFile(join(pullDir, 'motion/race.mp4'), 'utf8')).toBe('local-edit-during-download')
  })

  it('preserves staged media when candidate manifest upload or rollback outcome is ambiguous', async () => {
    const dir = join(await makeTempDir(), 'ambig-upload')
    const drive = createMockDrive()
    await initReferences({ dir }, drive.runner)

    // Case 1: Candidate manifest upload succeeds on Drive, then response parsing fails -> staged file must remain.
    await writeFile(join(dir, 'motion/lost-resp.mp4'), 'lost-resp-bytes')
    const lostResponseRunner = async (args) => {
      const res = await drive.runner(args)
      if (args[0] === 'mutate' && args[1] === 'upload' && args[2].endsWith(MANIFEST_FILENAME))
        return '<<<truncated response without id>>>'
      return res
    }
    await expect(pushReferences({ dir }, lostResponseRunner)).rejects.toThrow(/Missing Drive file id/u)
    expect([...drive.contents.values()].some(buf => buf.toString('utf8') === 'lost-resp-bytes')).toBe(true)

    // Case 2: Verification fails (concurrent manifest) AND trashing ONLY the candidate manifest fails -> staged media must never be trashed.
    const dir2 = join(await makeTempDir(), 'ambig-rollback')
    const drive2 = createMockDrive()
    await initReferences({ dir: dir2 }, drive2.runner)
    await writeFile(join(dir2, 'motion/verify-fail.mp4'), 'verify-fail-bytes')
    let injectConcurrent = true
    let stagedMediaId
    let candidateManifestId
    const verifyAndRollbackFailRunner = async (args) => {
      if (args[0] === 'mutate' && args[1] === 'trash' && args[2] === candidateManifestId)
        throw new Error('Trash rollback failed')
      const res = await drive2.runner(args)
      if (args[0] === 'mutate' && args[1] === 'upload' && !args[2].endsWith(MANIFEST_FILENAME))
        stagedMediaId = JSON.parse(res).id
      if (injectConcurrent && args[0] === 'mutate' && args[1] === 'upload' && args[2].endsWith(MANIFEST_FILENAME)) {
        injectConcurrent = false
        candidateManifestId = JSON.parse(res).id
        // Drop a second conflicting manifest so verification fails.
        drive2.items.set('extra-conflict-manifest', {
          id: 'extra-conflict-manifest',
          name: MANIFEST_FILENAME,
          mimeType: 'application/json',
          parents: [drive2.items.get(candidateManifestId).parents[0]],
        })
      }
      return res
    }
    await expect(pushReferences({ dir: dir2 }, verifyAndRollbackFailRunner)).rejects.toThrow(/changed concurrently during push/u)
    expect(drive2.calls.some(args => args[0] === 'mutate' && args[1] === 'trash' && args[2] === stagedMediaId)).toBe(false)
    expect([...drive2.contents.values()].some(buf => buf.toString('utf8') === 'verify-fail-bytes')).toBe(true)
  })

  it('uses atomic create-if-absent for new pull files and cleans up partial downloads on failure', async () => {
    const src = join(await makeTempDir(), 'atomic-src')
    const dst = join(await makeTempDir(), 'atomic-dst')
    const drive = createMockDrive()
    const init = await initReferences({ dir: src }, drive.runner)
    await writeFile(join(src, 'motion/brand-new.mp4'), 'remote-brand-new')
    await pushReferences({ dir: src }, drive.runner)

    // Case 1: New file appears locally during download of remote file -> no-force pull rejects and preserves it.
    let downloadIdx = 0
    const newFileRaceRunner = async (args) => {
      const res = await drive.runner(args)
      if (args[0] === 'readonly' && args[1] === 'download') {
        downloadIdx += 1
        if (downloadIdx === 2)
          await writeFile(join(dst, 'motion/brand-new.mp4'), 'created-during-download')
      }
      return res
    }
    await expect(pullReferences({ dir: dst, driveRootId: init.driveRootId }, newFileRaceRunner))
      .rejects
      .toThrow(/Local file changed during pull/u)
    expect(await readFile(join(dst, 'motion/brand-new.mp4'), 'utf8')).toBe('created-during-download')

    // Case 2: Failed download removes partial temp file from destination parent directory.
    const dstFail = join(await makeTempDir(), 'partial-dl')
    const { readdir } = await import('node:fs/promises')
    let partialFail = 0
    const partialDownloadRunner = async (args) => {
      if (args[0] === 'readonly' && args[1] === 'download') {
        partialFail += 1
        if (partialFail === 2) {
          const outPath = args[args.indexOf('--out') + 1]
          await writeFile(outPath, 'partial-corrupt-chunk')
          throw new Error('Network reset mid-download')
        }
      }
      return drive.runner(args)
    }
    await expect(pullReferences({ dir: dstFail, driveRootId: init.driveRootId }, partialDownloadRunner))
      .rejects
      .toThrow(/Network reset mid-download/u)
    const remainingEntries = await readdir(join(dstFail, 'motion'))
    expect(remainingEntries).toEqual([])
  })

  it('preserves staged media on invalid/malformed listFolder output, exercises exclusive install races, and preserves backup on EIO restore error', async () => {
    // Case 1: Empty OR malformed ([{}]) listFolder after ambiguous candidate upload preserves staged media and never trashes it.
    for (const invalidPayload of ['', '[{}]']) {
      const dir = join(await makeTempDir(), 'invalid-ls')
      const drive = createMockDrive()
      await initReferences({ dir }, drive.runner)
      await writeFile(join(dir, 'motion/clip-invalid-ls.mp4'), 'keep-on-invalid-ls')
      let returnBadLsAfterManifest = false
      let mediaId
      const invalidLsAfterLostUploadRunner = async (args) => {
        const res = await drive.runner(args)
        if (args[0] === 'mutate' && args[1] === 'upload' && !args[2].endsWith(MANIFEST_FILENAME))
          mediaId = JSON.parse(res).id
        if (args[0] === 'mutate' && args[1] === 'upload' && args[2].endsWith(MANIFEST_FILENAME)) {
          returnBadLsAfterManifest = true
          return '<<<no id>>>'
        }
        if (returnBadLsAfterManifest && args[0] === 'readonly' && args[1] === 'ls' && args[2] !== 'root')
          return invalidPayload
        return res
      }
      await expect(pushReferences({ dir }, invalidLsAfterLostUploadRunner)).rejects.toThrow()
      expect(drive.calls.some(args => args[0] === 'mutate' && args[1] === 'trash' && args[2] === mediaId)).toBe(false)
      expect([...drive.contents.values()].some(buf => buf.toString('utf8') === 'keep-on-invalid-ls')).toBe(true)
    }

    // Case 2: Non-array listFolder after verification failure + failed candidate rollback never trashes staged media.
    const dir2 = join(await makeTempDir(), 'invalid-ls-rollback')
    const drive2 = createMockDrive()
    await initReferences({ dir: dir2 }, drive2.runner)
    await writeFile(join(dir2, 'motion/clip-ls-rb.mp4'), 'keep-on-ls-rb')
    let returnNonArrayLs = false
    let stagedMediaId2
    let candidateManifestId2
    const invalidLsRollbackRunner = async (args) => {
      if (args[0] === 'mutate' && args[1] === 'trash' && args[2] === candidateManifestId2)
        throw new Error('Trash error')
      if (returnNonArrayLs && args[0] === 'readonly' && args[1] === 'ls')
        return '{"not":"an-array"}'
      const res = await drive2.runner(args)
      if (args[0] === 'mutate' && args[1] === 'upload' && !args[2].endsWith(MANIFEST_FILENAME))
        stagedMediaId2 = JSON.parse(res).id
      if (args[0] === 'mutate' && args[1] === 'upload' && args[2].endsWith(MANIFEST_FILENAME)) {
        returnNonArrayLs = true
        candidateManifestId2 = JSON.parse(res).id
        drive2.items.set('conflict-m', {
          id: 'conflict-m',
          name: MANIFEST_FILENAME,
          mimeType: 'application/json',
          parents: [drive2.items.get(candidateManifestId2).parents[0]],
        })
      }
      return res
    }
    await expect(pushReferences({ dir: dir2 }, invalidLsRollbackRunner)).rejects.toThrow()
    expect(drive2.calls.some(args => args[0] === 'mutate' && args[1] === 'trash' && args[2] === stagedMediaId2)).toBe(false)
    expect([...drive2.contents.values()].some(buf => buf.toString('utf8') === 'keep-on-ls-rb')).toBe(true)

    // Case 3: New-file race AFTER lstat absence check hits link() EEXIST and preserves file, plus COPYFILE_EXCL fallback.
    const src = join(await makeTempDir(), 'excl-src')
    const dst = join(await makeTempDir(), 'excl-dst')
    const drive3 = createMockDrive()
    const init3 = await initReferences({ dir: src }, drive3.runner)
    await writeFile(join(src, 'motion/excl.mp4'), 'v1-remote-excl')
    await pushReferences({ dir: src }, drive3.runner)

    await expect(pullReferences({
      dir: dst,
      driveRootId: init3.driveRootId,
      onBeforeInstall: async () => {
        await writeFile(join(dst, 'motion/excl.mp4'), 'created-after-lstat')
      },
    }, drive3.runner)).rejects.toThrow(/Local file changed during pull/u)
    expect(await readFile(join(dst, 'motion/excl.mp4'), 'utf8')).toBe('created-after-lstat')

    // Verify EXDEV/EPERM fallback uses COPYFILE_EXCL cleanly and also rejects EEXIST.
    const { copyFile, constants: fsConst } = await import('node:fs/promises')
    const dstCopyFallback = join(await makeTempDir(), 'copy-fallback')
    let copyFlagsSeen
    await pullReferences({
      dir: dstCopyFallback,
      driveRootId: init3.driveRootId,
      fsOps: {
        link: async () => {
          throw Object.assign(new Error('EXDEV'), { code: 'EXDEV' })
        },
        copyFile: async (srcPath, destPath, flags) => {
          copyFlagsSeen = flags
          return copyFile(srcPath, destPath, flags)
        },
      },
    }, drive3.runner)
    expect(copyFlagsSeen).toBe(fsConst.COPYFILE_EXCL)
    expect(await readFile(join(dstCopyFallback, 'motion/excl.mp4'), 'utf8')).toBe('v1-remote-excl')

    // Case 4: Existing-file no-force overwrite race during verify/swap preserves concurrent edit.
    await writeFile(join(src, 'motion/excl.mp4'), 'v2-remote-excl')
    await pushReferences({ dir: src }, drive3.runner)
    await expect(pullReferences({
      dir: dstCopyFallback,
      onDuringOverwriteVerify: async () => {
        await writeFile(join(dstCopyFallback, 'motion/excl.mp4'), 'recreated-concurrent-edit')
      },
    }, drive3.runner)).rejects.toThrow(/Local file changed during pull/u)
    expect(await readFile(join(dstCopyFallback, 'motion/excl.mp4'), 'utf8')).toBe('recreated-concurrent-edit')

    // Case 5: If both overwrite install and backup restoration hit EIO, keep backup on disk and report its path.
    const dstEio = join(await makeTempDir(), 'eio-preserve')
    await writeFile(join(src, 'motion/excl.mp4'), 'v1-for-eio')
    await pushReferences({ dir: src }, drive3.runner)
    await pullReferences({ dir: dstEio, driveRootId: init3.driveRootId }, drive3.runner)
    await writeFile(join(src, 'motion/excl.mp4'), 'v2-for-eio')
    await pushReferences({ dir: src }, drive3.runner)

    let caughtEioError
    try {
      await pullReferences({
        dir: dstEio,
        fsOps: {
          link: async () => {
            throw Object.assign(new Error('filesystem I/O failure'), { code: 'EIO' })
          },
          copyFile: async () => {
            throw Object.assign(new Error('filesystem I/O failure'), { code: 'EIO' })
          },
        },
      }, drive3.runner)
    }
    catch (error) {
      caughtEioError = error
    }
    expect(caughtEioError).toBeDefined()
    expect(caughtEioError.message).toMatch(/original file preserved at /u)
    const preservedPath = caughtEioError.message.match(/original file preserved at ([^)]+)\)/u)?.[1]
    expect(preservedPath).toBeTruthy()
    expect(await readFile(preservedPath, 'utf8')).toBe('v1-for-eio')
  })

  it('preserves backup file when concurrent creation causes EEXIST during overwrite rollback', async () => {
    const drive = createMockDrive()
    const src = join(await makeTempDir(), 'eexist-src')
    const dst = join(await makeTempDir(), 'eexist-dst')
    await mkdir(join(src, 'motion'), { recursive: true })

    const initRes = await initReferences({ dir: src }, drive.runner)
    await writeFile(join(src, 'motion/concurrent.mp4'), 'edit-A')
    await pushReferences({ dir: src }, drive.runner)
    await pullReferences({ dir: dst, driveRootId: initRes.driveRootId }, drive.runner)

    await writeFile(join(src, 'motion/concurrent.mp4'), 'v2-remote')
    await pushReferences({ dir: src }, drive.runner)

    let caughtError
    try {
      await pullReferences({
        dir: dst,
        onDuringOverwriteVerify: async () => {
          await writeFile(join(dst, 'motion/concurrent.mp4'), 'edit-B')
        },
      }, drive.runner)
    }
    catch (error) {
      caughtError = error
    }

    expect(caughtError).toBeDefined()
    expect(caughtError.message).toMatch(/Local file changed during pull:.*original file preserved at /u)
    expect(await readFile(join(dst, 'motion/concurrent.mp4'), 'utf8')).toBe('edit-B')
    const preservedPath = caughtError.message.match(/original file preserved at ([^)]+)\)/u)?.[1]
    expect(preservedPath).toBeTruthy()
    expect(await readFile(preservedPath, 'utf8')).toBe('edit-A')
  })

  it('retries transient Google Drive rate limit errors with exponential backoff and fails fast on non-rate-limit errors', async () => {
    expect(isDriveRateLimitError('Error 403: RATE_LIMIT_EXCEEDED')).toBe(true)
    expect(isDriveRateLimitError('Error 404: File not found')).toBe(false)

    const delays = []
    let rateAttempts = 0
    const retryRunner = createGdriveRunner('gdrive', {
      baseDelayMs: 100,
      maxDelayMs: 250,
      maxRetries: 3,
      sleep: async (ms) => { delays.push(ms) },
      exec: async () => {
        rateAttempts += 1
        if (rateAttempts <= 3)
          throw new Error('gdrive mutate upload failed: Error 403: Quota exceeded (RATE_LIMIT_EXCEEDED)')
        return '{"id":"ok"}'
      },
    })

    await expect(retryRunner(['mutate', 'upload'])).resolves.toBe('{"id":"ok"}')
    expect(rateAttempts).toBe(4)
    expect(delays).toEqual([100, 200, 250])

    let failAttempts = 0
    const nonRetryRunner = createGdriveRunner('gdrive', {
      maxRetries: 3,
      sleep: async () => { throw new Error('Should not sleep on non-rate-limit errors') },
      exec: async () => {
        failAttempts += 1
        throw new Error('gdrive readonly ls failed: Error 404: Not found')
      },
    })
    await expect(nonRetryRunner(['readonly', 'ls'])).rejects.toThrow(/404/u)
    expect(failAttempts).toBe(1)
  })

  it('terminates hanging child processes on timeout and only retries readonly timeouts', async () => {
    const hangingRunner = createGdriveRunner(process.execPath, {
      killGraceMs: 100,
      maxRetries: 0,
      timeoutMs: 150,
    })

    const startedAt = Date.now()
    await expect(hangingRunner(['-e', 'setTimeout(() => {}, 30000)'])).rejects.toMatchObject({
      code: 'ETIMEDOUT',
      message: expect.stringMatching(/timed out after 150ms/u),
    })
    expect(Date.now() - startedAt).toBeLessThan(2000)

    let readonlyAttempts = 0
    const readonlyRetryRunner = createGdriveRunner('gdrive', {
      baseDelayMs: 1,
      maxDelayMs: 1,
      maxRetries: 2,
      sleep: async () => {},
      exec: async () => {
        readonlyAttempts += 1
        if (readonlyAttempts === 1)
          throw Object.assign(new Error('gdrive readonly ls timed out after 150ms'), { code: 'ETIMEDOUT' })
        return '[]'
      },
    })
    await expect(readonlyRetryRunner(['readonly', 'ls', 'root'])).resolves.toBe('[]')
    expect(readonlyAttempts).toBe(2)

    let mutateAttempts = 0
    const mutateNoRetryRunner = createGdriveRunner('gdrive', {
      baseDelayMs: 1,
      maxDelayMs: 1,
      maxRetries: 2,
      sleep: async () => { throw new Error('Should not retry mutate timeouts') },
      exec: async () => {
        mutateAttempts += 1
        throw Object.assign(new Error('gdrive mutate upload timed out after 150ms'), { code: 'ETIMEDOUT' })
      },
    })
    await expect(mutateNoRetryRunner(['mutate', 'upload', 'file'])).rejects.toMatchObject({ code: 'ETIMEDOUT' })
    expect(mutateAttempts).toBe(1)
  })
})
