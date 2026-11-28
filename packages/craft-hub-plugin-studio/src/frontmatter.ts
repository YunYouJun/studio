import type { DocumentPropertyValue } from './types.js'
import { createHash } from 'node:crypto'
import { basename } from 'node:path'

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype'])
const METADATA_KEYS = new Set(['title', 'icon', 'cover', 'summary', 'status', 'tags'])

/** Compute SHA-256 optimistic concurrency revision for raw Markdown content. */
export function computeDocumentRevision(rawContent: string): string {
  return createHash('sha256').update(rawContent, 'utf8').digest('hex')
}

function unquoteYamlString(raw: string): string {
  const trimmed = raw.trim()
  if (trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"')) {
    try {
      const parsed = JSON.parse(trimmed)
      if (typeof parsed === 'string')
        return parsed
    }
    catch {
      return trimmed.slice(1, -1)
    }
  }
  if (trimmed.length >= 2 && trimmed.startsWith('\'') && trimmed.endsWith('\''))
    return trimmed.slice(1, -1).replaceAll('\'\'', '\'')
  return trimmed
}

function parseYamlScalar(raw: string): string | number | boolean {
  const trimmed = raw.trim()
  if (!trimmed)
    return ''
  if ((trimmed.startsWith('"') && trimmed.endsWith('"')) || (trimmed.startsWith('\'') && trimmed.endsWith('\'')))
    return unquoteYamlString(trimmed)
  if (trimmed === 'true')
    return true
  if (trimmed === 'false')
    return false
  if (/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(trimmed)) {
    const num = Number(trimmed)
    if (Number.isFinite(num))
      return num
  }
  return trimmed
}

function parseInlineArray(raw: string): string[] {
  const inner = raw.slice(1, -1).trim()
  if (!inner)
    return []
  const items: string[] = []
  let current = ''
  let quote: '"' | '\'' | undefined
  for (let index = 0; index < inner.length; index++) {
    const ch = inner[index]!
    if (quote) {
      current += ch
      if (ch === quote && inner[index - 1] !== '\\')
        quote = undefined
      continue
    }
    if (ch === '"' || ch === '\'') {
      quote = ch
      current += ch
      continue
    }
    if (ch === ',') {
      const parsed = String(parseYamlScalar(current)).trim()
      if (parsed)
        items.push(parsed)
      current = ''
      continue
    }
    current += ch
  }
  const tail = String(parseYamlScalar(current)).trim()
  if (tail)
    items.push(tail)
  return items
}

function parseSimpleYamlObject(yamlBlock: string): Record<string, unknown> | undefined {
  const result: Record<string, unknown> = {}
  const lines = yamlBlock.split(/\r?\n/)
  let activeListKey: string | undefined

  for (const line of lines) {
    if (!line.trim() || line.trimStart().startsWith('#'))
      continue

    if (activeListKey && /^\s+-\s/.test(line)) {
      const valueText = line.replace(/^\s+-\s*/, '')
      const list = result[activeListKey]
      if (Array.isArray(list))
        list.push(String(parseYamlScalar(valueText)))
      continue
    }

    const colonIndex = line.indexOf(':')
    if (colonIndex <= 0 || /^\s/.test(line))
      return undefined

    const key = line.slice(0, colonIndex).trim()
    if (!key || FORBIDDEN_KEYS.has(key))
      continue

    const rest = line.slice(colonIndex + 1).trim()
    activeListKey = undefined

    if (!rest) {
      const list: string[] = []
      result[key] = list
      activeListKey = key
      continue
    }

    if (rest.startsWith('[') && rest.endsWith(']')) {
      result[key] = parseInlineArray(rest)
      continue
    }

    result[key] = parseYamlScalar(rest)
  }

  return result
}

/** Parse optional YAML frontmatter without altering the Markdown body when absent or invalid. */
export function parseMarkdownDocument(rawContent: string): { frontmatter: Record<string, unknown>, markdown: string } {
  const lines = rawContent.split('\n')
  if (lines[0]?.replace(/\r$/, '') !== '---')
    return { frontmatter: {}, markdown: rawContent }

  let closingIndex = -1
  for (let index = 1; index < lines.length; index++) {
    if (lines[index]?.replace(/\r$/, '') === '---') {
      closingIndex = index
      break
    }
  }
  if (closingIndex === -1)
    return { frontmatter: {}, markdown: rawContent }

  const yamlText = lines.slice(1, closingIndex).map(line => line.replace(/\r$/, '')).join('\n')
  let body = lines.slice(closingIndex + 1).join('\n')
  if (body.startsWith('\r\n'))
    body = body.slice(2)
  else if (body.startsWith('\n'))
    body = body.slice(1)

  if (!yamlText.trim())
    return { frontmatter: {}, markdown: body }

  const parsed = parseSimpleYamlObject(yamlText)
  if (!parsed)
    return { frontmatter: {}, markdown: rawContent }

  return { frontmatter: parsed, markdown: body }
}

function needsYamlQuotes(value: string): boolean {
  if (!value || value !== value.trim())
    return true
  if (value === 'true' || value === 'false' || value === 'null' || value === '~')
    return true
  if (/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(value))
    return true
  if (/[:#[\]{}&*!|>'"%@`\n\r]/.test(value) || value.startsWith('-'))
    return true
  return false
}

function formatYamlScalar(value: unknown): string {
  if (typeof value === 'boolean' || typeof value === 'number')
    return String(value)
  const text = String(value)
  return needsYamlQuotes(text) ? JSON.stringify(text) : text
}

/** Serialize Markdown and optional frontmatter with consistent blank-line separation. */
export function serializeMarkdownDocument(markdown: string, frontmatter?: Record<string, unknown>): string {
  const entries = Object.entries(frontmatter ?? {}).filter(
    ([key, value]) => key && !FORBIDDEN_KEYS.has(key) && value !== undefined,
  )
  if (!entries.length)
    return markdown

  const yamlLines: string[] = []
  for (const [key, value] of entries) {
    if (Array.isArray(value)) {
      if (!value.length) {
        yamlLines.push(`${key}: []`)
        continue
      }
      yamlLines.push(`${key}:`)
      for (const item of value) {
        if (item !== undefined)
          yamlLines.push(`  - ${formatYamlScalar(item)}`)
      }
      continue
    }
    yamlLines.push(`${key}: ${formatYamlScalar(value)}`)
  }

  const yamlText = yamlLines.join('\n').trimEnd()
  if (!yamlText)
    return markdown
  if (!markdown)
    return `---\n${yamlText}\n---\n`
  return `---\n${yamlText}\n---\n\n${markdown}`
}

/** Extract `::card[path "title"]` directives using a linear line scanner. */
export function extractInlineCardReferences(markdown: string): Array<{ ref: string, title?: string }> {
  const results: Array<{ ref: string, title?: string }> = []
  for (const rawLine of markdown.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line.startsWith('::card[') || !line.endsWith(']'))
      continue
    const inner = line.slice('::card['.length, -1).trim()
    if (!inner)
      continue

    if (inner.endsWith('"')) {
      const openQuote = inner.lastIndexOf('"', inner.length - 2)
      if (openQuote > 0 && /\s/.test(inner[openQuote - 1] ?? '')) {
        const ref = inner.slice(0, openQuote).trim()
        const title = inner.slice(openQuote + 1, -1).trim()
        if (ref && !/\s/.test(ref)) {
          results.push(title ? { ref, title } : { ref })
          continue
        }
      }
    }

    if (!/\s/.test(inner))
      results.push({ ref: inner })
  }
  return results
}

/** Extract normalized display metadata and custom frontmatter properties. */
export function extractDocumentMetadata(filePath: string, rawContent: string): {
  title: string
  frontmatter: Record<string, unknown>
  markdown: string
  icon?: string
  cover?: string
  summary?: string
  status?: string
  tags?: string[]
  properties?: Record<string, DocumentPropertyValue>
} {
  const { frontmatter, markdown } = parseMarkdownDocument(rawContent)
  const stem = basename(filePath).replace(/\.md$/i, '')
  const fmTitle = typeof frontmatter.title === 'string' && frontmatter.title.trim() ? frontmatter.title.trim() : undefined
  const headingLine = markdown.split(/\r?\n/).find(line => /^# +\S/.test(line))
  const headingTitle = headingLine ? headingLine.replace(/^# +/, '').trim() : undefined
  const title = fmTitle ?? headingTitle ?? stem

  const icon = typeof frontmatter.icon === 'string' && frontmatter.icon.trim() ? frontmatter.icon.trim() : undefined
  const cover = typeof frontmatter.cover === 'string' && frontmatter.cover.trim() ? frontmatter.cover.trim() : undefined
  const status = typeof frontmatter.status === 'string' && frontmatter.status.trim() ? frontmatter.status.trim() : undefined
  const tags = Array.isArray(frontmatter.tags)
    ? frontmatter.tags.filter((tag): tag is string => typeof tag === 'string' && tag.trim().length > 0).map(tag => tag.trim())
    : undefined

  let summary = typeof frontmatter.summary === 'string' && frontmatter.summary.trim() ? frontmatter.summary.trim() : undefined
  if (!summary) {
    const firstParagraphLine = markdown
      .split(/\r?\n/)
      .map(line => line.trim())
      .find(line => line.length > 0 && !line.startsWith('#') && !line.startsWith('::card[') && !line.startsWith('```') && !line.startsWith('---'))
    if (firstParagraphLine) {
      const stripped = firstParagraphLine
        .replace(/^>\s*(?:\[![A-Z]+\])?\s*/i, '')
        .replace(/[*_`~[\]]/g, '')
        .trim()
      if (stripped)
        summary = stripped.length > 140 ? `${stripped.slice(0, 137)}...` : stripped
    }
  }

  const properties: Record<string, DocumentPropertyValue> = {}
  for (const [key, value] of Object.entries(frontmatter)) {
    if (METADATA_KEYS.has(key))
      continue
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean')
      properties[key] = value
    else if (Array.isArray(value) && value.every(item => typeof item === 'string'))
      properties[key] = value
  }

  return {
    title,
    frontmatter,
    markdown,
    ...(icon ? { icon } : {}),
    ...(cover ? { cover } : {}),
    ...(summary ? { summary } : {}),
    ...(status ? { status } : {}),
    ...(tags?.length ? { tags } : {}),
    ...(Object.keys(properties).length ? { properties } : {}),
  }
}
