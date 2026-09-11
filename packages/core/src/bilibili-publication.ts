export function resolveBilibiliVideoUrl(value: string): { contentId: string, url: string } | undefined {
  let url: URL
  try {
    url = new URL(value)
  }
  catch {
    return undefined
  }
  if (url.protocol !== 'https:' || !['www.bilibili.com', 'bilibili.com'].includes(url.hostname)
    || url.username || url.password || url.port) {
    return undefined
  }
  const match = url.pathname.match(/^\/video\/(BV[1-9A-HJ-NP-Za-km-z]{10})\/?$/u)
  return match ? { contentId: match[1]!, url: `https://www.bilibili.com/video/${match[1]}` } : undefined
}
