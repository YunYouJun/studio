/**
 * Single source of truth for all Studio tools, builtin workbenches, local CLI
 * scripts, and reused industry tools. Keep free of runtime dependencies so both
 * Nuxt app components and Nitro routes/tests can import it directly.
 */

export type StudioToolStage = 'plan' | 'audio' | 'video' | 'publish'
export type StudioToolKind = 'builtin' | 'cli' | 'external'
export type StudioToolIcon
  = | 'activity'
    | 'blocks'
    | 'book-open'
    | 'chart-gantt'
    | 'clapperboard'
    | 'cloud-sync'
    | 'film'
    | 'folder-open'
    | 'help-circle'
    | 'layers'
    | 'library'
    | 'mic'
    | 'palette'
    | 'shield-check'
    | 'smartphone'
    | 'sparkles'
    | 'terminal'
    | 'volume-2'

export type StudioExternalLinkKey = 'driveOrigin'

export interface StudioToolStageMeta {
  description: string
  id: StudioToolStage
  label: string
  shortLabel: string
}

export interface StudioToolEntry {
  command?: string
  description: string
  docsPath?: string
  externalKey?: StudioExternalLinkKey
  externalUrl?: string
  icon: StudioToolIcon
  id: string
  keywords: readonly string[]
  kind: StudioToolKind
  reusesIndustryTool?: string
  route?: string
  stage: StudioToolStage
  subtitle: string
  title: string
}

export interface StudioToolStageGroup {
  meta: StudioToolStageMeta
  tools: StudioToolEntry[]
}

export interface StudioToolFilterOptions {
  kind?: StudioToolKind | 'all'
  stage?: StudioToolStage | 'all'
}

export const STUDIO_TOOL_STAGES: readonly StudioToolStageMeta[] = [
  {
    id: 'plan',
    label: '企划与选题',
    shortLabel: '企划',
    description: '从飞书选题开始，安排栏目和每期的制作进度。',
  },
  {
    id: 'audio',
    label: '录音与配音',
    shortLabel: '音配',
    description: '用提词器录旁白，或在本机合成配音、对齐字幕。',
  },
  {
    id: 'video',
    label: '画面、动效与质检',
    shortLabel: '画面质检',
    description: '预览角色动作，检查竖屏遮挡、画面停滞和成片规格。',
  },
  {
    id: 'publish',
    label: '资产、分发与同步',
    shortLabel: '分发同步',
    description: '管理源素材、核对平台发布包，在设备间同步文件。',
  },
] as const

export const STUDIO_TOOL_KIND_LABELS: Record<StudioToolKind, string> = {
  builtin: '内置工作台',
  cli: '本机命令',
  external: '外部工具',
}

export const STUDIO_TOOLS: readonly StudioToolEntry[] = [
  {
    id: 'review',
    title: '审片与调用轨迹',
    subtitle: '预览定稿，核对 Agent 的命令与执行结果',
    description: '按项目查看成片、MCP 工具和 CLI 调用轨迹。',
    stage: 'video',
    kind: 'builtin',
    icon: 'film',
    route: '/review',
    keywords: ['review', '审片', '轨迹', 'agent', 'cli', 'mcp', '命令'],
  },
  // Plan
  {
    id: 'workbench',
    title: '创作控制台',
    subtitle: 'Campaign 队列、阶段推进、审片与 24h/7d 复盘',
    description: '查看规划中、制作中与已完成企划，在同一来源版本下推进内容与审计回执。',
    stage: 'plan',
    kind: 'builtin',
    icon: 'chart-gantt',
    route: '/',
    keywords: ['campaign', '控制台', '企划', '首页', '队列', 'planning', 'production', 'workbench'],
  },
  {
    id: 'creative-library',
    title: '飞书创作库',
    subtitle: '与飞书多维表格双向读写项目与选题看板',
    description: '直接复用飞书作为创意主稿与选题池，不另建第二套草稿编辑器。',
    stage: 'plan',
    kind: 'builtin',
    icon: 'book-open',
    route: '/creative',
    reusesIndustryTool: '飞书文档 / 多维表格 Base',
    keywords: ['feishu', 'lark', '飞书', '创作库', '选题', '灵感', 'base', 'creative'],
  },
  {
    id: 'series',
    title: '内容专栏',
    subtitle: '管理长期栏目定位、期号递增与默认目标平台',
    description: '如「小云梦工坊」等系列化栏目的定位、发卡规范与期数管理。',
    stage: 'plan',
    kind: 'builtin',
    icon: 'library',
    route: '/series',
    keywords: ['series', '专栏', '栏目', '小云梦工坊', 'episode'],
  },

  // Audio
  {
    id: 'recordings',
    title: '真人提词录音台',
    subtitle: 'iPhone 连续互通麦克风、20 秒试录、轻降噪与原件回执',
    description: '按脚本分段提词录制真人旁白，本地留存不可变原件并输出 Drive 交接清单。',
    stage: 'audio',
    kind: 'builtin',
    icon: 'mic',
    route: '/recordings',
    reusesIndustryTool: 'Web Audio / FFmpeg 响度与降噪',
    keywords: ['recording', '录音', '提词器', 'teleprompter', 'mic', '麦克风', '降噪', 'take'],
  },
  {
    id: 'voiceover-mlx',
    title: '本地 MLX 配音台',
    subtitle: 'Breeze-TTS-2 + Qwen3-ForcedAligner 离线合成、门禁与单句热更新',
    description: '对照不同 seed 的分段候选，单句重跑并导出 WAV、时间轴 JSON 和 SRT 字幕。',
    stage: 'audio',
    kind: 'builtin',
    icon: 'volume-2',
    route: '/tools/voiceover',
    command: 'pnpm voiceover:mlx --help',
    reusesIndustryTool: 'mlx-audio (Breeze-TTS-2 / Qwen3-ForcedAligner) + FFmpeg',
    keywords: ['voiceover', 'tts', 'mlx', '配音', 'breeze', 'aligner', '字幕', '口型', 'lip', 'audio'],
  },
  {
    id: 'recording-process',
    title: '录音批处理与响度校正',
    subtitle: '对本地原始录音做降噪代理、停顿整理与 -16 LUFS 响度统一',
    description: '基于 FFmpeg 无损保留原件，生成符合广播级响度标准的交付音频与回执。',
    stage: 'audio',
    kind: 'cli',
    icon: 'terminal',
    command: 'pnpm recording:process --help',
    reusesIndustryTool: 'FFmpeg (loudnorm / highpass)',
    keywords: ['ffmpeg', 'loudnorm', '响度', '降噪', 'recording:process', '音频处理'],
  },

  // Video & QA
  {
    id: 'portrait-preview',
    title: '竖屏遮挡预览',
    subtitle: '抖音 / 小红书真机安全区、19.5:9 & 20:9 裁切与坐标诊断',
    description: '在渲染全片前检查 9:16 画面是否被顶部状态栏、右侧互动列、左下好友赞或底部文案遮挡。',
    stage: 'video',
    kind: 'builtin',
    icon: 'smartphone',
    route: '/portrait-preview',
    keywords: ['portrait', '9:16', '竖屏', '抖音', '小红书', 'douyin', 'xiaohongshu', '安全区', '遮挡', '模拟器'],
  },
  {
    id: 'creator-style',
    title: '视频风格基线',
    subtitle: '浏览 DESIGN.md 配色、角色设定、静态候选与动态样片',
    description: '统一维护视觉基线与角色规范，供各期 Brief 与 Remotion / HyperFrames 工程直接同步。',
    stage: 'video',
    kind: 'builtin',
    icon: 'palette',
    route: '/style',
    keywords: ['style', 'design', '风格', '配色', '小云', '样片', 'tokens'],
  },
  {
    id: 'video-stillness',
    title: '视频运动体检',
    subtitle: '检查静止、构图停滞与硬切，按时间点回看原片',
    description: '一键对 .studio/ 成片运行 scripts/video/stillness.mjs，在页内直接查看通过判定、指标与 stillness.svg 图表。',
    stage: 'video',
    kind: 'builtin',
    icon: 'activity',
    route: '/tools/video-qa',
    command: 'pnpm video:stillness --help',
    reusesIndustryTool: 'FFmpeg + Table-VideoSOP stillness',
    keywords: ['stillness', '运动体检', '静止', '硬切', '审片', 'qa', '质检'],
  },
  {
    id: 'video-remotion-init',
    title: '新建 Remotion 工程',
    subtitle: '在 .studio/videos/ 生成隔离工程，同步 DESIGN token 与安全区组件',
    description: '在 Remotion Studio 里预览时间线与组件，使用工程预设导出横屏或竖屏视频。',
    stage: 'video',
    kind: 'cli',
    icon: 'film',
    command: 'pnpm video:remotion:init --out .studio/videos/<slug>',
    reusesIndustryTool: 'Remotion Studio',
    keywords: ['remotion', 'init', '脚手架', '视频工程', 'safearea', 'hyperframes'],
  },
  {
    id: 'still-motion',
    title: '2.5D 静止系角色预览台',
    subtitle: 'WebGL2 角色微动、口型与镜头导演实时预览',
    description: '启动本地 still-motion 预览与编译服务，将 PSD 分层角色编译为词级驱动的 2.5D 动效。',
    stage: 'video',
    kind: 'cli',
    icon: 'sparkles',
    command: 'pnpm still:motion --help',
    reusesIndustryTool: 'Vite + WebGL2 + HyperFrames',
    keywords: ['still-motion', '2.5d', '静止系', '角色', 'psd', 'webgl', 'live2d'],
  },
  {
    id: 'video-receipt',
    title: '母版校验与导入回执',
    subtitle: '校验分辨率、时长、音轨与 SHA-256，生成 Studio 母版导入 JSON',
    description: '兼容 Remotion、HyperFrames、ChatCut 与剪映等任意剪辑器导出件，不绑定单一编辑器。',
    stage: 'video',
    kind: 'cli',
    icon: 'shield-check',
    command: 'pnpm video:receipt --help',
    reusesIndustryTool: 'ffprobe + 任意外部剪辑器 (Remotion / HyperFrames / 剪映)',
    keywords: ['receipt', '母版', 'verify', 'master', 'ffprobe', 'sha256', '校验', '回执'],
  },
  {
    id: 'portrait-sim-cli',
    title: '独立轻量竖屏模拟器',
    subtitle: '不启动完整 Nuxt 服务时，快速本地打开 9:16 真机遮挡预览',
    description: '与内置 /portrait-preview 共享同一套三层安全区规则，适合命令行渲染完立刻抽检。',
    stage: 'video',
    kind: 'cli',
    icon: 'layers',
    command: 'pnpm video:portrait-sim',
    keywords: ['portrait-sim', '模拟器', '9:16', '轻量', 'cli'],
  },

  // Publish & Sync
  {
    id: 'publications',
    title: '多平台发布台',
    subtitle: '检查波次依赖、小红书反导流护栏、人工批准与发布链接登记',
    description: '覆盖 B 站、抖音、小红书、X、GitHub Release、公众号等渠道的同源发布包与回执。',
    stage: 'publish',
    kind: 'builtin',
    icon: 'clapperboard',
    route: '/publications',
    keywords: ['publish', 'publications', '发布', '波次', '小红书', 'b站', 'bilibili', 'douyin', 'x'],
  },
  {
    id: 'assets',
    title: '素材引用库',
    subtitle: '查看已绑定的不可变 assetId 与 64 位 SHA-256 资产清单',
    description: '二进制媒体留在 Drive / COS，Studio 仅维护可验证哈希引用，保持仓库轻盈。',
    stage: 'publish',
    kind: 'builtin',
    icon: 'folder-open',
    route: '/assets',
    reusesIndustryTool: 'Drive / 腾讯云 COS',
    keywords: ['assets', '素材', '资产', 'sha256', 'cos', 'drive'],
  },
  {
    id: 'skills',
    title: 'Agent 技能用例',
    subtitle: '查看 Studio 各类创作与分发 Skill 的输入边界与回执契约',
    description: '用声明式 Skill 扩展工作流，避免把一次性 AI 逻辑写死进前端页面。',
    stage: 'publish',
    kind: 'builtin',
    icon: 'blocks',
    route: '/skills',
    keywords: ['skills', '技能', 'agent', 'codex', 'recipe', '用例'],
  },
  {
    id: 'drive-releases',
    title: '成片同步',
    subtitle: 'Google Drive 按项目保留最新 1 版或 3 版',
    description: '预演定稿变更、按项目开启自动同步或通过 MCP 调用。',
    stage: 'publish',
    kind: 'builtin',
    icon: 'cloud-sync',
    route: '/tools#drive-releases',
    reusesIndustryTool: 'Google Drive · MCP',
    keywords: ['sync', '同步', 'google drive', '成片', '版本', 'mcp'],
  },
  {
    id: 'studio-sync',
    title: '跨设备同步',
    subtitle: '按 MANIFEST.json 增量同步控制面、源 PSD、3D 模型库与参考素材库到 Google Drive',
    description: '对比本地清单，预演推送和拉取，检查冲突后手动同步。',
    stage: 'publish',
    kind: 'builtin',
    icon: 'cloud-sync',
    route: '/tools#studio-sync',
    command: 'pnpm studio:sync status',
    reusesIndustryTool: 'Google Drive API / MANIFEST 增量同步',
    keywords: ['sync', '同步', 'google drive', '备份', 'control:sync', 'assets:sync', 'models:sync', 'references:sync', '3d', '模型'],
  },
  {
    id: 'external-drive',
    title: '打开 Drive 云盘',
    subtitle: '直接管理已上传的原始母版、字幕与封面二进制文件',
    description: '跳转到外部 Drive 工作台浏览和上传大体积媒体文件。',
    stage: 'publish',
    kind: 'external',
    icon: 'folder-open',
    externalKey: 'driveOrigin',
    reusesIndustryTool: 'Drive / COS 对象存储',
    keywords: ['drive', '云盘', '上传', '存储', 'cos', 'external'],
  },
  {
    id: 'help',
    title: 'Studio 帮助与边界',
    subtitle: '查阅快照采用、批准 TTL 与审计追溯核心规则',
    description: '了解 Studio 控制面如何与飞书、外部剪辑器和平台账号协同工作。',
    stage: 'publish',
    kind: 'builtin',
    icon: 'help-circle',
    route: '/help',
    keywords: ['help', '帮助', '文档', '边界', '规则', '指南'],
  },
] as const

function normalizeQuery(value: string): string {
  return value.trim().toLowerCase()
}

export function searchStudioTools(
  query: string,
  options: StudioToolFilterOptions = {},
): StudioToolEntry[] {
  const normalized = normalizeQuery(query)
  const tokens = normalized ? normalized.split(/\s+/).filter(Boolean) : []

  return STUDIO_TOOLS.filter((tool) => {
    if (options.stage && options.stage !== 'all' && tool.stage !== options.stage)
      return false
    if (options.kind && options.kind !== 'all' && tool.kind !== options.kind)
      return false
    if (!tokens.length)
      return true

    const haystack = [
      tool.id,
      tool.title,
      tool.subtitle,
      tool.description,
      tool.route ?? '',
      tool.command ?? '',
      tool.reusesIndustryTool ?? '',
      STUDIO_TOOL_KIND_LABELS[tool.kind],
      ...tool.keywords,
    ].join(' ').toLowerCase()

    return tokens.every(token => haystack.includes(token))
  })
}

export function groupStudioToolsByStage(tools: readonly StudioToolEntry[]): StudioToolStageGroup[] {
  return STUDIO_TOOL_STAGES
    .map(meta => ({
      meta,
      tools: tools.filter(tool => tool.stage === meta.id),
    }))
    .filter(group => group.tools.length > 0)
}
