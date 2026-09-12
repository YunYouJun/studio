import { Buffer } from 'node:buffer'
import { createSign } from 'node:crypto'
import { createError } from 'h3'

interface GitHubAppClientOptions {
  appId: string
  baseUrl?: string
  fetch?: typeof globalThis.fetch
  installationId: string
  privateKey: string
}

interface InstallationTokenResponse {
  expires_at: string
  token: string
}

interface GitHubErrorResponse {
  message?: string
}

export interface GitHubCommit {
  sha: string
  tree: { sha: string }
}

export interface GitHubTreeEntry {
  mode: string
  path: string
  sha: string | null
  type: 'blob' | 'commit' | 'tree'
}

export interface GitHubTree {
  sha: string
  tree: GitHubTreeEntry[]
  truncated?: boolean
}

export interface GitHubGitClient {
  createBlob: (repository: string, content: string) => Promise<string>
  createCommit: (repository: string, input: { message: string, parents: string[], tree: string }) => Promise<GitHubCommit>
  createRef: (repository: string, branch: string, sha: string) => Promise<void>
  createTree: (repository: string, input: { baseTree?: string, entries: Array<Omit<GitHubTreeEntry, 'type'> & { type: 'blob' }> }) => Promise<GitHubTree>
  getBlob: (repository: string, sha: string) => Promise<string>
  getCommit: (repository: string, sha: string) => Promise<GitHubCommit>
  getRef: (repository: string, branch: string) => Promise<string>
  getTree: (repository: string, sha: string, recursive?: boolean) => Promise<GitHubTree>
  updateRef: (repository: string, branch: string, sha: string) => Promise<void>
}

function base64Url(value: string | Buffer): string {
  return Buffer.from(value).toString('base64url')
}

function repositoryPath(repository: string): string {
  if (!/^[\w.-]+\/[\w.-]+$/u.test(repository))
    throw new TypeError('GitHub repository must use owner/name format')
  return repository.split('/').map(encodeURIComponent).join('/')
}

function branchPath(branch: string): string {
  if (!branch || /[\p{Cc}\s~^:?*[\\]/u.test(branch) || branch.includes('..'))
    throw new TypeError('GitHub branch is invalid')
  return branch.split('/').map(encodeURIComponent).join('/')
}

export function decodeGitHubAppPrivateKey(value: string): string {
  const pkcs8Encoded = value.startsWith('base64-pkcs8:') ? value.slice('base64-pkcs8:'.length) : ''
  if (pkcs8Encoded) {
    const der = Buffer.from(pkcs8Encoded, 'base64')
    if (der.length === 0 || der[0] !== 0x30)
      throw new TypeError('GitHub App PKCS#8 private key payload is invalid')

    const lines = der.toString('base64').match(/.{1,64}/gu) ?? []
    return `-----BEGIN PRIVATE KEY-----\n${lines.join('\n')}\n-----END PRIVATE KEY-----\n`
  }

  const encoded = value.startsWith('base64:') ? value.slice('base64:'.length) : ''
  if (!encoded)
    return value.replace(/\\n/gu, '\n')

  const decoded = Buffer.from(encoded, 'base64').toString('utf8')
  if (!decoded.includes('-----BEGIN ') || !decoded.includes(' PRIVATE KEY-----'))
    throw new TypeError('GitHub App private key base64 payload is invalid')
  return decoded
}

export class GitHubAppClient implements GitHubGitClient {
  private readonly appId: string
  private readonly baseUrl: string
  private readonly fetchImplementation: typeof globalThis.fetch
  private readonly installationId: string
  private readonly privateKey: string
  private installationTokenRequest?: Promise<string>
  private installationToken?: { expiresAt: number, value: string }

  constructor(options: GitHubAppClientOptions) {
    this.appId = options.appId
    this.baseUrl = options.baseUrl ?? 'https://api.github.com'
    this.fetchImplementation = options.fetch ?? globalThis.fetch
    this.installationId = options.installationId
    this.privateKey = decodeGitHubAppPrivateKey(options.privateKey)
  }

  async createBlob(repository: string, content: string): Promise<string> {
    const response = await this.request<{ sha: string }>(`/repos/${repositoryPath(repository)}/git/blobs`, {
      body: { content: Buffer.from(content).toString('base64'), encoding: 'base64' },
      method: 'POST',
    })
    return response.sha
  }

  async createCommit(repository: string, input: { message: string, parents: string[], tree: string }): Promise<GitHubCommit> {
    return this.request(`/repos/${repositoryPath(repository)}/git/commits`, {
      body: input,
      method: 'POST',
    })
  }

  async createRef(repository: string, branch: string, sha: string): Promise<void> {
    await this.request(`/repos/${repositoryPath(repository)}/git/refs`, {
      body: { ref: `refs/heads/${branchPath(branch)}`, sha },
      method: 'POST',
    })
  }

  async createTree(repository: string, input: { baseTree?: string, entries: Array<Omit<GitHubTreeEntry, 'type'> & { type: 'blob' }> }): Promise<GitHubTree> {
    return this.request(`/repos/${repositoryPath(repository)}/git/trees`, {
      body: { ...(input.baseTree ? { base_tree: input.baseTree } : {}), tree: input.entries },
      method: 'POST',
    })
  }

  async getBlob(repository: string, sha: string): Promise<string> {
    const response = await this.request<{ content: string, encoding: 'base64' }>(`/repos/${repositoryPath(repository)}/git/blobs/${encodeURIComponent(sha)}`)
    if (response.encoding !== 'base64')
      throw createError({ statusCode: 502, statusMessage: 'GitHub returned an unsupported blob encoding' })
    return Buffer.from(response.content.replace(/\s/gu, ''), 'base64').toString('utf8')
  }

  async getCommit(repository: string, sha: string): Promise<GitHubCommit> {
    return this.request(`/repos/${repositoryPath(repository)}/git/commits/${encodeURIComponent(sha)}`)
  }

  async getRef(repository: string, branch: string): Promise<string> {
    const response = await this.request<{ object: { sha: string } }>(`/repos/${repositoryPath(repository)}/git/ref/heads/${branchPath(branch)}`)
    return response.object.sha
  }

  async getTree(repository: string, sha: string, recursive = false): Promise<GitHubTree> {
    const query = recursive ? '?recursive=1' : ''
    return this.request(`/repos/${repositoryPath(repository)}/git/trees/${encodeURIComponent(sha)}${query}`)
  }

  async updateRef(repository: string, branch: string, sha: string): Promise<void> {
    await this.request(`/repos/${repositoryPath(repository)}/git/refs/heads/${branchPath(branch)}`, {
      body: { force: false, sha },
      method: 'PATCH',
    })
  }

  private createAppJwt(): string {
    const now = Math.floor(Date.now() / 1000)
    const header = base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
    const payload = base64Url(JSON.stringify({ exp: now + 9 * 60, iat: now - 60, iss: this.appId }))
    const unsigned = `${header}.${payload}`
    const signer = createSign('RSA-SHA256')
    signer.update(unsigned)
    return `${unsigned}.${base64Url(signer.sign(this.privateKey))}`
  }

  private async getInstallationToken(): Promise<string> {
    if (this.installationToken && this.installationToken.expiresAt > Date.now() + 60_000)
      return this.installationToken.value
    this.installationTokenRequest ??= this.createInstallationToken().finally(() => {
      this.installationTokenRequest = undefined
    })
    return this.installationTokenRequest
  }

  private async createInstallationToken(): Promise<string> {
    const response = await this.fetchImplementation(`${this.baseUrl}/app/installations/${encodeURIComponent(this.installationId)}/access_tokens`, {
      body: '{}',
      headers: {
        'accept': 'application/vnd.github+json',
        'authorization': `Bearer ${this.createAppJwt()}`,
        'content-type': 'application/json',
        'x-github-api-version': '2022-11-28',
      },
      method: 'POST',
      signal: AbortSignal.timeout(10_000),
    })
    const body = await response.json() as InstallationTokenResponse | GitHubErrorResponse
    if (!response.ok || !('token' in body))
      throw createError({ statusCode: 502, statusMessage: 'message' in body ? body.message : 'GitHub App installation token could not be created' })
    this.installationToken = { expiresAt: Date.parse(body.expires_at), value: body.token }
    return body.token
  }

  private async request<T>(path: string, options: { body?: unknown, method?: 'PATCH' | 'POST' } = {}): Promise<T> {
    const token = await this.getInstallationToken()
    const response = await this.fetchImplementation(`${this.baseUrl}${path}`, {
      ...(options.body ? { body: JSON.stringify(options.body) } : {}),
      headers: {
        'accept': 'application/vnd.github+json',
        'authorization': `Bearer ${token}`,
        ...(options.body ? { 'content-type': 'application/json' } : {}),
        'x-github-api-version': '2022-11-28',
      },
      method: options.method ?? 'GET',
      signal: AbortSignal.timeout(10_000),
    })
    const body = await response.json() as T | GitHubErrorResponse
    if (!response.ok) {
      const message = 'message' in (body as GitHubErrorResponse) && (body as GitHubErrorResponse).message
      throw createError({
        statusCode: response.status === 404 ? 404 : (response.status === 409 || response.status === 422 ? 409 : 502),
        statusMessage: message || 'GitHub operation failed',
      })
    }
    return body as T
  }
}
