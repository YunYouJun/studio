import type { CampaignWorkspace } from '@yunyoujun/studio-core'
import { execFile } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { afterEach, describe, expect, it } from 'vitest'
import { LocalGitWorkspaceStore } from './local-git-workspace'

const exec = promisify(execFile)
const roots: string[] = []

function workspace(updatedAt = '2026-08-18T12:00:00.000Z'): CampaignWorkspace {
  return {
    assets: [],
    campaignId: 'local-git',
    handoffs: [],
    publications: [],
    schemaVersion: 1,
    updatedAt,
  }
}

afterEach(async () => {
  await Promise.all(roots.splice(0).map(root => rm(root, { force: true, recursive: true })))
})

// Each case runs 20–50 real git processes in sequence (~40 ms each on an idle Mac, several times
// that under load), so the 5s default leaves no headroom. There are no sleeps or polls to remove.
describe('localGitWorkspaceStore', { timeout: 30_000 }, () => {
  it('persists and reads a Campaign workspace at a pinned commit', async () => {
    const root = await mkdtemp(join(tmpdir(), 'studio-local-git-'))
    roots.push(root)
    const store = new LocalGitWorkspaceStore({ repositoryPath: root })

    const first = await store.checkpoint({ message: 'feat(content): add local Git workspace', ownerUid: 'owner', workspace: workspace() })
    expect(first.contentRef.commitSha).toMatch(/^[a-f\d]{40}$/u)
    expect(await store.read('owner', first.contentRef)).toEqual(first)
    expect(await readFile(join(root, 'campaigns/local-git/campaign.json'), 'utf8')).toContain('"schemaVersion": 1')
    expect(await readFile(join(root, 'studio.json'), 'utf8')).toContain('yunyoujun-studio-content')
    expect(await readFile(join(root, '.gitignore'), 'utf8')).toBe('.studio/\n')
  })

  it('rejects Studio writes over uncommitted external changes', async () => {
    const root = await mkdtemp(join(tmpdir(), 'studio-local-git-'))
    roots.push(root)
    const store = new LocalGitWorkspaceStore({ repositoryPath: root })
    const first = await store.checkpoint({ message: 'feat(content): add local Git workspace', ownerUid: 'owner', workspace: workspace() })
    await writeFile(join(root, 'campaigns/local-git/campaign.json'), '{}\n')

    await expect(store.checkpoint({
      expectedContentRef: first.contentRef,
      message: 'feat(content): update local Git workspace',
      ownerUid: 'owner',
      workspace: workspace('2026-08-18T13:00:00.000Z'),
    })).rejects.toThrow('uncommitted')
  })

  it('treats an identical create as a retry and rejects different create content', async () => {
    const root = await mkdtemp(join(tmpdir(), 'studio-local-git-'))
    roots.push(root)
    const store = new LocalGitWorkspaceStore({ repositoryPath: root })
    const first = await store.checkpoint({ message: 'feat(content): add workspace', ownerUid: 'owner', workspace: workspace() })

    expect(await store.checkpoint({ message: 'feat(content): retry workspace', ownerUid: 'owner', workspace: workspace() })).toEqual(first)
    await expect(store.checkpoint({
      message: 'feat(content): replace workspace',
      ownerUid: 'owner',
      workspace: workspace('2026-08-18T13:00:00.000Z'),
    })).rejects.toThrow('already exists')
  })

  it('auto-pulls only clean fast-forward updates', async () => {
    const remote = await mkdtemp(join(tmpdir(), 'studio-local-git-remote-'))
    const firstClone = await mkdtemp(join(tmpdir(), 'studio-local-git-a-'))
    const secondParent = await mkdtemp(join(tmpdir(), 'studio-local-git-b-'))
    const secondClone = join(secondParent, 'clone')
    roots.push(remote, firstClone, secondParent)
    await exec('git', ['init', '--bare', remote])

    await exec('git', ['-C', firstClone, 'init', '-b', 'main'])
    await exec('git', ['-C', firstClone, 'remote', 'add', 'origin', remote])
    const firstStore = new LocalGitWorkspaceStore({ repositoryPath: firstClone })
    const first = await firstStore.checkpoint({ message: 'feat(content): add workspace', ownerUid: 'owner', workspace: workspace() })
    // Seed the remote with one plain push; `store.push()` costs ~14 git processes and is exercised below.
    await exec('git', ['-C', firstClone, 'push', 'origin', 'HEAD:main'])
    await exec('git', ['clone', '--branch', 'main', remote, secondClone])
    const secondStore = new LocalGitWorkspaceStore({ repositoryPath: secondClone })

    const updated = await firstStore.checkpoint({
      expectedContentRef: first.contentRef,
      message: 'chore(content): update workspace',
      ownerUid: 'owner',
      workspace: workspace('2026-08-18T12:02:00.000Z'),
    })
    expect(updated.workspace.updatedAt).toContain('12:02')
    const pushed = await firstStore.push()
    expect(pushed.ahead).toBe(0)
    expect(pushed.remoteCommitSha).toBe(updated.contentRef.commitSha)

    const pulled = await secondStore.pullSafely()
    expect(pulled.action).toBe('fast_forwarded')
    expect(pulled.status.behind).toBe(0)
  })
})
