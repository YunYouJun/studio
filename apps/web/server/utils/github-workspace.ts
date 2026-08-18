import type {
  CampaignContentRef,
  CampaignWorkspaceFiles,
  CampaignWorkspaceRevision,
} from '@yunyoujun/studio-core'
import type { CampaignWorkspaceCheckpoint, CampaignWorkspaceStore } from './campaign-workspace-store'
import type { GitHubGitClient, GitHubTree, GitHubTreeEntry } from './github-app-client'
import {
  createStudioContentRepositoryFiles,
  decodeCampaignWorkspace,
  encodeCampaignWorkspace,
  getCampaignWorkspacePath,
} from '@yunyoujun/studio-core'
import { createError } from 'h3'

interface GitHubWorkspaceOptions {
  branch?: string
  client: GitHubGitClient
  repository: string
}

function treeEntry(tree: GitHubTree, path: string, type: GitHubTreeEntry['type']): GitHubTreeEntry | undefined {
  return tree.tree.find(entry => entry.path === path && entry.type === type)
}

function assertCompleteTree(tree: GitHubTree): void {
  if (tree.truncated)
    throw createError({ statusCode: 409, statusMessage: 'GitHub content tree is too large to checkpoint safely' })
}

export class GitHubWorkspaceStore implements CampaignWorkspaceStore {
  readonly branch: string
  readonly repository: string
  private readonly client: GitHubGitClient
  private headSnapshotPromise?: Promise<{ commitSha: string, tree: GitHubTree }>

  constructor(options: GitHubWorkspaceOptions) {
    this.branch = options.branch ?? 'main'
    this.client = options.client
    this.repository = options.repository
  }

  async checkpoint(input: CampaignWorkspaceCheckpoint): Promise<CampaignWorkspaceRevision> {
    const campaignPath = getCampaignWorkspacePath(input.workspace.campaignId)
    if (input.expectedContentRef && (
      input.expectedContentRef.repository !== this.repository
      || input.expectedContentRef.branch !== this.branch
      || input.expectedContentRef.path !== campaignPath
    )) {
      throw createError({ statusCode: 400, statusMessage: 'Expected Campaign content reference does not match this GitHub workspace' })
    }
    const headCommitSha = await this.getHeadCommitSha()
    if (!headCommitSha && input.expectedContentRef)
      throw createError({ statusCode: 409, statusMessage: 'GitHub content branch no longer exists' })
    const headCommit = headCommitSha
      ? await this.client.getCommit(this.repository, headCommitSha)
      : undefined
    const headTree = headCommit
      ? await this.client.getTree(this.repository, headCommit.tree.sha, true)
      : { sha: '', tree: [] }
    assertCompleteTree(headTree)
    const currentCampaignTree = treeEntry(headTree, campaignPath, 'tree')
    if (input.expectedContentRef && currentCampaignTree?.sha !== input.expectedContentRef.treeSha)
      throw createError({ statusCode: 409, statusMessage: 'Campaign workspace changed in another GitHub session' })
    if (!input.expectedContentRef && headCommitSha && currentCampaignTree?.sha) {
      const current = await this.read(input.ownerUid, {
        branch: this.branch,
        commitSha: headCommitSha,
        path: campaignPath,
        provider: 'git',
        repository: this.repository,
        treeSha: currentCampaignTree.sha,
      })
      if (JSON.stringify(encodeCampaignWorkspace(current.workspace)) !== JSON.stringify(encodeCampaignWorkspace(input.workspace)))
        throw createError({ statusCode: 409, statusMessage: 'Campaign workspace already exists with different content' })
      return current
    }

    const files = {
      ...await this.getMissingRepositoryFiles(headTree),
      ...encodeCampaignWorkspace(input.workspace),
    }
    const blobs = await Promise.all(Object.entries(files).map(async ([path, content]) => ({
      mode: '100644',
      path,
      sha: await this.client.createBlob(this.repository, content),
      type: 'blob' as const,
    })))
    const filePaths = new Set(Object.keys(files))
    const deletions = headTree.tree
      .filter(entry => entry.type === 'blob' && entry.path.startsWith(`${campaignPath}/`) && !filePaths.has(entry.path))
      .map(entry => ({ mode: entry.mode || '100644', path: entry.path, sha: null, type: 'blob' as const }))
    const tree = await this.client.createTree(this.repository, {
      ...(headCommit ? { baseTree: headCommit.tree.sha } : {}),
      entries: [...blobs, ...deletions],
    })
    const commit = await this.client.createCommit(this.repository, {
      message: input.message,
      parents: headCommitSha ? [headCommitSha] : [],
      tree: tree.sha,
    })
    if (headCommitSha)
      await this.client.updateRef(this.repository, this.branch, commit.sha)
    else
      await this.client.createRef(this.repository, this.branch, commit.sha)
    this.headSnapshotPromise = undefined
    const committedTree = await this.client.getTree(this.repository, commit.tree.sha, true)
    assertCompleteTree(committedTree)
    const campaignTree = treeEntry(committedTree, campaignPath, 'tree')
    if (!campaignTree?.sha)
      throw createError({ statusCode: 502, statusMessage: 'GitHub checkpoint did not create a Campaign tree' })
    const contentRef: CampaignContentRef = {
      branch: this.branch,
      commitSha: commit.sha,
      path: campaignPath,
      provider: 'git',
      repository: this.repository,
      treeSha: campaignTree.sha,
    }
    return { contentRef, workspace: input.workspace }
  }

  async read(_ownerUid: string, contentRef: CampaignContentRef): Promise<CampaignWorkspaceRevision> {
    if (contentRef.repository !== this.repository || contentRef.branch !== this.branch)
      throw createError({ statusCode: 400, statusMessage: 'Campaign content reference does not match the connected GitHub repository' })
    const commit = await this.client.getCommit(this.repository, contentRef.commitSha)
    const tree = await this.client.getTree(this.repository, commit.tree.sha, true)
    assertCompleteTree(tree)
    return this.readTreeRevision(contentRef, tree)
  }

  async readHead(_ownerUid: string, campaignId: string): Promise<CampaignWorkspaceRevision> {
    const { commitSha, tree } = await this.getHeadSnapshot()
    const path = getCampaignWorkspacePath(campaignId)
    const campaignTree = treeEntry(tree, path, 'tree')
    if (!campaignTree?.sha)
      throw createError({ statusCode: 404, statusMessage: 'Campaign workspace was not found at the GitHub branch head' })
    return this.readTreeRevision({
      branch: this.branch,
      commitSha,
      path,
      provider: 'git',
      repository: this.repository,
      treeSha: campaignTree.sha,
    }, tree)
  }

  private async readTreeRevision(contentRef: CampaignContentRef, tree: GitHubTree): Promise<CampaignWorkspaceRevision> {
    const campaignTree = treeEntry(tree, contentRef.path, 'tree')
    if (!campaignTree || campaignTree.sha !== contentRef.treeSha)
      throw createError({ statusCode: 409, statusMessage: 'Campaign GitHub tree hash does not match its control record' })
    const blobEntries = tree.tree.filter(entry => entry.type === 'blob' && entry.path.startsWith(`${contentRef.path}/`))
    const files = Object.fromEntries(await Promise.all(blobEntries.map(async entry => (
      [entry.path, await this.client.getBlob(this.repository, entry.sha!)] as const
    )))) as CampaignWorkspaceFiles
    const campaignId = contentRef.path.split('/').at(-1) ?? ''
    return { contentRef, workspace: decodeCampaignWorkspace(files, campaignId) }
  }

  private async getMissingRepositoryFiles(headTree: GitHubTree): Promise<CampaignWorkspaceFiles> {
    const missing: CampaignWorkspaceFiles = {}
    for (const [path, content] of Object.entries(createStudioContentRepositoryFiles())) {
      const current = treeEntry(headTree, path, 'blob')
      if (!current?.sha) {
        missing[path] = content
        continue
      }
      if (await this.client.getBlob(this.repository, current.sha) !== content)
        throw createError({ statusCode: 409, statusMessage: `Git content repository marker is incompatible: ${path}` })
    }
    return missing
  }

  private async getHeadCommitSha(): Promise<string | undefined> {
    try {
      return await this.client.getRef(this.repository, this.branch)
    }
    catch (cause) {
      if (cause && typeof cause === 'object' && 'statusCode' in cause && cause.statusCode === 404)
        return undefined
      throw cause
    }
  }

  private getHeadSnapshot(): Promise<{ commitSha: string, tree: GitHubTree }> {
    this.headSnapshotPromise ??= (async () => {
      const commitSha = await this.client.getRef(this.repository, this.branch)
      const commit = await this.client.getCommit(this.repository, commitSha)
      const tree = await this.client.getTree(this.repository, commit.tree.sha, true)
      assertCompleteTree(tree)
      return { commitSha, tree }
    })()
    return this.headSnapshotPromise
  }
}
