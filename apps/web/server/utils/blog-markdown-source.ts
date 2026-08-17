import type { BlogMarkdownImport, BlogMarkdownImportRequest } from '../../shared/blog-markdown-source'
import { createHash } from 'node:crypto'
import { createError } from 'h3'

const ALLOWED_BLOG_PATH = /^pages\/(?:_drafts|posts)\/[\w./-]+\.md$/u
const MAX_SOURCE_BYTES = 120_000

interface FrontmatterResult {
  body: string
  values: Record<string, string | string[]>
}

interface GithubCommitResponse {
  sha?: string
}

function cleanScalar(value: string): string {
  const trimmed = value.trim()
  if ((trimmed.startsWith('"') && trimmed.endsWith('"')) || (trimmed.startsWith('\'') && trimmed.endsWith('\'')))
    return trimmed.slice(1, -1)
  return trimmed
}

export function parseBlogFrontmatter(markdown: string): FrontmatterResult {
  const normalized = markdown.replace(/\r\n?/gu, '\n')
  if (!normalized.startsWith('---\n'))
    return { body: normalized.trim(), values: {} }

  const closingIndex = normalized.indexOf('\n---\n', 4)
  if (closingIndex === -1)
    return { body: normalized.trim(), values: {} }

  const values: Record<string, string | string[]> = {}
  const lines = normalized.slice(4, closingIndex).split('\n')
  let listKey = ''

  for (const line of lines) {
    const trimmedLine = line.trimStart()
    if (trimmedLine.startsWith('- ') && listKey) {
      const current = values[listKey]
      values[listKey] = [...(Array.isArray(current) ? current : []), cleanScalar(trimmedLine.slice(2))]
      continue
    }

    const colonIndex = line.indexOf(':')
    const key = colonIndex === -1 ? '' : line.slice(0, colonIndex)
    if (!/^[\w-]+$/u.test(key)) {
      listKey = ''
      continue
    }

    const rawValue = line.slice(colonIndex + 1).trimStart()
    if (!rawValue) {
      values[key] = []
      listKey = key
      continue
    }

    listKey = ''
    values[key] = cleanScalar(rawValue)
  }

  return {
    body: normalized.slice(closingIndex + 5).replace(/<!--\s*more\s*-->/giu, '').trim(),
    values,
  }
}

function frontmatterString(values: FrontmatterResult['values'], key: string): string {
  const value = values[key]
  return typeof value === 'string' ? value : ''
}

function frontmatterList(values: FrontmatterResult['values'], key: string): string[] {
  const value = values[key]
  if (Array.isArray(value))
    return value
  if (typeof value !== 'string' || !value)
    return []
  if (value.startsWith('[') && value.endsWith(']'))
    return value.slice(1, -1).split(',').map(cleanScalar).filter(Boolean)
  return [value]
}

function markdownToSummary(markdown: string): string {
  const paragraph = markdown
    .replace(/```[\s\S]*?```/gu, '')
    .replace(/<!--([\s\S]*?)-->/gu, '')
    .split(/\n\s*\n/gu)
    .map(value => value.replace(/^#{1,6}\s+/u, '').replace(/^[-*>]\s+/gmu, '').trim())
    .find(value => value && !value.startsWith('![')) ?? ''

  return paragraph
    .replace(/!\[([^\]]*)\]\([^)]*\)/gu, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/gu, '$1')
    .replace(/[*_`~<>]/gu, '')
    .replace(/\s+/gu, ' ')
    .slice(0, 600)
}

export function createCloudStackEditorUrl(origin: string, source: Pick<BlogMarkdownImportRequest, 'path' | 'repository'>): string {
  const url = new URL(origin)
  url.searchParams.set('repository', source.repository)
  url.searchParams.set('path', source.path)
  return url.toString()
}

function assertAllowedSource(input: BlogMarkdownImportRequest): void {
  if (!ALLOWED_BLOG_PATH.test(input.path) || input.path.includes('..') || input.path.includes('\\')) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Blog Markdown must be inside pages/_drafts or pages/posts',
    })
  }
}

function githubHeaders(token?: string): HeadersInit {
  return {
    'accept': 'application/vnd.github+json',
    'user-agent': 'YunYouJun-Studio',
    'x-github-api-version': '2022-11-28',
    ...(token ? { authorization: `Bearer ${token}` } : {}),
  }
}

async function fetchGithub(fetch: typeof globalThis.fetch, url: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(url, {
      ...init,
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    })
  }
  catch {
    throw createError({ statusCode: 502, statusMessage: 'GitHub did not respond while reading the blog source' })
  }
}

async function resolveGithubRevision(
  fetch: typeof globalThis.fetch,
  input: BlogMarkdownImportRequest,
  githubToken?: string,
): Promise<string> {
  if (githubToken) {
    const apiResponse = await fetchGithub(
      fetch,
      `https://api.github.com/repos/${input.repository}/commits/${encodeURIComponent(input.branch)}`,
      { headers: githubHeaders(githubToken) },
    )
    if (apiResponse.ok) {
      const commit = await apiResponse.json() as GithubCommitResponse
      if (commit.sha && /^[a-f\d]{40}$/iu.test(commit.sha))
        return commit.sha
    }
  }

  const atomResponse = await fetchGithub(
    fetch,
    `https://github.com/${input.repository}/commits/${encodeURIComponent(input.branch)}.atom`,
    { headers: { 'accept': 'application/atom+xml', 'user-agent': 'YunYouJun-Studio' } },
  )
  if (!atomResponse.ok)
    throw createError({ statusCode: atomResponse.status === 404 ? 404 : 502, statusMessage: 'Unable to resolve the blog branch revision' })

  const atom = await atomResponse.text()
  const marker = 'Grit::Commit/'
  const markerIndex = atom.indexOf(marker)
  const revision = markerIndex === -1 ? '' : atom.slice(markerIndex + marker.length, markerIndex + marker.length + 40)
  if (!/^[a-f\d]{40}$/iu.test(revision))
    throw createError({ statusCode: 502, statusMessage: 'GitHub returned an invalid blog revision' })
  return revision
}

export async function readBlogMarkdownSource(input: BlogMarkdownImportRequest, options: {
  cloudStackOrigin: string
  fetch?: typeof globalThis.fetch
  githubToken?: string
}): Promise<BlogMarkdownImport> {
  assertAllowedSource(input)
  const fetch = options.fetch ?? globalThis.fetch.bind(globalThis)
  const revision = await resolveGithubRevision(fetch, input, options.githubToken)

  const encodedPath = input.path.split('/').map(encodeURIComponent).join('/')
  const rawResponse = await fetchGithub(
    fetch,
    `https://raw.githubusercontent.com/${input.repository}/${revision}/${encodedPath}`,
  )
  if (!rawResponse.ok)
    throw createError({ statusCode: rawResponse.status === 404 ? 404 : 502, statusMessage: 'Blog Markdown source was not found' })

  const markdown = await rawResponse.text()
  if (new TextEncoder().encode(markdown).byteLength > MAX_SOURCE_BYTES)
    throw createError({ statusCode: 413, statusMessage: 'Blog Markdown source is too large for a publication pack' })

  const parsed = parseBlogFrontmatter(markdown)
  if (!parsed.body)
    throw createError({ statusCode: 422, statusMessage: 'Blog Markdown source has no article body' })

  const title = frontmatterString(parsed.values, 'title') || input.path.split('/').at(-1)!.replace(/\.md$/u, '')
  const summary = (frontmatterString(parsed.values, 'description') || frontmatterString(parsed.values, 'excerpt') || markdownToSummary(parsed.body)).slice(0, 600)
  const warnings = [
    ...(parsed.body.includes(':::') ? ['正文包含 Valaxy/VitePress 容器，复制到公众号前需要检查降级效果。'] : []),
    ...(/!\[[^\]]*\]\((?!https?:\/\/)[^)]+\)/u.test(parsed.body) ? ['正文包含相对图片路径，公众号预览可能无法加载。'] : []),
  ]

  return {
    artifactRef: `https://github.com/${input.repository}/blob/${revision}/${input.path}`,
    body: parsed.body,
    editorUrl: createCloudStackEditorUrl(options.cloudStackOrigin, input),
    source: {
      branch: input.branch,
      contentHash: createHash('sha256').update(markdown).digest('hex'),
      path: input.path,
      provider: 'github',
      repository: input.repository,
      revision,
    },
    summary: summary || `公众号正文来自 ${input.path}`,
    tags: frontmatterList(parsed.values, 'tags').map(tag => tag.slice(0, 80)).slice(0, 20),
    title: title.slice(0, 240),
    warnings,
  }
}
