import type { Campaign, PlatformId } from '@yunyoujun/studio-core'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import process from 'node:process'
import { createError, defineEventHandler } from 'h3'
import { useRuntimeConfig } from '#imports'
import { assertStudioSameOrigin, requireStudioUser } from '../../utils/studio-auth'
import {
  createCampaignContentSource,
  createPublicationPack,
  createStudioReceipt,
} from '../../utils/studio-factories'
import { getStudioRepository } from '../../utils/studio-repository'

const CAMPAIGN_ID = 'ak-ui-ai-2019-ui-7d27bff2'
const PRODUCT_DOC = 'docs/product/xiaoyun-dream-workshop-01-ak-ui.md'
const VIDEO_ROOT = '.studio/videos/xiaoyun-dream-workshop-01-ak-ui'

function findWorkspaceRoot(): string {
  const candidates = [process.cwd(), resolve(process.cwd(), '../..')]
  const workspaceRoot = candidates.find(candidate => existsSync(resolve(candidate, PRODUCT_DOC)))
  if (!workspaceRoot)
    throw createError({ statusCode: 404, statusMessage: 'Local ak-ui campaign source files were not found' })
  return workspaceRoot
}

function extractSection(markdown: string, start: string, end: string): string {
  const startIndex = markdown.indexOf(start)
  const endIndex = markdown.indexOf(end, startIndex + start.length)
  if (startIndex === -1 || endIndex === -1)
    throw createError({ statusCode: 500, statusMessage: `Campaign source section is missing: ${start}` })
  return markdown.slice(startIndex, endIndex).trim()
}

function extractPublicationBody(markdown: string, start: string, end: string, tail?: string): string {
  const section = extractSection(markdown, start, end)
  const body = section.split('- 正文：')[1]
  if (!body)
    throw createError({ statusCode: 500, statusMessage: `Publication body is missing: ${start}` })
  const trimmedBody = tail ? body.split(tail)[0] ?? body : body
  return trimmedBody.replace(/^ {2}/gm, '').trim()
}

function createLocalPublication(
  platform: PlatformId,
  input: {
    assetIds?: string[]
    body: string
    coverText?: string
    ctaText?: string
    format?: 'note' | 'video-note'
    summary: string
    tags: string[]
    title: string
  },
  now: Date,
  status: 'planned' | 'ready' = 'planned',
) {
  return {
    pack: createPublicationPack({ ...input, assetIds: input.assetIds ?? [] }, 1, now),
    platform,
    status,
  }
}

export default defineEventHandler(async (event) => {
  assertStudioSameOrigin(event)
  const config = useRuntimeConfig(event)
  if (process.env.NODE_ENV === 'production' || String(config.studioDevAuth) !== 'true')
    throw createError({ statusCode: 404, statusMessage: 'Not found' })

  const user = await requireStudioUser(event)
  const { driver, repository } = getStudioRepository(event)
  if (driver !== 'memory')
    throw createError({ statusCode: 409, statusMessage: 'Local campaign import is only available with memory storage' })
  const existing = await repository.getCampaign(user.uid, CAMPAIGN_ID)
  if (existing)
    return { campaign: existing, imported: false }

  const workspaceRoot = findWorkspaceRoot()
  const [productDocument, script, storyboard] = await Promise.all([
    readFile(resolve(workspaceRoot, PRODUCT_DOC), 'utf8'),
    readFile(resolve(workspaceRoot, VIDEO_ROOT, 'SCRIPT.md'), 'utf8'),
    readFile(resolve(workspaceRoot, VIDEO_ROOT, 'STORYBOARD.md'), 'utf8'),
  ])
  const now = new Date()
  const content = createCampaignContentSource({
    brief: {
      artifactRef: PRODUCT_DOC,
      label: '选题 Brief',
      markdown: extractSection(productDocument, '## 选题结论', '## 完整通稿母版'),
    },
    script: {
      artifactRef: `${VIDEO_ROOT}/SCRIPT.md`,
      label: '79.37 秒旁白脚本',
      markdown: script.trim(),
    },
    storyboard: {
      artifactRef: `${VIDEO_ROOT}/STORYBOARD.md`,
      label: '16:9 主分镜',
      markdown: storyboard.trim(),
    },
    variants: [{
      aspectRatio: '9:16',
      durationTargetMs: 60000,
      id: 'douyin-vertical-v1',
      label: '抖音竖版重构',
      notes: [
        '复用同一份旁白事实与八个主节拍，只重排镜头和删减停顿。',
        '安装命令、$ak-ui 与 Token / CSS Core / Registry 在 8–10 秒内出现。',
        '终端全貌退为背景，资源栏、档案、菜单和弹窗局部接管竖版前景。',
        '字幕避开右侧交互区与底部文案区，不携带其他平台水印。',
      ],
      platform: 'douyin',
      sharedBeatIds: ['beat-1', 'beat-2', 'beat-3', 'beat-4', 'beat-5', 'beat-6', 'beat-7', 'beat-8'],
      sourcePreviewId: 'landscape-master-v1',
      strategy: 'reframe',
    }],
    videoPreviews: [{
      artifactRef: `${VIDEO_ROOT}/index.motion.json`,
      aspectRatio: '16:9',
      durationMs: 79370,
      id: 'landscape-master-v1',
      label: 'HyperFrames 16:9 修订预览',
      previewUrl: 'http://localhost:3002',
      status: 'preview',
    }],
  }, 1, now)

  const campaign: Campaign = {
    assets: [],
    content,
    createdAt: now.toISOString(),
    id: CAMPAIGN_ID,
    nextAction: '第一波：最终确认并发布 X；登记链接后解锁微信公众号与小红书',
    publicationQueue: [
      { id: 'wave-1-x', label: '轻量首发', platforms: ['x'] },
      { id: 'wave-2-editorial', label: '图文展开', platforms: ['wechat_official', 'xiaohongshu'] },
      { id: 'wave-3-video', label: '视频发布', platforms: ['douyin', 'bilibili'] },
    ],
    projectUrl: 'https://github.com/YunYouJun/ak-ui',
    publications: [
      createLocalPublication('x', {
        body: extractSection(productDocument, '### X', '## 视觉与声音方向'),
        summary: '英文 thread 复用同一事实源与 Agent Skill 卖点。',
        tags: ['opensource', 'aicoding', 'css', 'webdev'],
        title: 'ak-ui is back after seven years — now as an installable Agent Skill',
      }, now, 'ready'),
      createLocalPublication('wechat_official', {
        body: extractPublicationBody(productDocument, '### 微信公众号', '### 小红书'),
        summary: '长文草稿展开七年时间线、AI 的真实边界、三条接入路径与 Agent Skill 使用方式；发布前需在 Studio 复核摘要、配图与链接。',
        tags: ['AI编程', '独立开发', '开源', '前端开发'],
        title: '七年后，我用 AI 复活了一个停更的 UI 项目',
      }, now),
      createLocalPublication('xiaohongshu', {
        body: extractPublicationBody(productDocument, '### 小红书', '### 抖音', '\n- CTA：'),
        coverText: 'AI 复活七年前的 UI',
        ctaText: '你最想让 AI 复活哪个旧项目？',
        format: 'note',
        summary: '图文笔记草稿已完成；准备首图或有序图文素材后再进入人工审批。',
        tags: ['AI编程', '独立开发', '开源项目', '前端开发', 'UI设计', 'Vue'],
        title: 'AI 复活七年前的 UI 坑',
      }, now),
      createLocalPublication('douyin', {
        body: extractSection(productDocument, '### 抖音', '### X'),
        summary: '复用主叙事，另做 9:16 原生重排与节奏压缩。',
        tags: ['AI编程', '开源项目', '前端', 'UI设计', 'Vue'],
        title: '七年前咕掉的 UI，现在成了可安装的 AI Skill',
      }, now),
      createLocalPublication('bilibili', {
        body: extractSection(productDocument, '## 完整通稿母版', '## 各平台发布包'),
        summary: '长版通稿与 79.37 秒横版预览，发布前仍需人工确认。',
        tags: ['AI编程', '开源', '前端开发', 'UI设计', 'Vue'],
        title: '我用 AI 复活了七年前咕掉的明日方舟风格 UI｜小云梦工坊 #01',
      }, now),
    ],
    revision: 1,
    stage: 'draft',
    summary: '2019 年创建、七年后用 AI 再度激活的 UI 复刻项目，并提供可安装的 Agent Skill。',
    targetPlatforms: ['x', 'wechat_official', 'xiaohongshu', 'douyin', 'bilibili'],
    title: 'ak-ui：用 AI 复活 2019 年的 UI 复刻项目',
    updatedAt: now.toISOString(),
  }
  const stored = await repository.createCampaign(user.uid, campaign)
  await repository.createReceipt(user.uid, createStudioReceipt({
    campaignId: CAMPAIGN_ID,
    kind: 'campaign_created',
    summary: '从本地工作区接入 ak-ui 推广项目',
  }))

  return { campaign: stored, imported: true }
})
