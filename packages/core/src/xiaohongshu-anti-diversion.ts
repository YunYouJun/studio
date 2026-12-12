export type XiaohongshuAntiDiversionField = 'body' | 'coverText' | 'ctaText' | 'ctaUrl' | 'tags' | 'title'
export type XiaohongshuAntiDiversionReason = 'bare_domain' | 'contact_or_qr' | 'external_url' | 'off_platform_cta'

export interface XiaohongshuAntiDiversionViolation {
  field: XiaohongshuAntiDiversionField
  match: string
  reason: XiaohongshuAntiDiversionReason
}

export interface XiaohongshuAntiDiversionOptions {
  includeCtaUrl?: boolean
}

const XHS_EXTERNAL_URL_PATTERN = /https?:\/\/[^\s\u4E00-\u9FFF"'`<>()[\]{}]+/giu
const XHS_EMAIL_PATTERN = /\b[\w.%+-]+@[a-z0-9.-]+\.[a-z]{2,}\b/giu
const XHS_BARE_DOMAIN_PATTERN = /\b(?:[a-z0-9-]+\.)+(?:com|cn|net|org|io|dev|app|fun|me|ai|co|xyz|top|cc|tv|gg|site|online|store|tech|shop|link|vip|icu|pro|cloud|space|live|info|biz)(?:\/[^\s\u4E00-\u9FFF"'`<>()[\]{}]*)?/giu
const XHS_OFF_PLATFORM_CTA_PATTERN = /搜官网|去官网|看官网|官网(?:链接|地址|下载|查看)|置顶(?:评论)?[找看领]?链接|简介[里中]?[找看有]?链接|私信[领发拿]?链接|主页有?链接|点击(?:下方|简介)?链接|评论区(?:置顶)?链接/gu
const XHS_CONTACT_OR_QR_PATTERN = /二维码|扫码(?:加|领|下载|进入)?|加微信|微信号|微信(?:联系|私聊|群)|QQ群|交流群|粉丝群|进群|拉群|加群|群聊|vx[:：\s]|wx[:：\s]|[\p{Script=Han}\w·-]{2,20}群\s?[（(]\s?\d{2,4}\s?人?[)）]/giu

export function getXiaohongshuAntiDiversionViolations(
  pack: {
    body?: string
    coverText?: string
    ctaText?: string
    ctaUrl?: string
    tags?: readonly string[]
    title?: string
  },
  options: XiaohongshuAntiDiversionOptions = {},
): XiaohongshuAntiDiversionViolation[] {
  const fields: Array<[Exclude<XiaohongshuAntiDiversionField, 'tags'>, string | undefined]> = [
    ['title', pack.title],
    ['body', pack.body],
    ['coverText', pack.coverText],
    ['ctaText', pack.ctaText],
    ...(options.includeCtaUrl ? [['ctaUrl', pack.ctaUrl] as ['ctaUrl', string | undefined]] : []),
  ]

  const violations: XiaohongshuAntiDiversionViolation[] = []

  const scanText = (field: XiaohongshuAntiDiversionField, raw?: string): void => {
    const text = raw?.trim()
    if (!text)
      return

    const urlMatches = text.match(XHS_EXTERNAL_URL_PATTERN) ?? []
    for (const match of urlMatches)
      violations.push({ field, match, reason: 'external_url' })

    const emailMatches = text.match(XHS_EMAIL_PATTERN) ?? []
    for (const match of emailMatches)
      violations.push({ field, match, reason: 'contact_or_qr' })

    // Strip full URLs and email addresses first so they do not trigger duplicate bare_domain matches.
    const withoutUrlsOrEmails = text
      .replace(XHS_EXTERNAL_URL_PATTERN, ' ')
      .replace(XHS_EMAIL_PATTERN, ' ')
    const domainMatches = withoutUrlsOrEmails.match(XHS_BARE_DOMAIN_PATTERN) ?? []
    for (const match of domainMatches)
      violations.push({ field, match, reason: 'bare_domain' })

    const ctaMatches = text.match(XHS_OFF_PLATFORM_CTA_PATTERN) ?? []
    for (const match of ctaMatches)
      violations.push({ field, match, reason: 'off_platform_cta' })

    const contactMatches = text.match(XHS_CONTACT_OR_QR_PATTERN) ?? []
    for (const match of contactMatches)
      violations.push({ field, match, reason: 'contact_or_qr' })
  }

  for (const [field, value] of fields)
    scanText(field, value)

  for (const tag of pack.tags ?? [])
    scanText('tags', tag)

  return violations
}
