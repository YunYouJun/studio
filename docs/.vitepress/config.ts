import type { HeadConfig } from 'vitepress'
import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'
import { defineConfig } from 'vitepress'
import { generateBrandAssets } from 'vitepress-theme-yunlefun/brand-assets'
import { withYunlefun, yunlefunMarkdown, zhThemeConfig } from 'vitepress-theme-yunlefun/config'

const title = 'YunYouJun Studio'
const png = spawnSync('rsvg-convert', ['--version']).status === 0
const rasterIcons: HeadConfig[] = png
  ? [
      ['link', { rel: 'icon', type: 'image/png', sizes: '32x32', href: '/favicon-32.png' }],
      ['link', { rel: 'apple-touch-icon', sizes: '180x180', href: '/apple-touch-icon.png' }],
    ]
  : []

const config = defineConfig(withYunlefun({
  lang: 'zh-CN',
  title,
  description: '本地优先的开源视频创作工作台：叙事与制作 SOP、真人录音与本机 MLX 配音、2.5D 动效及可复现视频工程文档。',
  cleanUrls: true,
  sitemap: {
    hostname: 'https://studio.yyj.moe',
  },
  head: [
    ['link', { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' }],
    ...rasterIcons,
    ['link', { rel: 'manifest', href: '/site.webmanifest' }],
    ['meta', { property: 'og:type', content: 'website' }],
    ['meta', { property: 'og:site_name', content: 'YunYouJun Studio' }],
    ['meta', { property: 'og:title', content: 'YunYouJun Studio — 本地优先的开源视频创作工作台' }],
    ['meta', { property: 'og:description', content: '集叙事与制作 SOP、真人提词录音、本地离线 MLX 配音、Remotion / HyperFrames / 2.5D 动效与可复现质量门禁于一体的开源创作者工作台（MIT）。' }],
    ['meta', { property: 'og:url', content: 'https://studio.yyj.moe/' }],
  ],
  srcExclude: [
    'operations/**',
    'product/creative-notes.md',
    'product/wish-experience-plan.md',
    'product/everything-generator-wish-backfire-campaign.md',
    'product/xiaoyun-dream-workshop-01-ak-ui.md',
  ],
  ignoreDeadLinks: [
    /\/DESIGN$/,
    /\/THIRD_PARTY_NOTICES$/,
    /\/packages\//,
    /\/operations\//,
    /\/scripts\//,
    /\/tools\//,
    /\/\.agents\//,
    /creative-notes/,
    /feishu-/,
    /wish-experience-plan/,
    /everything-generator-wish-backfire-campaign/,
    /xiaoyun-dream-workshop-01-ak-ui/,
    /^http:\/\/localhost/,
  ],
  markdown: {
    config: md => md.use(yunlefunMarkdown),
  },
  themeConfig: {
    ...zhThemeConfig,
    brand: { icon: 'brand-mark', hero: true, sky: true },
    search: { provider: 'local' },
    nav: [
      { text: '快速开始', link: '/guide/getting-started' },
      { text: '作品展示', link: '/showcase' },
      { text: '视频工程', link: '/guide/video-engineering' },
      { text: '配音与录音', link: '/product/voiceover-workflow' },
      { text: '制作 SOP', link: '/product/video-production-playbook' },
    ],
    sidebar: [
      {
        text: '开始使用',
        items: [
          { text: '快速开始', link: '/guide/getting-started' },
          { text: '视频工程与质检', link: '/guide/video-engineering' },
        ],
      },
      {
        text: '工作流总览',
        items: [
          { text: 'MVP 与核心边界', link: '/product/mvp' },
          { text: '端到端生产流程', link: '/product/production-workflow' },
          { text: '多平台分发流程', link: '/product/publication-workflow' },
          { text: '抖音与小红书竖屏适配', link: '/product/portrait-platform-adaptation' },
        ],
      },
      {
        text: '视频与叙事方法',
        items: [
          { text: '视频制作 SOP', link: '/product/video-production-playbook' },
          { text: '叙事与传播自检方法', link: '/product/storytelling-playbook' },
          { text: '视频制作补充模板', link: '/templates/video-production' },
          { text: '小云梦工坊栏目', link: '/product/xiaoyun-dream-workshop' },
        ],
      },
      {
        text: '配音与录音工作流',
        items: [
          { text: '本地 MLX 配音工作流', link: '/product/voiceover-workflow' },
          { text: '真人提词录音流程', link: '/product/recording-workflow' },
        ],
      },
      {
        text: '视觉、角色与 2.5D',
        items: [
          { text: '小云角色与配饰系统', link: '/product/xiaoyun-character-system' },
          { text: '视觉风格初始化记录', link: '/product/video-style-initialization' },
          { text: '2.5D 静止系资产规范', link: '/product/still-motion-asset-spec' },
          { text: '设计体系与语义色', link: '/product/design-system/semantic-colors' },
        ],
      },
    ],
    socialLinks: [
      { icon: 'github', link: 'https://github.com/YunYouJun/studio' },
    ],
    footer: {
      message: 'Released under the MIT License.',
      copyright: 'Copyright © 2026-PRESENT YunYouJun.',
    },
  },
}))

export default async function loadStudioDocs() {
  await generateBrandAssets({ outDir: resolve(import.meta.dirname, '../public'), title, png })
  return config
}
