import type { CampaignWorkspace } from '@yunyoujun/studio-core'
import type {
  GitHubCommit,
  GitHubGitClient,
  GitHubTree,
  GitHubTreeEntry,
} from './github-app-client'
import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { GitHubWorkspaceStore } from './github-workspace'

class FakeGitHubGitClient implements GitHubGitClient {
  private readonly blobs = new Map<string, string>()
  private readonly commits = new Map<string, GitHubCommit>()
  private readonly trees = new Map<string, GitHubTree>()
  private head?: string

  constructor(empty = false) {
    if (empty)
      return
    const tree = this.sha('initial-tree')
    this.trees.set(tree, { sha: tree, tree: [] })
    this.head = this.sha('initial-commit')
    this.commits.set(this.head, { sha: this.head, tree: { sha: tree } })
  }

  async createBlob(_repository: string, content: string): Promise<string> {
    const sha = this.sha(`blob:${content}`)
    this.blobs.set(sha, content)
    return sha
  }

  async createCommit(_repository: string, input: { message: string, parents: string[], tree: string }): Promise<GitHubCommit> {
    const sha = this.sha(`${input.message}:${input.parents.join(',')}:${input.tree}`)
    const commit = { sha, tree: { sha: input.tree } }
    this.commits.set(sha, commit)
    return commit
  }

  async createRef(_repository: string, _branch: string, sha: string): Promise<void> {
    this.head = sha
  }

  async createTree(_repository: string, input: { baseTree?: string, entries: Array<Omit<GitHubTreeEntry, 'type'> & { type: 'blob' }> }): Promise<GitHubTree> {
    const baseEntries = input.baseTree ? this.trees.get(input.baseTree)?.tree ?? [] : []
    const current = new Map(baseEntries.filter(entry => entry.type === 'blob').map(entry => [entry.path, entry]))
    for (const entry of input.entries) {
      if (entry.sha === null)
        current.delete(entry.path)
      else
        current.set(entry.path, entry)
    }
    const blobEntries = [...current.values()]
    const campaignIds = new Set(blobEntries.flatMap((entry) => {
      const match = /^campaigns\/([^/]+)\//u.exec(entry.path)
      return match ? [match[1]] : []
    }))
    const directoryEntries: GitHubTreeEntry[] = [...campaignIds].map((campaignId) => {
      const entries = blobEntries.filter(entry => entry.path.startsWith(`campaigns/${campaignId}/`))
      return {
        mode: '040000',
        path: `campaigns/${campaignId}`,
        sha: this.sha(JSON.stringify(entries)),
        type: 'tree',
      }
    })
    const sha = this.sha(JSON.stringify([...directoryEntries, ...blobEntries]))
    const tree = { sha, tree: [...directoryEntries, ...blobEntries] }
    this.trees.set(sha, tree)
    return tree
  }

  async getBlob(_repository: string, sha: string): Promise<string> {
    const blob = this.blobs.get(sha)
    if (blob === undefined)
      throw new Error('missing blob')
    return blob
  }

  async getCommit(_repository: string, sha: string): Promise<GitHubCommit> {
    const commit = this.commits.get(sha)
    if (!commit)
      throw new Error('missing commit')
    return commit
  }

  async getRef(): Promise<string> {
    if (!this.head)
      throw Object.assign(new Error('missing ref'), { statusCode: 404 })
    return this.head
  }

  async getTree(_repository: string, sha: string): Promise<GitHubTree> {
    const tree = this.trees.get(sha)
    if (!tree)
      throw new Error('missing tree')
    return tree
  }

  async updateRef(_repository: string, _branch: string, sha: string): Promise<void> {
    this.head = sha
  }

  private sha(value: string): string {
    return createHash('sha1').update(value).digest('hex')
  }
}

function workspace(updatedAt = '2026-08-18T12:00:00.000Z'): CampaignWorkspace {
  return {
    assets: [],
    campaignId: 'github-content',
    handoffs: [],
    publications: [],
    schemaVersion: 1,
    updatedAt,
  }
}

describe('gitHubWorkspaceStore', () => {
  it('bootstraps an empty GitHub repository with its first Campaign commit', async () => {
    const store = new GitHubWorkspaceStore({ client: new FakeGitHubGitClient(true), repository: 'YunYouJun/studio-content' })
    const revision = await store.checkpoint({
      message: 'feat(content): initialize GitHub workspace',
      ownerUid: 'owner',
      workspace: workspace(),
    })

    expect(await store.read('owner', revision.contentRef)).toEqual(revision)
  })

  it('creates one multi-file commit and reads the pinned revision', async () => {
    const store = new GitHubWorkspaceStore({ client: new FakeGitHubGitClient(), repository: 'YunYouJun/studio-content' })
    const revision = await store.checkpoint({
      message: 'feat(content): add GitHub workspace',
      ownerUid: 'owner',
      workspace: workspace(),
    })

    expect(revision.contentRef.repository).toBe('YunYouJun/studio-content')
    expect(await store.read('owner', revision.contentRef)).toEqual(revision)
    expect(await store.checkpoint({
      message: 'feat(content): retry GitHub workspace',
      ownerUid: 'owner',
      workspace: workspace(),
    })).toEqual(revision)
    await expect(store.checkpoint({
      message: 'feat(content): replace GitHub workspace',
      ownerUid: 'owner',
      workspace: workspace('2026-08-18T14:00:00.000Z'),
    })).rejects.toThrow('already exists')
  })

  it('rejects a stale Campaign subtree without blocking unrelated repository commits', async () => {
    const store = new GitHubWorkspaceStore({ client: new FakeGitHubGitClient(), repository: 'YunYouJun/studio-content' })
    const first = await store.checkpoint({ message: 'feat(content): add workspace', ownerUid: 'owner', workspace: workspace() })
    await store.checkpoint({
      expectedContentRef: first.contentRef,
      message: 'feat(content): update workspace',
      ownerUid: 'owner',
      workspace: workspace('2026-08-18T13:00:00.000Z'),
    })

    await expect(store.checkpoint({
      expectedContentRef: first.contentRef,
      message: 'feat(content): stale update',
      ownerUid: 'owner',
      workspace: workspace('2026-08-18T14:00:00.000Z'),
    })).rejects.toThrow('another GitHub session')
  })
})
