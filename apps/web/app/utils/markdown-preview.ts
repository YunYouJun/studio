export type MarkdownInlineToken
  = | { kind: 'code' | 'strong' | 'text', text: string }
    | { href: string, kind: 'link', text: string }

export type MarkdownPreviewBlock
  = | { kind: 'blockquote' | 'paragraph', tokens: MarkdownInlineToken[] }
    | { code: string, kind: 'code', language: string }
    | { kind: 'divider' }
    | { alt: string, caption: string, kind: 'image', src: string }
    | { kind: 'heading', level: number, tokens: MarkdownInlineToken[] }
    | { items: MarkdownInlineToken[][], kind: 'list', ordered: boolean }

const INLINE_PATTERN = /(\*\*[^*\n]+\*\*|`[^`\n]+`|\[[^\]\n]+\]\(https?:\/\/[^)\s]+\)|<https?:\/\/[^>\s]+>|https?:\/\/[^\s<]+)/gu

export function parseMarkdownInline(value: string): MarkdownInlineToken[] {
  const tokens: MarkdownInlineToken[] = []
  let cursor = 0

  for (const match of value.matchAll(INLINE_PATTERN)) {
    const index = match.index ?? 0
    if (index > cursor)
      tokens.push({ kind: 'text', text: value.slice(cursor, index) })

    const raw = match[0]
    const markdownLink = raw.match(/^\[([^\]]+)\]\((https?:\/\/[^)]+)\)$/u)
    if (markdownLink) {
      tokens.push({ href: markdownLink[2]!, kind: 'link', text: markdownLink[1]! })
    }
    else if (raw.startsWith('**')) {
      tokens.push({ kind: 'strong', text: raw.slice(2, -2) })
    }
    else if (raw.startsWith('`')) {
      tokens.push({ kind: 'code', text: raw.slice(1, -1) })
    }
    else {
      const href = raw.startsWith('<') ? raw.slice(1, -1) : raw
      tokens.push({ href, kind: 'link', text: href })
    }
    cursor = index + raw.length
  }

  if (cursor < value.length)
    tokens.push({ kind: 'text', text: value.slice(cursor) })
  return tokens.length ? tokens : [{ kind: 'text', text: value }]
}

function startsBlock(line: string): boolean {
  return /^(?:#{1,6}\s+|```|>\s?|[-*+]\s+|\d+\.\s+|(?:---|___|\*\*\*)\s*$|!\[[^\]]*\]\(https?:\/\/)/u.test(line)
}

function parseListLine(line: string): { ordered: boolean, value: string } | undefined {
  if (line.startsWith('- ') || line.startsWith('* ') || line.startsWith('+ '))
    return { ordered: false, value: line.slice(2) }

  const separatorIndex = line.indexOf('. ')
  if (separatorIndex <= 0 || !/^\d+$/u.test(line.slice(0, separatorIndex)))
    return undefined
  return { ordered: true, value: line.slice(separatorIndex + 2) }
}

export function parseMarkdownPreview(markdown: string): MarkdownPreviewBlock[] {
  const lines = markdown.replace(/\r\n?/gu, '\n').split('\n')
  const blocks: MarkdownPreviewBlock[] = []

  for (let index = 0; index < lines.length;) {
    const line = lines[index]!.trimEnd()
    if (!line.trim()) {
      index += 1
      continue
    }

    const fence = line.match(/^```([^\s`]*)\s*$/u)
    if (fence) {
      const code: string[] = []
      index += 1
      while (index < lines.length && !/^```\s*$/u.test(lines[index]!)) {
        code.push(lines[index]!)
        index += 1
      }
      blocks.push({ code: code.join('\n'), kind: 'code', language: fence[1] ?? '' })
      index += 1
      continue
    }

    const image = line.trim().match(/^!\[([^\]]*)\]\((https?:\/\/[^)\s]+)(?:\s+"[^"]*")?\)(?:_([^_]*)_)?$/u)
    if (image) {
      blocks.push({ alt: image[1]!, caption: image[3] ?? '', kind: 'image', src: image[2]! })
      index += 1
      continue
    }

    const headingMarks = line.match(/^#{1,6}/u)?.[0]
    if (headingMarks && line[headingMarks.length] === ' ') {
      blocks.push({ kind: 'heading', level: headingMarks.length, tokens: parseMarkdownInline(line.slice(headingMarks.length + 1)) })
      index += 1
      continue
    }

    if (/^(?:---|___|\*\*\*)\s*$/u.test(line)) {
      blocks.push({ kind: 'divider' })
      index += 1
      continue
    }

    if (/^>\s?/u.test(line)) {
      const quote: string[] = []
      while (index < lines.length && /^>\s?/u.test(lines[index]!)) {
        quote.push(lines[index]!.replace(/^>\s?/u, ''))
        index += 1
      }
      blocks.push({ kind: 'blockquote', tokens: parseMarkdownInline(quote.join(' ')) })
      continue
    }

    const listItem = parseListLine(line)
    if (listItem) {
      const ordered = listItem.ordered
      const items: MarkdownInlineToken[][] = []
      while (index < lines.length) {
        const item = parseListLine(lines[index]!)
        if (!item || item.ordered !== ordered)
          break
        items.push(parseMarkdownInline(item.value))
        index += 1
      }
      blocks.push({ items, kind: 'list', ordered })
      continue
    }

    const paragraph = [line.trim()]
    index += 1
    while (index < lines.length && lines[index]!.trim() && !startsBlock(lines[index]!.trim())) {
      paragraph.push(lines[index]!.trim())
      index += 1
    }
    blocks.push({ kind: 'paragraph', tokens: parseMarkdownInline(paragraph.join(' ')) })
  }

  return blocks
}
