import type { CampaignControlRecord, CampaignWorkspace } from '@yunyoujun/studio-core'
import type { MigrationDatabase } from './git-to-cloudbase-workspaces-types'
import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, readFile, rm, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { CAMPAIGN_WORKSPACE_SCHEMA_VERSION, encodeCampaignWorkspace } from '@yunyoujun/studio-core'
import { afterEach, describe, expect, it } from 'vitest'
import { runLocalWorkspaceBackfill, runWorkspaceBackfill } from './git-to-cloudbase-workspaces'

function sha1(value: string): string {
  return createHash('sha1').update(value).digest('hex')
}

function getNestedValue(row: Record<string, unknown>, path: string): unknown {
  return path.split('.').reduce<unknown>((current, key) => {
    if (current && typeof current === 'object')
      return (current as Record<string, unknown>)[key]
    return undefined
  }, row)
}

function createFakeMigrationDatabase(): { collections: Map<string, Array<Record<string, unknown>>>, db: MigrationDatabase } {
  const collections = new Map<string, Array<Record<string, unknown>>>()

  const db: MigrationDatabase = {
    collection(name: string) {
      if (!collections.has(name))
        collections.set(name, [])
      const rows = collections.get(name)!

      function buildQuery(
        filters: Record<string, unknown>,
        sortSpec?: { direction: 'asc' | 'desc', field: string },
        skipCount = 0,
        limitSize?: number,
      ) {
        const matchRows = () => rows.filter(row => Object.entries(filters).every(([key, value]) => getNestedValue(row, key) === value))
        return {
          where(nextFilter: Record<string, unknown>) {
            return buildQuery({ ...filters, ...nextFilter }, sortSpec, skipCount, limitSize)
          },
          orderBy(field: string, direction: 'asc' | 'desc') {
            return buildQuery(filters, { direction, field }, skipCount, limitSize)
          },
          skip(offset: number) {
            return buildQuery(filters, sortSpec, offset, limitSize)
          },
          limit(size: number) {
            return buildQuery(filters, sortSpec, skipCount, size)
          },
          async get() {
            let matched = matchRows()
            if (sortSpec) {
              matched = [...matched].sort((left, right) => {
                const a = String(left[sortSpec.field] ?? '')
                const b = String(right[sortSpec.field] ?? '')
                if (sortSpec.field === 'sequence')
                  return sortSpec.direction === 'desc' ? Number(b) - Number(a) : Number(a) - Number(b)
                return sortSpec.direction === 'desc' ? b.localeCompare(a) : a.localeCompare(b)
              })
            }
            matched = matched.slice(skipCount, limitSize !== undefined ? skipCount + limitSize : undefined)
            return { data: matched.map(row => structuredClone(row)) as never[] }
          },
          async update(value: Record<string, unknown>) {
            const matched = matchRows()
            for (const row of matched)
              Object.assign(row, structuredClone(value))
            return { data: [], updated: matched.length }
          },
        }
      }

      const root = buildQuery({})
      return {
        ...root,
        async add(document: Record<string, unknown>) {
          rows.push(structuredClone(document))
          return {}
        },
      }
    },
  }

  return { collections, db }
}

function makeWorkspace(campaignId: string, body: string): CampaignWorkspace {
  return {
    assets: [],
    campaignId,
    handoffs: [],
    publications: [{
      pack: {
        assetIds: [],
        body,
        contentHash: 'a'.repeat(64),
        preparedAt: '2026-11-28T00:00:00.000Z',
        sourceRevision: 1,
        summary: 'Summary',
        tags: ['studio'],
        title: 'Title',
      },
      platform: 'x',
    }],
    schemaVersion: CAMPAIGN_WORKSPACE_SCHEMA_VERSION,
    updatedAt: '2026-11-28T00:00:00.000Z',
  }
}

function makeControl(campaignId: string, commitSha: string, treeSha: string, revision = 1): CampaignControlRecord & { _id: string, ownerUid: string } {
  return {
    _id: `doc-${campaignId}`,
    contentRef: {
      branch: 'main',
      commitSha,
      path: `campaigns/${campaignId}`,
      provider: 'git',
      repository: 'YunYouJun/studio-content',
      treeSha,
    },
    createdAt: '2026-11-28T00:00:00.000Z',
    id: campaignId,
    nextAction: 'Review',
    ownerUid: 'owner-1',
    projectUrl: 'https://example.com/project',
    publications: [{ platform: 'x', status: 'ready' }],
    revision,
    stage: 'prepared',
    summary: 'Summary',
    targetPlatforms: ['x'],
    title: campaignId,
    updatedAt: '2026-11-28T00:00:00.000Z',
  }
}

const tempDirs: string[] = []
afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map(dir => rm(dir, { recursive: true, force: true })))
})

describe('git-to-cloudbase-workspaces migration', () => {
  it('paginates deterministically, enforces subtree match, advances revision CAS, and passes verify gate', async () => {
    const backupDirectory = await mkdtemp(join(tmpdir(), 'studio-mig-test-'))
    tempDirs.push(backupDirectory)
    const { collections, db } = createFakeMigrationDatabase()
    const workspacesById = new Map<string, { files: Record<string, string>, treeSha: string }>()
    const campaigns: Array<Record<string, unknown>> = []

    // Create >100 campaigns to verify multi-page pagination (> PAGE_SIZE=100).
    for (let i = 0; i < 105; i += 1) {
      const id = `camp-${String(i).padStart(3, '0')}`
      const ws = makeWorkspace(id, `Body for ${id}`)
      const files = encodeCampaignWorkspace(ws)
      const treeSha = sha1(JSON.stringify(files))
      const commitSha = String(i + 1).padStart(40, '0')
      workspacesById.set(`${commitSha}:campaigns/${id}`, { files, treeSha })
      campaigns.push(makeControl(id, commitSha, treeSha, 2))
    }
    collections.set('studio_campaigns', campaigns)
    collections.set('studio_campaign_archives', [])

    const mockGitFactory = () => async (args: string[]) => {
      if (args[0] === 'rev-parse') {
        const key = args[1]!
        return `${workspacesById.get(key)!.treeSha}\n`
      }
      if (args[0] === 'ls-tree') {
        const key = `${args[3]}:${args[5]}`
        return `${Object.keys(workspacesById.get(key)!.files).join('\n')}\n`
      }
      if (args[0] === 'show') {
        const [commitSha, filePath] = args[1]!.split(':')
        const campaignPath = filePath!.split('/').slice(0, 2).join('/')
        return workspacesById.get(`${commitSha}:${campaignPath}`)!.files[filePath!]!
      }
      throw new Error(`Unexpected git args: ${args.join(' ')}`)
    }

    // Verify gate rejects before backfill.
    await expect(runWorkspaceBackfill({
      environment: 'test-env',
      ownerUid: 'owner-1',
      verifyOnly: true,
    }, db, mockGitFactory)).rejects.toThrow(/105 campaign/u)

    // Apply across all 105 campaigns.
    const applied = await runWorkspaceBackfill({
      apply: true,
      backupDirectory,
      environment: 'test-env',
      ownerUid: 'owner-1',
      repositoryPath: '/tmp/fake-repo',
    }, db, mockGitFactory)

    expect(applied.totalCampaigns).toBe(105)
    expect(applied.totalGitCampaigns).toBe(105)
    expect(applied.migrated).toHaveLength(105)
    expect(applied.migrated[0]?.newRevision).toBe(3)

    // Verify gate rejects if any CloudBase campaign points to a missing snapshot.
    const workspaceRows = collections.get('studio_campaign_workspaces')!
    collections.set('studio_campaign_workspaces', workspaceRows.slice(1))
    await expect(runWorkspaceBackfill({
      environment: 'test-env',
      ownerUid: 'owner-1',
      verifyOnly: true,
    }, db, mockGitFactory)).rejects.toThrow(/could not be resolved/u)
  })

  it('migrates local .studio/control git records into local Nitro fs snapshots and verifies them', async () => {
    const root = await mkdtemp(join(tmpdir(), 'studio-local-mig-'))
    tempDirs.push(root)
    const controlDirectory = join(root, 'control')
    const backupDirectory = join(root, 'backups')
    await mkdir(join(controlDirectory, 'campaign-controls'), { recursive: true })

    const ws = makeWorkspace('local-camp', 'Local Git Body')
    const files = encodeCampaignWorkspace(ws)
    const treeSha = sha1(JSON.stringify(files))
    const commitSha = 'e'.repeat(40)
    await writeFile(
      join(controlDirectory, 'campaign-controls/studio-local-user'),
      JSON.stringify([makeControl('local-camp', commitSha, treeSha, 1)]),
      'utf8',
    )

    const mockGitFactory = () => async (args: string[]) => {
      if (args[0] === 'rev-parse')
        return `${treeSha}\n`
      if (args[0] === 'ls-tree')
        return `${Object.keys(files).join('\n')}\n`
      if (args[0] === 'show')
        return files[args[1]!.split(':')[1]!]!
      throw new Error(`Unexpected git args: ${args.join(' ')}`)
    }

    await expect(runLocalWorkspaceBackfill({ controlDirectory, verifyOnly: true }, mockGitFactory))
      .rejects
      .toThrow(/1 local campaign/u)

    const result = await runLocalWorkspaceBackfill({
      apply: true,
      backupDirectory,
      controlDirectory,
      repositoryPath: '/tmp/fake-repo',
    }, mockGitFactory)

    expect(result.migrated).toHaveLength(1)
    expect(result.migrated[0]?.newRevision).toBe(2)

    const verified = await runLocalWorkspaceBackfill({ controlDirectory, verifyOnly: true }, mockGitFactory)
    expect(verified.totalCampaigns).toBe(1)
    expect(verified.totalGitCampaigns).toBe(0)
  })

  it('preserves concurrent local control additions and rejects concurrent edits to migrating records', async () => {
    const root = await mkdtemp(join(tmpdir(), 'studio-local-conc-'))
    tempDirs.push(root)
    const controlDirectory = join(root, 'control')
    const backupDirectory = join(root, 'backups')
    await mkdir(join(controlDirectory, 'campaign-controls'), { recursive: true })

    const ws = makeWorkspace('local-race', 'Race Body')
    const files = encodeCampaignWorkspace(ws)
    const treeSha = sha1(JSON.stringify(files))
    const commitSha = 'f'.repeat(40)
    const controlPath = join(controlDirectory, 'campaign-controls/studio-local-user')
    await writeFile(controlPath, JSON.stringify([makeControl('local-race', commitSha, treeSha, 1)]), 'utf8')

    // Case 1: A new campaign is added to the owner file while Git snapshot reads are in flight.
    let addConcurrentCampaign = true
    const concurrentAddGitFactory = () => async (args: string[]) => {
      if (addConcurrentCampaign && args[0] === 'rev-parse') {
        addConcurrentCampaign = false
        const current = JSON.parse(await readFile(controlPath, 'utf8')) as CampaignControlRecord[]
        current.push({
          ...makeControl('brand-new-camp', '1'.repeat(40), '2'.repeat(40), 1),
          contentRef: {
            branch: 'main',
            commitSha: '1'.repeat(40),
            path: 'campaigns/brand-new-camp',
            provider: 'memory',
            repository: 'memory',
            treeSha: '2'.repeat(40),
          },
        })
        await writeFile(controlPath, JSON.stringify(current), 'utf8')
      }
      if (args[0] === 'rev-parse')
        return `${treeSha}\n`
      if (args[0] === 'ls-tree')
        return `${Object.keys(files).join('\n')}\n`
      if (args[0] === 'show')
        return files[args[1]!.split(':')[1]!]!
      throw new Error(`Unexpected git args: ${args.join(' ')}`)
    }

    await runLocalWorkspaceBackfill({
      apply: true,
      backupDirectory,
      controlDirectory,
      repositoryPath: '/tmp/fake-repo',
    }, concurrentAddGitFactory)

    const savedAfterAdd = JSON.parse(await readFile(controlPath, 'utf8')) as CampaignControlRecord[]
    expect(savedAfterAdd.map(c => c.id)).toEqual(['local-race', 'brand-new-camp'])
    expect(savedAfterAdd[0]?.revision).toBe(2)

    // Case 2: Concurrent revision bump on a migrating git record causes --apply to abort without clobbering.
    const ws2 = makeWorkspace('local-edit-race', 'Edit Race Body')
    const files2 = encodeCampaignWorkspace(ws2)
    const treeSha2 = sha1(JSON.stringify(files2))
    const commitSha2 = 'd'.repeat(40)
    await writeFile(controlPath, JSON.stringify([makeControl('local-edit-race', commitSha2, treeSha2, 1)]), 'utf8')
    let bumpTargetRevision = true
    const concurrentEditGitFactory = () => async (args: string[]) => {
      if (bumpTargetRevision && args[0] === 'rev-parse') {
        bumpTargetRevision = false
        await writeFile(controlPath, JSON.stringify([makeControl('local-edit-race', commitSha2, treeSha2, 9)]), 'utf8')
      }
      if (args[0] === 'rev-parse')
        return `${treeSha2}\n`
      if (args[0] === 'ls-tree')
        return `${Object.keys(files2).join('\n')}\n`
      if (args[0] === 'show')
        return files2[args[1]!.split(':')[1]!]!
      throw new Error(`Unexpected git args: ${args.join(' ')}`)
    }

    await expect(runLocalWorkspaceBackfill({
      apply: true,
      backupDirectory,
      controlDirectory,
      repositoryPath: '/tmp/fake-repo',
    }, concurrentEditGitFactory)).rejects.toThrow(/changed concurrently during backfill/u)
    const afterAbort = JSON.parse(await readFile(controlPath, 'utf8')) as CampaignControlRecord[]
    expect(afterAbort[0]?.revision).toBe(9)

    // Case 3: A campaign created AFTER workspaceStore.checkpoint() completes is still preserved inside the control lock.
    const ws3 = makeWorkspace('local-after-ckpt', 'Checkpoint Race Body')
    const files3 = encodeCampaignWorkspace(ws3)
    const treeSha3 = sha1(JSON.stringify(files3))
    const commitSha3 = 'c'.repeat(40)
    await writeFile(controlPath, JSON.stringify([makeControl('local-after-ckpt', commitSha3, treeSha3, 1)]), 'utf8')
    const afterCheckpointGitFactory = () => async (args: string[]) => {
      if (args[0] === 'rev-parse')
        return `${treeSha3}\n`
      if (args[0] === 'ls-tree')
        return `${Object.keys(files3).join('\n')}\n`
      if (args[0] === 'show')
        return files3[args[1]!.split(':')[1]!]!
      throw new Error(`Unexpected git args: ${args.join(' ')}`)
    }
    await runLocalWorkspaceBackfill({
      apply: true,
      backupDirectory,
      controlDirectory,
      onAfterCheckpoint: async () => {
        const current = JSON.parse(await readFile(controlPath, 'utf8')) as CampaignControlRecord[]
        current.push({
          ...makeControl('written-during-checkpoint', '2'.repeat(40), '3'.repeat(40), 1),
          contentRef: {
            branch: 'main',
            commitSha: '2'.repeat(40),
            path: 'campaigns/written-during-checkpoint',
            provider: 'memory',
            repository: 'memory',
            treeSha: '3'.repeat(40),
          },
        })
        await writeFile(controlPath, JSON.stringify(current), 'utf8')
      },
      repositoryPath: '/tmp/fake-repo',
    }, afterCheckpointGitFactory)
    const afterCheckpointSaved = JSON.parse(await readFile(controlPath, 'utf8')) as CampaignControlRecord[]
    expect(afterCheckpointSaved.map(c => c.id)).toEqual(['local-after-ckpt', 'written-during-checkpoint'])
    expect(afterCheckpointSaved[0]?.revision).toBe(2)

    // Case 4: An in-place edit injected right after workspaceStore.checkpoint() aborts inside the lock cleanly.
    const ws4 = makeWorkspace('local-edit-after-ckpt', 'Edit After Checkpoint Body')
    const files4 = encodeCampaignWorkspace(ws4)
    const treeSha4 = sha1(JSON.stringify(files4))
    const commitSha4 = 'b'.repeat(40)
    await writeFile(controlPath, JSON.stringify([makeControl('local-edit-after-ckpt', commitSha4, treeSha4, 1)]), 'utf8')
    const afterCheckpointEditGitFactory = () => async (args: string[]) => {
      if (args[0] === 'rev-parse')
        return `${treeSha4}\n`
      if (args[0] === 'ls-tree')
        return `${Object.keys(files4).join('\n')}\n`
      if (args[0] === 'show')
        return files4[args[1]!.split(':')[1]!]!
      throw new Error(`Unexpected git args: ${args.join(' ')}`)
    }
    await expect(runLocalWorkspaceBackfill({
      apply: true,
      backupDirectory,
      controlDirectory,
      onAfterCheckpoint: async () => {
        await writeFile(controlPath, JSON.stringify([makeControl('local-edit-after-ckpt', commitSha4, treeSha4, 5)]), 'utf8')
      },
      repositoryPath: '/tmp/fake-repo',
    }, afterCheckpointEditGitFactory)).rejects.toThrow(/changed concurrently during backfill/u)
    const afterCheckpointAbort = JSON.parse(await readFile(controlPath, 'utf8')) as CampaignControlRecord[]
    expect(afterCheckpointAbort[0]?.revision).toBe(5)

    // Case 5: Real shared-lock contention — a competing writer holds .studio-control.lock, adds a campaign, and releases;
    // migration waits on the lock, preserves the concurrent addition, and recovers from a stale lockfile.
    const { withLocalControlLock } = await import('../../apps/web/server/utils/local-control-lock')
    const ws5 = makeWorkspace('local-lock-wait', 'Lock Wait Body')
    const files5 = encodeCampaignWorkspace(ws5)
    const treeSha5 = sha1(JSON.stringify(files5))
    const commitSha5 = 'e'.repeat(39).concat('1')
    await writeFile(controlPath, JSON.stringify([makeControl('local-lock-wait', commitSha5, treeSha5, 1)]), 'utf8')
    const lockGitFactory = () => async (args: string[]) => {
      if (args[0] === 'rev-parse')
        return `${treeSha5}\n`
      if (args[0] === 'ls-tree')
        return `${Object.keys(files5).join('\n')}\n`
      if (args[0] === 'show')
        return files5[args[1]!.split(':')[1]!]!
      throw new Error(`Unexpected git args: ${args.join(' ')}`)
    }
    let releaseCompetingLock!: () => void
    const competingLockHeld = new Promise<void>((resolve) => {
      releaseCompetingLock = resolve
    })
    let notifyCompetingLocked!: () => void
    const competingLockedReady = new Promise<void>((resolve) => {
      notifyCompetingLocked = resolve
    })
    const competingWriterPromise = withLocalControlLock(controlDirectory, async () => {
      notifyCompetingLocked()
      await competingLockHeld
      const current = JSON.parse(await readFile(controlPath, 'utf8')) as CampaignControlRecord[]
      current.push({
        ...makeControl('written-under-contended-lock', '3'.repeat(40), '4'.repeat(40), 1),
        contentRef: {
          branch: 'main',
          commitSha: '3'.repeat(40),
          path: 'campaigns/written-under-contended-lock',
          provider: 'memory',
          repository: 'memory',
          treeSha: '4'.repeat(40),
        },
      })
      await writeFile(controlPath, JSON.stringify(current), 'utf8')
    })
    await competingLockedReady
    let migrationFinishedEarly = false
    const migrationPromise = runLocalWorkspaceBackfill({
      apply: true,
      backupDirectory,
      controlDirectory,
      repositoryPath: '/tmp/fake-repo',
    }, lockGitFactory).then((res) => {
      migrationFinishedEarly = true
      return res
    })
    await new Promise(resolve => setTimeout(resolve, 40))
    expect(migrationFinishedEarly).toBe(false)
    releaseCompetingLock()
    await Promise.all([competingWriterPromise, migrationPromise])
    const savedAfterContention = JSON.parse(await readFile(controlPath, 'utf8')) as CampaignControlRecord[]
    expect(savedAfterContention.map(c => c.id)).toEqual(['local-lock-wait', 'written-under-contended-lock'])
    expect(savedAfterContention[0]?.revision).toBe(2)

    // Verify stale lockfile recovery, slow-writer reclamation safety, and competing-reclaimer mutual exclusion.
    await writeFile(
      join(controlDirectory, '.studio-control.lock'),
      `${JSON.stringify({ lockId: 'dead-worker', startedAt: '2020-01-01T00:00:00.000Z' })}\n`,
      'utf8',
    )
    const recovered = await withLocalControlLock(controlDirectory, async () => 'ok', { staleAfterMs: 100 })
    expect(recovered).toBe('ok')

    // Slow writer is reclaimed by Writer 2; Writer 1's late finally MUST NOT delete Writer 2's lock to let Writer 3 enter.
    let releaseSlowWriter!: () => void
    const slowWriterMayFinish = new Promise<void>((resolve) => {
      releaseSlowWriter = resolve
    })
    let notifySlowLocked!: () => void
    const slowLocked = new Promise<void>((resolve) => {
      notifySlowLocked = resolve
    })
    const slowWriter = withLocalControlLock(controlDirectory, async () => {
      notifySlowLocked()
      await slowWriterMayFinish
    }, { heartbeatIntervalMs: 0, staleAfterMs: 30, timeoutMs: 2000 })
    await slowLocked
    await new Promise(resolve => setTimeout(resolve, 50))

    let releaseSuccessor!: () => void
    const successorHold = new Promise<void>((resolve) => {
      releaseSuccessor = resolve
    })
    let notifySuccessorEntered!: () => void
    const successorEntered = new Promise<void>((resolve) => {
      notifySuccessorEntered = resolve
    })
    const events: string[] = []
    const successor = withLocalControlLock(controlDirectory, async () => {
      events.push('successor:enter')
      notifySuccessorEntered()
      await successorHold
      events.push('successor:exit')
    }, { heartbeatIntervalMs: 15, retryDelayMs: 5, staleAfterMs: 2000, timeoutMs: 2000 })

    await successorEntered
    releaseSlowWriter()
    await slowWriter

    // Writer 3 must wait until Successor exits even though SlowWriter already ran its finally block!
    const thirdWriter = withLocalControlLock(controlDirectory, async () => {
      events.push('third:enter')
    }, { heartbeatIntervalMs: 0, retryDelayMs: 5, staleAfterMs: 2000, timeoutMs: 2000 })
    await new Promise(resolve => setTimeout(resolve, 40))
    expect(events).toEqual(['successor:enter'])
    releaseSuccessor()
    await Promise.all([successor, thirdWriter])
    expect(events).toEqual(['successor:enter', 'successor:exit', 'third:enter'])

    // Two competing reclaimers landing simultaneously on an abandoned lock must execute serially.
    await writeFile(
      join(controlDirectory, '.studio-control.lock'),
      `${JSON.stringify({ lockId: 'abandoned', startedAt: '2020-01-01T00:00:00.000Z' })}\n`,
      'utf8',
    )
    let activeCount = 0
    let maxConcurrent = 0
    const runReclaimer = () => withLocalControlLock(controlDirectory, async () => {
      activeCount += 1
      maxConcurrent = Math.max(maxConcurrent, activeCount)
      await new Promise(resolve => setTimeout(resolve, 25))
      activeCount -= 1
    }, { retryDelayMs: 5, staleAfterMs: 50, timeoutMs: 2000 })
    await Promise.all([runReclaimer(), runReclaimer()])
    expect(maxConcurrent).toBe(1)
  })

  it('reclaims empty abandoned lock files and directories by mtime fallback', async () => {
    const { withLocalControlLock } = await import('../../apps/web/server/utils/local-control-lock')
    const staleDate = new Date(Date.now() - 5000)

    // Case (a): Empty 0-byte legacy lock file with backdated mtime.
    const fileLockDir = await mkdtemp(join(tmpdir(), 'studio-empty-file-lock-'))
    tempDirs.push(fileLockDir)
    const legacyFileLockPath = join(fileLockDir, '.studio-control.lock')
    await writeFile(legacyFileLockPath, '', 'utf8')
    await utimes(legacyFileLockPath, staleDate, staleDate)
    await expect(withLocalControlLock(fileLockDir, async () => 'file-reclaimed', {
      retryDelayMs: 5,
      staleAfterMs: 100,
      timeoutMs: 1000,
    })).resolves.toBe('file-reclaimed')

    // Case (b): Empty abandoned directory lock (missing owner.json) with backdated mtime.
    const dirLockControl = await mkdtemp(join(tmpdir(), 'studio-empty-dir-lock-'))
    tempDirs.push(dirLockControl)
    const abandonedDirPath = join(dirLockControl, '.studio-control.lock')
    await mkdir(abandonedDirPath, { recursive: true })
    await utimes(abandonedDirPath, staleDate, staleDate)
    await expect(withLocalControlLock(dirLockControl, async () => 'dir-reclaimed', {
      retryDelayMs: 5,
      staleAfterMs: 100,
      timeoutMs: 1000,
    })).resolves.toBe('dir-reclaimed')

    // Case (c): Competing reclaimers against a stale directory lock (with stale owner.json) admit only one writer.
    const dirContentionControl = await mkdtemp(join(tmpdir(), 'studio-dir-contention-'))
    tempDirs.push(dirContentionControl)
    const staleLockDir = join(dirContentionControl, '.studio-control.lock')
    await mkdir(staleLockDir, { recursive: true })
    await writeFile(join(staleLockDir, 'owner.json'), JSON.stringify({
      heartbeatAt: staleDate.getTime(),
      lockId: 'abandoned-dir-owner',
      startedAt: staleDate.getTime(),
    }), 'utf8')
    let dirActive = 0
    let dirMaxConcurrent = 0
    const runDirReclaimer = () => withLocalControlLock(dirContentionControl, async () => {
      dirActive += 1
      dirMaxConcurrent = Math.max(dirMaxConcurrent, dirActive)
      await new Promise(resolve => setTimeout(resolve, 40))
      dirActive -= 1
    }, { heartbeatIntervalMs: 15, retryDelayMs: 5, staleAfterMs: 80, timeoutMs: 2000 })
    await Promise.all([runDirReclaimer(), runDirReclaimer()])
    expect(dirMaxConcurrent).toBe(1)

    // Case (d): Competing reclaimers against a stale directory lock holding stale retire.lock + retire-0.lock admit only one writer.
    const markerContentionControl = await mkdtemp(join(tmpdir(), 'studio-retire-contention-'))
    tempDirs.push(markerContentionControl)
    const staleMarkerLockDir = join(markerContentionControl, '.studio-control.lock')
    await mkdir(staleMarkerLockDir, { recursive: true })
    await writeFile(join(staleMarkerLockDir, 'owner.json'), JSON.stringify({
      heartbeatAt: staleDate.getTime(),
      lockId: 'abandoned-retire-owner',
      startedAt: staleDate.getTime(),
    }), 'utf8')
    await writeFile(join(staleMarkerLockDir, 'retire.lock'), '', 'utf8')
    await writeFile(join(staleMarkerLockDir, 'retire-0.lock'), '', 'utf8')
    await utimes(join(staleMarkerLockDir, 'retire.lock'), staleDate, staleDate)
    await utimes(join(staleMarkerLockDir, 'retire-0.lock'), staleDate, staleDate)
    let markerActive = 0
    let markerMaxConcurrent = 0
    const runMarkerReclaimer = () => withLocalControlLock(markerContentionControl, async () => {
      markerActive += 1
      markerMaxConcurrent = Math.max(markerMaxConcurrent, markerActive)
      await new Promise(resolve => setTimeout(resolve, 40))
      markerActive -= 1
    }, { heartbeatIntervalMs: 15, retryDelayMs: 5, staleAfterMs: 80, timeoutMs: 2000 })
    await Promise.all([runMarkerReclaimer(), runMarkerReclaimer()])
    expect(markerMaxConcurrent).toBe(1)

    // Case (e): Ownerless directory with abandoned stale retire.lock reclaims promptly well before timeoutMs.
    const ownerlessMarkerControl = await mkdtemp(join(tmpdir(), 'studio-ownerless-marker-'))
    tempDirs.push(ownerlessMarkerControl)
    const ownerlessLockDir = join(ownerlessMarkerControl, '.studio-control.lock')
    await mkdir(ownerlessLockDir, { recursive: true })
    const abandonedRetirePath = join(ownerlessLockDir, 'retire.lock')
    await writeFile(abandonedRetirePath, '', 'utf8')
    await utimes(abandonedRetirePath, staleDate, staleDate)
    await utimes(ownerlessLockDir, staleDate, staleDate)
    await expect(withLocalControlLock(ownerlessMarkerControl, async () => 'ownerless-marker-reclaimed', {
      retryDelayMs: 5,
      staleAfterMs: 80,
      timeoutMs: 800,
    })).resolves.toBe('ownerless-marker-reclaimed')

    // Case (f): Delayed release rename from Writer 1 arriving while Writer 2 is inside its critical section must not admit Writer 3.
    const delayedRenameControl = await mkdtemp(join(tmpdir(), 'studio-delayed-rename-lock-'))
    tempDirs.push(delayedRenameControl)
    let notifyWriter1BeforeCommit!: () => void
    const writer1AtReleaseCommit = new Promise<void>((resolve) => {
      notifyWriter1BeforeCommit = resolve
    })
    let allowWriter1ReleaseCommit!: () => void
    const writer1CommitGate = new Promise<void>((resolve) => {
      allowWriter1ReleaseCommit = resolve
    })
    let notifyWriter2Entered!: () => void
    const writer2Entered = new Promise<void>((resolve) => {
      notifyWriter2Entered = resolve
    })
    let allowWriter2Exit!: () => void
    const writer2ExitGate = new Promise<void>((resolve) => {
      allowWriter2Exit = resolve
    })
    const delayedEvents: string[] = []
    let delayedActive = 0
    let delayedMaxConcurrent = 0

    const delayedWriter1 = withLocalControlLock(delayedRenameControl, async () => {
      delayedActive += 1
      delayedMaxConcurrent = Math.max(delayedMaxConcurrent, delayedActive)
      delayedEvents.push('writer1:task')
      delayedActive -= 1
    }, {
      heartbeatIntervalMs: 0,
      onBeforeReleaseCommit: async () => {
        notifyWriter1BeforeCommit()
        await writer1CommitGate
      },
      retryDelayMs: 5,
      staleAfterMs: 120,
      timeoutMs: 3000,
    })

    await writer1AtReleaseCommit

    const delayedWriter2 = withLocalControlLock(delayedRenameControl, async () => {
      delayedActive += 1
      delayedMaxConcurrent = Math.max(delayedMaxConcurrent, delayedActive)
      delayedEvents.push('writer2:enter')
      notifyWriter2Entered()
      await writer2ExitGate
      delayedEvents.push('writer2:exit')
      delayedActive -= 1
    }, {
      heartbeatIntervalMs: 30,
      retryDelayMs: 5,
      staleAfterMs: 120,
      timeoutMs: 3000,
    })

    await writer2Entered

    // Release Writer 1's stalled rename while Writer 2 is actively inside its critical section, with Writer 3 waiting.
    const delayedWriter3 = withLocalControlLock(delayedRenameControl, async () => {
      delayedActive += 1
      delayedMaxConcurrent = Math.max(delayedMaxConcurrent, delayedActive)
      delayedEvents.push('writer3:enter')
      delayedActive -= 1
    }, {
      retryDelayMs: 5,
      staleAfterMs: 120,
      timeoutMs: 3000,
    })

    try {
      allowWriter1ReleaseCommit()
      await delayedWriter1
      const epochDir = join(delayedRenameControl, '.studio-control.lock.d')
      expect(JSON.parse(await readFile(join(epochDir, 'epoch-0.lock'), 'utf8'))).toMatchObject({ state: 'released' })
      expect(JSON.parse(await readFile(join(epochDir, 'epoch-1.lock'), 'utf8'))).toMatchObject({ state: 'active' })
      await new Promise(resolve => setTimeout(resolve, 60))
    }
    finally {
      allowWriter1ReleaseCommit()
      allowWriter2Exit()
      await Promise.allSettled([delayedWriter1, delayedWriter2, delayedWriter3])
    }

    expect(delayedMaxConcurrent).toBe(1)
    expect(delayedEvents).toEqual(['writer1:task', 'writer2:enter', 'writer2:exit', 'writer3:enter'])
  })

  it('rejects Git subtree hash mismatches and mismatched existing CloudBase snapshots', async () => {
    const backupDirectory = await mkdtemp(join(tmpdir(), 'studio-mig-err-'))
    tempDirs.push(backupDirectory)
    const { collections, db } = createFakeMigrationDatabase()
    const ws = makeWorkspace('camp-bad', 'Real body')
    const files = encodeCampaignWorkspace(ws)
    const expectedTreeSha = sha1(JSON.stringify(files))
    const commitSha = 'a'.repeat(40)

    collections.set('studio_campaigns', [makeControl('camp-bad', commitSha, expectedTreeSha, 1)])
    collections.set('studio_campaign_archives', [])

    // Case 1: Git subtree hash mismatch.
    await expect(runWorkspaceBackfill({
      apply: true,
      backupDirectory,
      environment: 'test-env',
      ownerUid: 'owner-1',
      repositoryPath: '/tmp/fake-repo',
    }, db, () => async (args: string[]) => {
      if (args[0] === 'rev-parse')
        return `${'f'.repeat(40)}\n`
      return ''
    })).rejects.toThrow(/subtree hash mismatch/u)

    // Case 2: Existing CloudBase snapshot differs from pinned Git workspace.
    collections.set('studio_campaign_workspaces', [{
      campaignId: 'camp-bad',
      commitSha: 'b'.repeat(40),
      contentRef: {
        branch: 'main',
        commitSha: 'b'.repeat(40),
        path: 'campaigns/camp-bad',
        provider: 'cloudbase',
        repository: 'cloudbase',
        treeSha: 'c'.repeat(40),
      },
      createdAt: '2026-11-28T00:00:00.000Z',
      message: 'stale',
      ownerUid: 'owner-1',
      sequence: 1,
      treeSha: 'c'.repeat(40),
      workspace: makeWorkspace('camp-bad', 'Stale different body'),
    }])

    await expect(runWorkspaceBackfill({
      apply: true,
      backupDirectory,
      environment: 'test-env',
      ownerUid: 'owner-1',
      repositoryPath: '/tmp/fake-repo',
    }, db, () => async (args: string[]) => {
      if (args[0] === 'rev-parse')
        return `${expectedTreeSha}\n`
      if (args[0] === 'ls-tree')
        return `${Object.keys(files).join('\n')}\n`
      if (args[0] === 'show')
        return files[args[1]!.split(':')[1]!]!
      return ''
    })).rejects.toThrow(/does not match pinned Git workspace/u)
  })
})
