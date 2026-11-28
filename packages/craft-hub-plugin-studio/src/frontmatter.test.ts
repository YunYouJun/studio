import { describe, expect, it } from 'vitest'
import {
  computeDocumentRevision,
  extractDocumentMetadata,
  extractInlineCardReferences,
  parseMarkdownDocument,
  serializeMarkdownDocument,
} from './frontmatter.js'

describe('frontmatter helpers', () => {
  it('parses and serializes YAML frontmatter without corrupting markdown bodies', () => {
    const raw = [
      '---',
      'title: "Episode 03: Still Motion"',
      'status: drafting',
      'episode: 3',
      'published: false',
      'date: 2026-11-28',
      'tags:',
      '  - video',
      '  - studio',
      '---',
      '',
      '# Heading in Body',
      '',
      'Some **creative** notes.',
      '',
    ].join('\n')

    const parsed = parseMarkdownDocument(raw)
    expect(parsed.frontmatter).toEqual({
      title: 'Episode 03: Still Motion',
      status: 'drafting',
      episode: 3,
      published: false,
      date: '2026-11-28',
      tags: ['video', 'studio'],
    })
    expect(parsed.markdown).toBe('# Heading in Body\n\nSome **creative** notes.\n')

    const serialized = serializeMarkdownDocument('# Heading in Body\n', parsed.frontmatter)
    const reparsed = parseMarkdownDocument(serialized)
    expect(reparsed.frontmatter).toEqual(parsed.frontmatter)
    expect(reparsed.markdown).toBe('# Heading in Body\n')
  })

  it('extracts inline card references cleanly', () => {
    const markdown = [
      '# Overview',
      '',
      '::card[./brief.md "Project Brief"]',
      '::card[./storyboard/index.md]',
      'not a card line',
    ].join('\n')

    expect(extractInlineCardReferences(markdown)).toEqual([
      { ref: './brief.md', title: 'Project Brief' },
      { ref: './storyboard/index.md' },
    ])
  })

  it('extracts document metadata and computes stable SHA-256 revisions', () => {
    const raw = '---\nicon: builtin:docs\nsummary: Quick hook idea\ntags: [idea, hook]\ncampaignId: cmp_123\n---\n\n# Draft Hook\n\nBody paragraph.\n'
    const meta = extractDocumentMetadata('notes/hook.md', raw)

    expect(meta.title).toBe('Draft Hook')
    expect(meta.summary).toBe('Quick hook idea')
    expect(meta.tags).toEqual(['idea', 'hook'])
    expect(meta.properties).toEqual({ campaignId: 'cmp_123' })
    expect(computeDocumentRevision(raw)).toMatch(/^[a-f\d]{64}$/)
  })
})
