import type {
  CampaignContentRef,
  CampaignWorkspaceFiles,
  CampaignWorkspaceRevision,
} from '@yunyoujun/studio-core'
import type { Buffer } from 'node:buffer'
import type {
  CampaignWorkspaceCheckpoint,
  CampaignWorkspaceStore,
  GitSyncResult,
  GitSyncStatus,
} from './campaign-workspace-store'
import { execFile } from 'node:child_process'
import { access, mkdir, readFile, realpath, rename, rm, stat, writeFile } from 'node:fs/promises'
import { dirname, join, relative, resolve, sep } from 'node:path'
import process from 'node:process'
import { promisify } from 'node:util'
import {
  createStudioContentRepositoryFiles,
  decodeCampaignWorkspace,
  encodeCampaignWorkspace,
  getCampaignWorkspacePath,
} from '@yunyoujun/studio-core'
import { createError } from 'h3'

const execFileAsync = promisify(execFile)
const BRANCH_PATTERN = /^[A-Za-z\d][\w./-]{0,159}$/u

interface LocalGitWorkspaceOptions {
  branch?: string
  remote?: string
  repositoryPath: string
}

interface GitResult {
  stderr: string
  stdout: string
}

function gitError(statusMessage: string, cause?: unknown): never {
  throw createError({ cause, statusCode: 409, statusMessage })
}

async function pathExists(path: string): Promise<boolean> {
  try {
    await access(path)
    return true
  }
  catch {
    return false
  }
}

function assertInside(root: string, candidate: string): void {
  const pathFromRoot = relative(root, candidate)
  if (pathFromRoot === '..' || pathFromRoot.startsWith(`..${sep}`))
    throw createError({ statusCode: 400, statusMessage: 'Campaign workspace path escapes the authorized Git repository' })
}

function decodeGitOutput(result: { stderr: string | Buffer, stdout: string | Buffer }): GitResult {
  return {
    stderr: String(result.stderr).trim(),
    stdout: String(result.stdout).trim(),
  }
}

export class LocalGitWorkspaceStore implements CampaignWorkspaceStore {
  readonly branch: string
  readonly remote: string
  readonly repositoryPath: string
  private initializedRoot?: string

  constructor(options: LocalGitWorkspaceOptions) {
    this.branch = options.branch ?? 'main'
    this.remote = options.remote ?? 'origin'
    this.repositoryPath = resolve(options.repositoryPath)
    if (!BRANCH_PATTERN.test(this.branch))
      throw new TypeError('Git branch is invalid')
  }

  async checkpoint(input: CampaignWorkspaceCheckpoint): Promise<CampaignWorkspaceRevision> {
    const root = await this.ensureRepository()
    const campaignPath = getCampaignWorkspacePath(input.workspace.campaignId)
    const headCommitSha = await this.tryGit(['rev-parse', 'HEAD'])
    const repositoryFiles = await this.getMissingRepositoryFiles(headCommitSha)
    const repositoryPaths = Object.keys(repositoryFiles)
    const dirty = await this.git(['status', '--porcelain', '--', campaignPath, ...repositoryPaths])
    if (dirty.stdout)
      gitError('Campaign workspace has uncommitted Git changes')

    if (input.expectedContentRef?.branch !== undefined && input.expectedContentRef.branch !== this.branch)
      throw createError({ statusCode: 400, statusMessage: 'Expected Campaign content reference uses another Git branch' })
    const currentTreeSha = headCommitSha
      ? await this.tryGit(['rev-parse', `${headCommitSha}:${campaignPath}`])
      : undefined
    if (input.expectedContentRef) {
      if (currentTreeSha !== input.expectedContentRef.treeSha)
        gitError('Campaign workspace changed in another Git session')
    }
    else if (headCommitSha && currentTreeSha) {
      const current = await this.read(input.ownerUid, {
        branch: this.branch,
        commitSha: headCommitSha,
        path: campaignPath,
        provider: 'git',
        repository: 'local',
        treeSha: currentTreeSha,
      })
      if (JSON.stringify(encodeCampaignWorkspace(current.workspace)) !== JSON.stringify(encodeCampaignWorkspace(input.workspace)))
        gitError('Campaign workspace already exists with different content')
      if (!repositoryPaths.length)
        return current
    }

    const files = encodeCampaignWorkspace(input.workspace)
    await this.writeRepositoryFiles(root, repositoryFiles)
    await this.writeWorkspaceFiles(root, campaignPath, files)
    await this.git(['add', '-A', '--', campaignPath, ...repositoryPaths])
    const staged = await this.git(['diff', '--cached', '--name-only', '--', campaignPath, ...repositoryPaths])
    if (!staged.stdout) {
      return input.expectedContentRef
        ? this.read(input.ownerUid, input.expectedContentRef)
        : this.readHead(input.ownerUid, input.workspace.campaignId)
    }

    await this.git([
      '-c',
      'user.name=YunYouJun Studio',
      '-c',
      'user.email=studio@local',
      'commit',
      '--no-gpg-sign',
      '-m',
      input.message,
      '--',
      campaignPath,
      ...repositoryPaths,
    ])
    const commitSha = (await this.git(['rev-parse', 'HEAD'])).stdout
    const treeSha = (await this.git(['rev-parse', `${commitSha}:${campaignPath}`])).stdout
    const contentRef: CampaignContentRef = {
      branch: this.branch,
      commitSha,
      path: campaignPath,
      provider: 'git',
      repository: 'local',
      treeSha,
    }
    return { contentRef, workspace: input.workspace }
  }

  async read(_ownerUid: string, contentRef: CampaignContentRef): Promise<CampaignWorkspaceRevision> {
    await this.ensureRepository()
    if (contentRef.branch !== this.branch)
      throw createError({ statusCode: 400, statusMessage: 'Campaign content reference uses another Git branch' })
    const expectedPath = getCampaignWorkspacePath(contentRef.path.split('/').at(-1) ?? '')
    if (contentRef.path !== expectedPath)
      throw createError({ statusCode: 400, statusMessage: 'Campaign Git content path is invalid' })
    const files = await this.readFilesAtRevision(contentRef.commitSha, contentRef.path)
    const workspace = decodeCampaignWorkspace(files, workspaceIdFromPath(contentRef.path))
    const treeSha = (await this.git(['rev-parse', `${contentRef.commitSha}:${contentRef.path}`])).stdout
    if (treeSha !== contentRef.treeSha)
      gitError('Campaign Git tree hash does not match its control record')
    return { contentRef, workspace }
  }

  async readHead(ownerUid: string, campaignId: string): Promise<CampaignWorkspaceRevision> {
    await this.ensureRepository()
    const commitSha = (await this.git(['rev-parse', 'HEAD'])).stdout
    const path = getCampaignWorkspacePath(campaignId)
    const treeSha = (await this.git(['rev-parse', `${commitSha}:${path}`])).stdout
    return this.read(ownerUid, {
      branch: this.branch,
      commitSha,
      path,
      provider: 'git',
      repository: 'local',
      treeSha,
    })
  }

  async getSyncStatus(options: { fetch?: boolean } = {}): Promise<GitSyncStatus> {
    await this.ensureRepository()
    const connected = Boolean(await this.tryGit(['remote', 'get-url', this.remote]))
    let remoteAvailable = connected
    if (connected && options.fetch) {
      try {
        await this.git(['fetch', '--prune', this.remote])
      }
      catch {
        remoteAvailable = false
      }
    }
    const headCommitSha = await this.tryGit(['rev-parse', 'HEAD'])
    const remoteCommitSha = connected ? await this.tryGit(['rev-parse', `${this.remote}/${this.branch}`]) : undefined
    const clean = !(await this.git(['status', '--porcelain'])).stdout
    let ahead = 0
    let behind = 0
    if (headCommitSha && remoteCommitSha) {
      const counts = (await this.git(['rev-list', '--left-right', '--count', `HEAD...${this.remote}/${this.branch}`])).stdout.split(/\s+/u).map(Number)
      ahead = counts[0] ?? 0
      behind = counts[1] ?? 0
    }
    const diverged = ahead > 0 && behind > 0
    return {
      ahead,
      behind,
      branch: this.branch,
      canAutoPull: remoteAvailable && clean && ahead === 0 && behind > 0,
      clean,
      connected,
      diverged,
      ...(headCommitSha ? { headCommitSha } : {}),
      ...(remoteCommitSha ? { remoteCommitSha } : {}),
      remoteAvailable,
      repository: this.repositoryPath,
    }
  }

  async pullSafely(): Promise<GitSyncResult> {
    const before = await this.getSyncStatus({ fetch: true })
    if (!before.connected)
      return { action: 'no_remote', status: before }
    if (!before.remoteAvailable)
      return { action: 'remote_unavailable', status: before }
    if (!before.behind)
      return { action: 'up_to_date', status: before }
    if (!before.canAutoPull)
      return { action: 'user_action_required', status: before }
    await this.git(['merge', '--ff-only', `${this.remote}/${this.branch}`])
    return { action: 'fast_forwarded', status: await this.getSyncStatus() }
  }

  async push(): Promise<GitSyncStatus> {
    const before = await this.getSyncStatus({ fetch: true })
    if (!before.connected)
      gitError('Git repository has no configured remote')
    if (!before.remoteAvailable)
      gitError('Git remote is unavailable')
    if (before.behind || before.diverged)
      gitError('Git remote has changes that must be pulled before push')
    await this.git(['push', this.remote, `HEAD:${this.branch}`])
    return this.getSyncStatus({ fetch: true })
  }

  private async ensureRepository(): Promise<string> {
    if (this.initializedRoot)
      return this.initializedRoot
    await mkdir(this.repositoryPath, { recursive: true })
    if (!await pathExists(join(this.repositoryPath, '.git')))
      await this.git(['init', '-b', this.branch])
    const root = await realpath(this.repositoryPath)
    const gitRoot = resolve((await this.git(['rev-parse', '--show-toplevel'])).stdout)
    if (gitRoot !== root)
      throw createError({ statusCode: 400, statusMessage: 'Authorized path must be a Git repository root' })
    const currentBranch = (await this.git(['symbolic-ref', '--short', 'HEAD'])).stdout
    if (currentBranch !== this.branch)
      throw createError({ statusCode: 409, statusMessage: `Authorized Git repository must be checked out on ${this.branch}` })
    this.initializedRoot = root
    return root
  }

  private async git(args: string[]): Promise<GitResult> {
    try {
      return decodeGitOutput(await execFileAsync('git', ['-C', this.repositoryPath, ...args], {
        encoding: 'utf8',
        maxBuffer: 8 * 1024 * 1024,
      }))
    }
    catch (cause) {
      const detail = cause && typeof cause === 'object' && 'stderr' in cause ? String(cause.stderr).trim() : ''
      throw createError({ cause, statusCode: 409, statusMessage: detail || 'Git operation failed' })
    }
  }

  private async readFilesAtRevision(commitSha: string, campaignPath: string): Promise<CampaignWorkspaceFiles> {
    const listing = await this.git(['ls-tree', '-r', '--name-only', commitSha, '--', campaignPath])
    if (!listing.stdout)
      throw createError({ statusCode: 404, statusMessage: 'Campaign workspace was not found in Git' })
    const paths = listing.stdout.split('\n').filter(Boolean)
    const entries = await Promise.all(paths.map(async path => (
      [path, await this.gitRaw(['show', `${commitSha}:${path}`])] as const
    )))
    return Object.fromEntries(entries)
  }

  private async gitRaw(args: string[]): Promise<string> {
    try {
      const result = await execFileAsync('git', ['-C', this.repositoryPath, ...args], {
        encoding: 'utf8',
        maxBuffer: 8 * 1024 * 1024,
      })
      return String(result.stdout)
    }
    catch (cause) {
      const detail = cause && typeof cause === 'object' && 'stderr' in cause ? String(cause.stderr).trim() : ''
      throw createError({ cause, statusCode: 409, statusMessage: detail || 'Git operation failed' })
    }
  }

  private async tryGit(args: string[]): Promise<string | undefined> {
    try {
      return (await this.git(args)).stdout || undefined
    }
    catch {
      return undefined
    }
  }

  private async getMissingRepositoryFiles(headCommitSha: string | undefined): Promise<CampaignWorkspaceFiles> {
    const expected = createStudioContentRepositoryFiles()
    if (!headCommitSha)
      return expected
    const missing: CampaignWorkspaceFiles = {}
    for (const [path, content] of Object.entries(expected)) {
      const committed = await this.tryGit(['show', `${headCommitSha}:${path}`])
      if (committed === undefined)
        missing[path] = content
      else if (`${committed}\n` !== content)
        gitError(`Git content repository marker is incompatible: ${path}`)
    }
    return missing
  }

  private async writeRepositoryFiles(root: string, files: CampaignWorkspaceFiles): Promise<void> {
    for (const [path, content] of Object.entries(files)) {
      const target = resolve(root, path)
      assertInside(root, target)
      if (await pathExists(target)) {
        if (await readFile(target, 'utf8') !== content)
          gitError(`Git content repository file already exists with different content: ${path}`)
        continue
      }
      const temporary = `${target}.studio-tmp-${process.pid}`
      await writeFile(temporary, content, { encoding: 'utf8', mode: 0o600 })
      await rename(temporary, target)
    }
  }

  private async writeWorkspaceFiles(root: string, campaignPath: string, files: CampaignWorkspaceFiles): Promise<void> {
    const expectedPaths = new Set(Object.keys(files))
    const tracked = (await this.git(['ls-files', '--', campaignPath])).stdout.split('\n').filter(Boolean)
    for (const path of tracked) {
      if (expectedPaths.has(path))
        continue
      const target = resolve(root, path)
      assertInside(root, target)
      await rm(target, { force: true })
    }
    for (const [path, content] of Object.entries(files)) {
      const target = resolve(root, path)
      assertInside(root, target)
      const targetDirectory = dirname(target)
      await mkdir(targetDirectory, { recursive: true })
      const realDirectory = await realpath(targetDirectory)
      assertInside(root, realDirectory)
      const temporary = `${target}.studio-tmp-${process.pid}`
      await writeFile(temporary, content, { encoding: 'utf8', mode: 0o600 })
      await rename(temporary, target)
      const targetStat = await stat(target)
      if (!targetStat.isFile())
        throw createError({ statusCode: 400, statusMessage: 'Campaign workspace target must be a regular file' })
    }
  }
}

function workspaceIdFromPath(path: string): string {
  return path.split('/').at(-1) ?? ''
}
