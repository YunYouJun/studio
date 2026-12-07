import { defineConfig } from 'vitepress'
import { withYunlefun, yunlefunMarkdown, zhThemeConfig } from 'vitepress-theme-yunlefun/config'

export default defineConfig(withYunlefun({
  lang: 'zh-CN',
  title: 'YunYouJun Studio',
  description: '开源视频创作者工作台：叙事与制作 SOP、真人录音与本机 MLX 配音、2.5D 动效及可复现视频工程文档。',
  cleanUrls: true,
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
      { text: '工作流总览', link: '/product/production-workflow' },
      { text: '配音与录音', link: '/product/voiceover-workflow' },
      { text: '视频制作 SOP', link: '/product/video-production-playbook' },
      { text: '系统架构', link: '/architecture/repository-strategy' },
    ],
    sidebar: [
      {
        text: '工作流总览',
        items: [
          { text: 'MVP 与核心边界', link: '/product/mvp' },
          { text: '端到端生产流程', link: '/product/production-workflow' },
          { text: '多平台分发流程', link: '/product/publication-workflow' },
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
          { text: '语义色板约定', link: '/product/design-system/semantic-colors' },
        ],
      },
      {
        text: '架构与设计',
        items: [
          { text: '仓库策略', link: '/architecture/repository-strategy' },
          { text: '内容与快照系统', link: '/architecture/content-system' },
          { text: '云端同步与备份', link: '/architecture/cloud-sync' },
          { text: 'Skill 契约边界', link: '/architecture/skill-contract' },
          { text: '自动发布与审批边界', link: '/architecture/automatic-publication' },
          { text: '认证与媒体资产', link: '/architecture/auth-and-assets' },
          { text: 'Drive 直传流程', link: '/architecture/drive-direct-upload' },
          { text: '企划归档规范', link: '/architecture/campaign-archives' },
          { text: '工作台设计系统', link: '/architecture/design-system' },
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
