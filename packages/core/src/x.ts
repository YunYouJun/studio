import type { PublicationPack } from './types'

const X_MAX_WEIGHTED_CHARACTERS = 280
const X_TRANSFORMED_URL_LENGTH = 23
const X_URL_PATTERN = /https?:\/\/\S+/giu

/** Builds the exact X post text from the immutable pack fields shown during approval. */
export function buildXPublicationText(pack: Pick<PublicationPack, 'body' | 'tags'>): string {
  const tags = pack.tags
    .map(tag => tag.trim().replace(/^#+/u, ''))
    .filter(Boolean)
    .map(tag => `#${tag}`)
    .join(' ')
  return [pack.body.trim(), tags].filter(Boolean).join('\n\n')
}

/** Counts X weighted characters using the current v3 configuration and t.co URL length. */
export function countXWeightedCharacters(text: string): number {
  let weight = 0
  let cursor = 0
  for (const match of text.matchAll(X_URL_PATTERN)) {
    const index = match.index
    weight += weightedCodePoints(text.slice(cursor, index))
    weight += X_TRANSFORMED_URL_LENGTH
    cursor = index + match[0].length
  }
  return weight + weightedCodePoints(text.slice(cursor))
}

export function isXPublicationTextValid(text: string): boolean {
  const weight = countXWeightedCharacters(text)
  return weight > 0 && weight <= X_MAX_WEIGHTED_CHARACTERS
}

function weightedCodePoints(text: string): number {
  let weight = 0
  for (const character of text) {
    const codePoint = character.codePointAt(0) ?? 0
    weight += isSingleWeightCodePoint(codePoint) ? 1 : 2
  }
  return weight
}

function isSingleWeightCodePoint(codePoint: number): boolean {
  return (codePoint >= 0 && codePoint <= 4351)
    || (codePoint >= 8192 && codePoint <= 8205)
    || (codePoint >= 8208 && codePoint <= 8223)
    || (codePoint >= 8242 && codePoint <= 8247)
}
