export function createCoverEditorUrl(editorOrigin: string, projectRef?: string, platform?: string): string {
  const url = new URL('/cover', editorOrigin)
  const normalizedProjectRef = projectRef?.trim()
  if (normalizedProjectRef)
    url.searchParams.set('projectRef', normalizedProjectRef)

  if (platform && ['bilibili', 'douyin', 'xiaohongshu', 'wechat_channels'].includes(platform))
    url.searchParams.set('platform', platform === 'wechat_channels' ? 'wechat-channels' : platform)

  return url.toString()
}
