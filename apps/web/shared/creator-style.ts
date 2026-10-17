import type { CreatorStyle } from './creator-style-types'
import { creatorStyleSchema } from './creator-style-schema'

export function parseCreatorStyle(source: string): { profile: CreatorStyle, markdown: string } {
  const normalized = source.replace(/\r\n?/gu, '\n')
  const match = normalized.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/u)
  if (!match)
    throw new Error('视频风格文件缺少 JSON front matter。')
  const profile = creatorStyleSchema.parse(JSON.parse(match[1]!))
  const video = profile['x-video']
  if (['ready-for-review', 'adopted'].includes(video.motionStatus) && !video.motion)
    throw new Error('动态状态缺少对应样片。')
  for (const [asset, extension] of [[video.character, 'png'], [video.character.previous, 'png'], [video.motion, 'mp4']] as const) {
    if (asset?.url.startsWith('/api/style-media/') && asset.url !== `/api/style-media/${asset.sha256}.${extension}`)
      throw new Error('本地风格素材地址与哈希或类型不一致。')
  }
  const expressions = video.expressions?.assets ?? []
  for (const asset of expressions) {
    if (asset.url.startsWith('/api/style-media/') && asset.url !== `/api/style-media/${asset.sha256}.png`)
      throw new Error('本地表情素材地址与哈希或类型不一致。')
  }
  if (new Set(expressions.map(asset => asset.id)).size !== expressions.length)
    throw new Error('角色表情 ID 不能重复。')
  if (new Set(profile['x-video'].samples.map(sample => sample.id)).size !== profile['x-video'].samples.length)
    throw new Error('视频风格样张 ID 不能重复。')
  return { profile, markdown: match[2]!.trim() }
}

export function buildCreatorStyleHandoff(source: string): string {
  const { profile } = parseCreatorStyle(source)
  const video = profile['x-video']
  return [
    `使用${profile.name}${video.status === 'baseline' ? '视觉基线' : '视频风格草案'} ${video.revision}。`,
    '先读取根目录 DESIGN.md（外部工具使用随附文件），核对版本。以下为复制时的摘要，完整约定以这次附带的文件为准；文件版本不一致时先核对差异。',
    `作者已确认整体方向；静态状态：${video.staticStatus}，动态状态：${video.motionStatus}。ready-for-review 表示样片可审阅，不代表作者采用。先核对当前 Campaign 采用稿、作者要求和已有素材，冲突时保留已采用决定。`,
    ...(video.character.adoption ? [`角色外观已采用（${video.character.adoption.confirmedAt}）：${video.character.adoption.scope}。角色采用与排版、动态样片的采用分别记录。`] : []),
    ...(video.visualAdoption ? [`视觉采用（${video.visualAdoption.confirmedAt}）：${video.visualAdoption.scope}。原话和参考样片哈希见完整 DESIGN.md。`] : []),
    ...(video.expressions ? [`表情扩展状态：${video.expressions.status}。${video.expressions.description} 逐张状态与素材哈希见完整 DESIGN.md；不能从基础角色采用推断新表情已采用。`] : []),
    '沿用 DESIGN.md 中实际采用的范围。口播稿 → 按句意做分镜草案与声音意图 → 选实际口播 Take 并定时 → 制作画面、字幕、音乐与音效 → 合成审听。没有真实口播时只做估时规划；独立静音测试不冻结正式时轴。',
    '实际采用的风格范围写入 Brief，走现有制作稿采用与版本固定流程。执行范围以作者当前授权为准，风格状态不替代成片批准或发布授权。',
    '',
    '复制时的风格摘要：',
    JSON.stringify({
      revision: video.revision,
      direction: video.direction,
      directionEvidence: video.directionEvidence,
      staticStatus: video.staticStatus,
      motionStatus: video.motionStatus,
      colors: profile.colors,
      typography: profile.typography,
      canvas: video.canvas,
      character: { ...video.character, previous: undefined },
      ...(video.motion ? { motion: { url: video.motion.url, sha256: video.motion.sha256, audio: video.motion.audio, durationSeconds: video.motion.durationSeconds } } : {}),
    }, null, 2),
  ].join('\n')
}
