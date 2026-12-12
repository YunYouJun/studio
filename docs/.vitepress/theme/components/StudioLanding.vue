<script setup lang="ts">
import { computed, ref } from 'vue'

interface WorkbenchTab {
  id: 'planning' | 'production' | 'qc'
  label: string
  route: string
  badge: string
  badgeTone: 'draft' | 'warning' | 'info' | 'signal' | 'success'
  headline: string
  summary: string
  rows: Array<{
    title: string
    meta: string
    status: string
    tone: 'draft' | 'warning' | 'info' | 'signal' | 'success'
  }>
  receipt: {
    command: string
    lines: string[]
  }
}

const workbenchTabs: WorkbenchTab[] = [
  {
    id: 'planning',
    label: '企划与排期',
    route: '/campaigns/xiaoyun-02',
    badge: 'queued · 近期队列',
    badgeTone: 'warning',
    headline: '飞书主稿采纳 → 不可变工作区快照',
    summary: '每个 Campaign 绑定显式 sourceRevision 与 contentHash，正文返修先改主稿再采纳预览，防止隐式覆盖。',
    rows: [
      { title: '小云梦工坊 #02 · 本地配音工作流', meta: 'sourceRev #3 · B站 16:9 / 抖音 9:16', status: 'recorded', tone: 'signal' },
      { title: '开源视频工程质检闭环拆解', meta: 'sourceRev #1 · 待录屏与配音 Take', status: 'prepared', tone: 'info' },
      { title: '2.5D 静止系角色驱动开源发布', meta: '候选池 · 等待确认钩子与演示路径', status: 'draft', tone: 'draft' },
    ],
    receipt: {
      command: '$ pnpm studio:preflight',
      lines: [
        '[ ok ] Node.js v26.13.0 · pnpm v12.14.0',
        '[ ok ] FFmpeg / ffprobe · .studio/control ready',
        'Result: READY (local-first, zero cloud lock-in)',
      ],
    },
  },
  {
    id: 'production',
    label: '配音与 2.5D 动效',
    route: '/recordings · /style',
    badge: 'recorded · 已录制',
    badgeTone: 'signal',
    headline: '真人提词录音 / 离线 MLX 配音 + 词级时间轴',
    summary: '在 Apple Silicon 上离线完成 Breeze-TTS-2 合成与 Qwen3-ForcedAligner 词级对齐，直连 Remotion、HyperFrames 与 WebGL2 2.5D 驱动。',
    rows: [
      { title: 'seg-01 · 开场钩子（00:00.0 – 00:04.2）', meta: 'Breeze-TTS-2 · 吞尾门禁 PASS · 词级对齐 100%', status: 'published', tone: 'success' },
      { title: '小云 V2 立绘 · 平常 / 惊讶 / 无奈三表情', meta: 'DESIGN.md v1.2.1 · 7.6s 柔顺待机置换', status: 'recorded', tone: 'signal' },
      { title: 'Apple Liquid Glass 亮/暗场终端窗', meta: '对比度 ≥ 9:1 · 禁玻璃套玻璃', status: 'prepared', tone: 'info' },
    ],
    receipt: {
      command: '$ pnpm voiceover:mlx --script script.json',
      lines: [
        'align: 42 words aligned · tail-clipping gate PASS',
        'export: timeline.json + subtitles.srt + lip-sync.json',
        'sha256: f4c34676...825c0ccac3 (immutable take)',
      ],
    },
  },
  {
    id: 'qc',
    label: '质检与母版回执',
    route: '/portrait-preview · /publications',
    badge: 'published · 人工审批',
    badgeTone: 'success',
    headline: '像素级运动体检 + 9:16 真机遮挡 + 单遍音画 QC',
    summary: '渲染后用 stillness、portrait-sim 与 video:receipt --qc 拦截黑屏、削波、假静态与互动栏压字，再由创作者人工确认发布。',
    rows: [
      { title: 'stillness 像素与换场体检', meta: '静止占比 1.4% · 构图停滞 0 处 · 异常硬切 0', status: 'published', tone: 'success' },
      { title: '抖音 / 小红书 9:16 真机安全区', meta: '20:9 横裁避让 · 底部字幕线 y ≤ 1330', status: 'recorded', tone: 'signal' },
      { title: '母版回执与 3×2 Contact Sheet', meta: 'mean -15.4 dB · max -1.2 dB · 黑屏 0', status: 'prepared', tone: 'info' },
    ],
    receipt: {
      command: '$ pnpm video:receipt verify --qc --contact-sheet ./sheets',
      lines: [
        'audio: mean -15.4 dB · peak -1.2 dB · silences 0',
        'video: 1440x2560 bt709 · blackFrames 0 · sheet saved',
        'gate: awaiting human approval (never auto-publish)',
      ],
    },
  },
]

const activeTabId = ref<WorkbenchTab['id']>('planning')
const activeTab = computed(() => workbenchTabs.find(tab => tab.id === activeTabId.value) ?? workbenchTabs[0])

const pipelineSteps = [
  {
    index: '01',
    title: '飞书主稿',
    meta: '单一创作来源',
    detail: '灵感、口播稿与分镜先在飞书打磨，Studio 通过采纳工作流按版本导入，不做隐式双向覆盖。',
  },
  {
    index: '02',
    title: '本地快照与排期',
    meta: '.studio/control/',
    detail: '企划队列、不可变工作区快照与审片记录全部留在本地控制面，并通过 rclone 增量同步到 Drive。',
  },
  {
    index: '03',
    title: '录音 / 离线 MLX 配音',
    meta: 'tools/voiceover',
    detail: '支持 iPhone 连续互通提词录音，也支持本机 MLX Breeze-TTS-2 + Qwen3-ForcedAligner 词级对齐与吞尾门禁。',
  },
  {
    index: '04',
    title: '双引擎与 2.5D 动效',
    meta: 'Remotion · HyperFrames',
    detail: '共享 DESIGN.md 视觉基线与物理动效原语，按片型选择 Remotion、HyperFrames 或 WebGL2 静止系 2.5D 驱动。',
  },
  {
    index: '05',
    title: '自动化质量门禁',
    meta: 'stillness · portrait-sim · qc',
    detail: '像素级运动与硬切体检、抖音/小红书 9:16 真机遮挡模拟、以及单遍 FFmpeg 响度/静音/黑屏与联系表抽检。',
  },
  {
    index: '06',
    title: '人工审批与复盘',
    meta: '24h / 7d 复盘',
    detail: 'AI 整理平台发布包与回执，最终批准与发布始终由创作者亲手完成，发布后按 24h / 7d 记录数据复盘。',
  },
]

const modules = [
  {
    path: 'apps/web',
    title: 'Nuxt 4 本地创作工作台',
    detail: '仅监听回环地址，免登录启动。共享 @yunlefun/ui 晴空/夜空设计体系，提供排期、Codex 面板、提词录音与分画幅审片。',
    command: 'pnpm studio',
    link: '/guide/getting-started',
    linkText: '查看快速开始',
  },
  {
    path: 'tools/voiceover',
    title: '离线 MLX 配音与对齐工具',
    detail: 'MIT 开源子工具。面向中文口播沉淀非对称裁静音、吞尾自动门禁、单句热更新与词级时间戳/口型导出。',
    command: 'pnpm voiceover:mlx',
    link: '/product/voiceover-workflow',
    linkText: '查看配音工作流',
  },
  {
    path: 'scripts/video/*',
    title: '可复现视频工程与质检脚本',
    detail: '零锁死单步 CLI：Remotion 起手脚手架、stillness 运动体检、9:16 真机遮挡模拟器与带音画质检的母版回执。',
    command: 'pnpm video:receipt verify --qc',
    link: '/guide/video-engineering',
    linkText: '查看视频工程指南',
  },
  {
    path: 'packages/*-motion',
    title: '2.5D 静止系角色与动效编译',
    detail: '沉淀小云角色三表情系统、WebGL2 静止系局部置换驱动与独立预览舞台，让 2D 立绘在口播中自然呼吸。',
    command: 'pnpm still:motion',
    link: '/product/still-motion-asset-spec',
    linkText: '查看 2.5D 资产规范',
  },
]

const principles = [
  {
    label: 'LOCAL-FIRST',
    title: '控制面全本地，不绑私有云',
    detail: '所有 Campaign 状态、不可变快照、审片意见与回执都存放在本地 .studio/control/，随时可用 Git 与 rclone 掌控。',
  },
  {
    label: 'UNIFIED DESIGN',
    title: '文档、工作台与预览台同源设计',
    detail: '统一基于 @yunlefun/ui 晴空 / 夜空基座与 Studio Variant 语义扩展，明暗模式、品牌标识与 7 态状态色全端一致。',
  },
  {
    label: 'HUMAN GATE',
    title: 'AI 执行单步，人握最终门禁',
    detail: 'Agent 负责脚本整理、渲染与质量体检，但永远不会绕过人工确认自主点击批准、提交发布或推送对外内容。',
  },
  {
    label: 'REAL-DEVICE QC',
    title: '面向中文创作者与真机实战',
    detail: '围绕 B 站 16:9 与抖音/小红书 9:16 实测遮挡安全区、高对比度防糊导出和自然中文口播节奏持续迭代。',
  },
]
</script>

<template>
  <div class="studio-landing">
    <section class="studio-section studio-section--first" aria-labelledby="studio-workbench-title">
      <div class="studio-section__header">
        <p class="studio-eyebrow">
          UNIFIED WORKBENCH PREVIEW
        </p>
        <h2 id="studio-workbench-title" class="studio-section__title">
          一套设计语言，贯通官网文档与本地工作台
        </h2>
        <p class="studio-section__desc">
          官网落地页与本机 Nuxt 4 工作台共享同一套 @yunlefun/ui 晴空 / 夜空基座与 7 维工作流状态色。切换下方视角，直观查看 Studio 的实际运作方式。
        </p>
      </div>

      <div class="studio-window" role="region" aria-label="Studio 工作台交互示意">
        <div class="studio-window__bar">
          <div class="studio-window__brand">
            <span class="studio-window__mark" aria-hidden="true">
              <svg viewBox="0 0 100 70" width="16" height="11" fill="currentColor">
                <path d="m44 35-16.5 9.526V25.474zm30 0a9 9 0 11-18 0 9 9 0 0118 0" />
                <path fill-rule="evenodd" d="M85 0H15v15H0v40h15v15h70V55h15V15H85zm0 15H15v40h70z" clip-rule="evenodd" />
              </svg>
            </span>
            <span class="studio-window__name">YunYouJun Studio</span>
            <code class="studio-window__route">{{ activeTab.route }}</code>
          </div>

          <div class="studio-window__tabs" role="tablist" aria-label="工作台场景切换">
            <button
              v-for="tab in workbenchTabs"
              :key="tab.id"
              type="button"
              role="tab"
              class="studio-window__tab"
              :class="{ 'is-active': tab.id === activeTab.id }"
              :aria-selected="tab.id === activeTab.id"
              @click="activeTabId = tab.id"
            >
              {{ tab.label }}
            </button>
          </div>
        </div>

        <div class="studio-window__body" role="tabpanel">
          <div class="studio-window__main">
            <div class="studio-window__intro">
              <span class="studio-pill" :class="`studio-pill--${activeTab.badgeTone}`">
                {{ activeTab.badge }}
              </span>
              <h3 class="studio-window__headline">
                {{ activeTab.headline }}
              </h3>
              <p class="studio-window__summary">
                {{ activeTab.summary }}
              </p>
            </div>

            <ul class="studio-window__list">
              <li v-for="row in activeTab.rows" :key="row.title" class="studio-window__row">
                <div class="studio-window__row-copy">
                  <strong class="studio-window__row-title">{{ row.title }}</strong>
                  <span class="studio-window__row-meta">{{ row.meta }}</span>
                </div>
                <span class="studio-pill studio-pill--compact" :class="`studio-pill--${row.tone}`">
                  {{ row.status }}
                </span>
              </li>
            </ul>
          </div>

          <aside class="studio-window__console" aria-label="CLI 回执示例">
            <div class="studio-window__console-head">
              <span>CLI RECEIPT</span>
              <code>local-first</code>
            </div>
            <div class="studio-window__console-code">
              <div class="studio-terminal__prompt">
                {{ activeTab.receipt.command }}
              </div>
              <div v-for="line in activeTab.receipt.lines" :key="line">
                {{ line }}
              </div>
            </div>
            <div class="studio-window__console-foot">
              <a class="studio-link" href="/product/design-system/semantic-colors">
                查看设计体系与语义色规范
                <span aria-hidden="true">→</span>
              </a>
            </div>
          </aside>
        </div>
      </div>
    </section>

    <section class="studio-section" aria-labelledby="studio-pipeline-title">
      <div class="studio-section__header">
        <p class="studio-eyebrow">
          END-TO-END WORKFLOW
        </p>
        <h2 id="studio-pipeline-title" class="studio-section__title">
          从一条灵感，到可复现的多平台成片
        </h2>
        <p class="studio-section__desc">
          不靠黑盒提示词抽卡，而是把创作拆成边界清晰的六个阶段，每一步都有文件快照、校验回执和人工确认。
        </p>
      </div>

      <ol class="studio-pipeline">
        <li v-for="step in pipelineSteps" :key="step.index" class="studio-step">
          <div class="studio-step__top">
            <span class="studio-step__num">{{ step.index }}</span>
            <span class="studio-step__meta">{{ step.meta }}</span>
          </div>
          <h3 class="studio-step__title">
            {{ step.title }}
          </h3>
          <p class="studio-step__detail">
            {{ step.detail }}
          </p>
        </li>
      </ol>
    </section>

    <section class="studio-section" aria-labelledby="studio-modules-title">
      <div class="studio-section__header">
        <p class="studio-eyebrow">
          MODULAR ARCHITECTURE
        </p>
        <h2 id="studio-modules-title" class="studio-section__title">
          可拆开复用的开源工具箱
        </h2>
        <p class="studio-section__desc">
          既可以整套跑通个人创作工作台，也可以只取你需要的配音管线、运动体检脚本或 2.5D 动效组件。
        </p>
      </div>

      <div class="studio-modules">
        <article v-for="item in modules" :key="item.path" class="studio-module">
          <div class="studio-module__head">
            <code class="studio-badge">{{ item.path }}</code>
          </div>
          <h3 class="studio-module__title">
            {{ item.title }}
          </h3>
          <p class="studio-module__detail">
            {{ item.detail }}
          </p>
          <div class="studio-module__foot">
            <code class="studio-cmd">$ {{ item.command }}</code>
            <a class="studio-link" :href="item.link">
              {{ item.linkText }}
              <span aria-hidden="true">→</span>
            </a>
          </div>
        </article>
      </div>
    </section>

    <section class="studio-section" aria-labelledby="studio-principles-title">
      <div class="studio-section__header">
        <p class="studio-eyebrow">
          DESIGN BOUNDARIES
        </p>
        <h2 id="studio-principles-title" class="studio-section__title">
          为什么是本地优先 + 工程门禁？
        </h2>
      </div>

      <div class="studio-principles">
        <div v-for="item in principles" :key="item.label" class="studio-principle">
          <span class="studio-principle__label">{{ item.label }}</span>
          <h3 class="studio-principle__title">
            {{ item.title }}
          </h3>
          <p class="studio-principle__detail">
            {{ item.detail }}
          </p>
        </div>
      </div>
    </section>

    <section class="studio-section studio-quickstart" aria-labelledby="studio-quickstart-title">
      <div class="studio-quickstart__content">
        <p class="studio-eyebrow">
          QUICK START
        </p>
        <h2 id="studio-quickstart-title" class="studio-section__title">
          三条命令在本地跑起来
        </h2>
        <p class="studio-section__desc">
          先用预检脚本确认本机 Node、FFmpeg 与可选工具状态，再一行启动回环工作台。MIT 协议，完全开源。
        </p>
        <div class="studio-quickstart__actions">
          <a class="studio-btn studio-btn--primary" href="/guide/getting-started">
            阅读完整快速开始
          </a>
          <a class="studio-btn studio-btn--secondary" href="/guide/video-engineering">
            探索视频工程与质检
          </a>
        </div>
      </div>

      <div class="studio-terminal" role="region" aria-label="本地启动命令示例">
        <div class="studio-terminal__bar">
          <span class="studio-terminal__dots" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          <span class="studio-terminal__title">zsh — YunYouJun/studio</span>
        </div>
        <pre class="studio-terminal__code"><code><span class="studio-terminal__prompt">$</span> pnpm install
<span class="studio-terminal__prompt">$</span> pnpm studio:preflight
<span class="studio-terminal__prompt">$</span> pnpm studio</code></pre>
      </div>
    </section>
  </div>
</template>

<style scoped>
.studio-landing {
  max-width: 1152px;
  margin: 0 auto;
  padding: 24px 24px 64px;
}

@media (min-width: 640px) {
  .studio-landing {
    padding: 32px 48px 80px;
  }
}

@media (min-width: 960px) {
  .studio-landing {
    padding: 40px 64px 96px;
  }
}

.studio-section {
  padding-top: 56px;
  border-top: 1px solid var(--ylf-c-border);
}

.studio-section--first {
  padding-top: 40px;
}

.studio-section + .studio-section {
  margin-top: 56px;
}

.studio-section__header {
  max-width: 720px;
  margin-bottom: 28px;
}

.studio-eyebrow {
  margin: 0 0 8px;
  font-family: var(--ylf-font-mono, ui-monospace, monospace);
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.08em;
  color: var(--ylf-c-brand);
}

.studio-section__title {
  margin: 0;
  padding: 0;
  border: 0;
  font-family: var(--ylf-font-heading);
  font-size: clamp(1.375rem, 2.4vw, 1.875rem);
  font-weight: 700;
  line-height: 1.25;
  letter-spacing: -0.02em;
  color: var(--ylf-c-text);
}

.studio-section__desc {
  margin: 12px 0 0;
  font-size: 15px;
  line-height: 1.65;
  color: var(--ylf-c-text-2);
}

/* Unified Workbench Preview Window */
.studio-window {
  overflow: hidden;
  border: 1px solid var(--ylf-c-border-strong);
  border-radius: var(--ylf-radius-lg, 20px);
  background: var(--ylf-c-surface);
  box-shadow: var(--ylf-shadow-panel, var(--ylf-shadow-control));
}

.studio-window__bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 18px;
  border-bottom: 1px solid var(--ylf-c-border);
  background: var(--ylf-glass-bg, var(--ylf-c-bg-soft));
  backdrop-filter: var(--ylf-glass-blur, blur(14px));
  box-shadow: var(--studio-specular-bevel);
}

.studio-window__brand {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.studio-window__mark {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 24px;
  border-radius: 7px;
  background: var(--ylf-c-brand-soft);
  color: var(--ylf-c-brand);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--ylf-c-brand) 22%, transparent);
}

.studio-window__name {
  font-family: var(--ylf-font-heading);
  font-size: 13.5px;
  font-weight: 700;
  color: var(--ylf-c-text);
}

.studio-window__route {
  display: none;
  padding: 2px 8px;
  border-radius: 6px;
  background: var(--ylf-c-bg-soft);
  color: var(--ylf-c-text-3);
  font-family: var(--ylf-font-mono, ui-monospace, monospace);
  font-size: 11.5px;
}

@media (min-width: 640px) {
  .studio-window__route {
    display: inline-block;
  }
}

.studio-window__tabs {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 4px;
  padding: 3px;
  border: 1px solid var(--ylf-c-border);
  border-radius: var(--ylf-radius-sm);
  background: var(--ylf-c-bg-soft);
}

.studio-window__tab {
  padding: 5px 12px;
  border: 0;
  border-radius: calc(var(--ylf-radius-sm) - 3px);
  background: transparent;
  color: var(--ylf-c-text-2);
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  transition:
    background-color var(--ylf-duration-fast, 160ms),
    color var(--ylf-duration-fast, 160ms),
    box-shadow var(--ylf-duration-fast, 160ms);
}

.studio-window__tab:hover {
  color: var(--ylf-c-text);
}

.studio-window__tab.is-active {
  background: var(--ylf-c-surface);
  color: var(--ylf-c-brand);
  box-shadow: var(--ylf-shadow-control);
}

.studio-window__body {
  display: grid;
  grid-template-columns: 1fr;
  gap: 20px;
  padding: 22px;
}

@media (min-width: 900px) {
  .studio-window__body {
    grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
    gap: 24px;
    padding: 26px;
  }
}

.studio-window__intro {
  margin-bottom: 16px;
}

.studio-window__headline {
  margin: 10px 0 0;
  font-family: var(--ylf-font-heading);
  font-size: 18px;
  font-weight: 700;
  line-height: 1.35;
  color: var(--ylf-c-text);
}

.studio-window__summary {
  margin: 6px 0 0;
  font-size: 14px;
  line-height: 1.6;
  color: var(--ylf-c-text-2);
}

.studio-window__list {
  display: grid;
  gap: 10px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.studio-window__row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 12px 14px;
  border: 1px solid var(--ylf-c-border);
  border-radius: var(--ylf-radius-sm);
  background: var(--ylf-c-bg-soft);
}

.studio-window__row-copy {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}

.studio-window__row-title {
  font-size: 13.5px;
  font-weight: 650;
  color: var(--ylf-c-text);
}

.studio-window__row-meta {
  font-family: var(--ylf-font-mono, ui-monospace, monospace);
  font-size: 11.5px;
  color: var(--ylf-c-text-3);
}

.studio-pill {
  display: inline-flex;
  align-items: center;
  padding: 3px 10px;
  border: 1px solid transparent;
  border-radius: 999px;
  font-family: var(--ylf-font-mono, ui-monospace, monospace);
  font-size: 11.5px;
  font-weight: 600;
  line-height: 1.3;
  white-space: nowrap;
}

.studio-pill--compact {
  padding: 2px 9px;
  font-size: 11px;
}

.studio-pill--signal {
  border-color: color-mix(in srgb, var(--ylf-c-brand) 30%, transparent);
  background: var(--ylf-c-brand-soft);
  color: var(--ylf-c-brand);
}

.studio-pill--draft {
  border-color: color-mix(in srgb, var(--studio-draft) 30%, transparent);
  background: var(--studio-draft-soft);
  color: var(--studio-draft);
}

.studio-pill--warning {
  border-color: color-mix(in srgb, var(--ylf-c-warning) 30%, transparent);
  background: var(--ylf-status-warning-soft);
  color: var(--ylf-c-warning);
}

.studio-pill--info {
  border-color: color-mix(in srgb, var(--ylf-c-info) 30%, transparent);
  background: var(--ylf-status-info-soft);
  color: var(--ylf-c-info);
}

.studio-pill--success {
  border-color: color-mix(in srgb, var(--ylf-c-success) 30%, transparent);
  background: var(--ylf-status-success-soft);
  color: var(--ylf-c-success);
}

.studio-window__console {
  display: flex;
  flex-direction: column;
  border: 1px solid var(--ylf-c-border);
  border-radius: var(--ylf-radius);
  background: var(--ylf-c-bg-soft);
  overflow: hidden;
}

.studio-window__console-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 14px;
  border-bottom: 1px solid var(--ylf-c-border);
  font-family: var(--ylf-font-mono, ui-monospace, monospace);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.06em;
  color: var(--ylf-c-text-3);
}

.studio-window__console-head code {
  padding: 1px 6px;
  border-radius: 4px;
  background: var(--ylf-c-brand-soft);
  color: var(--ylf-c-brand);
}

.studio-window__console-code {
  margin: 0;
  padding: 16px;
  flex: 1;
  overflow-x: auto;
  font-family: var(--ylf-font-mono, ui-monospace, monospace);
  font-size: 12.5px;
  line-height: 1.75;
  color: var(--ylf-c-text);
}

.studio-window__console-foot {
  padding: 12px 16px;
  border-top: 1px solid var(--ylf-c-border);
  background: var(--ylf-c-surface);
}

.studio-pipeline {
  display: grid;
  grid-template-columns: 1fr;
  gap: 16px;
  margin: 0;
  padding: 0;
  list-style: none;
}

@media (min-width: 640px) {
  .studio-pipeline {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (min-width: 960px) {
  .studio-pipeline {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

.studio-step,
.studio-module,
.studio-principle {
  display: flex;
  flex-direction: column;
  padding: 20px;
  border: 1px solid var(--ylf-c-border);
  border-radius: var(--ylf-radius);
  background: var(--ylf-c-surface);
  box-shadow: var(--ylf-shadow-control);
  transition:
    border-color var(--ylf-duration-fast, 160ms),
    background-color var(--ylf-duration-fast, 160ms),
    transform var(--ylf-duration-fast, 160ms);
}

.studio-step:hover,
.studio-module:hover {
  border-color: var(--ylf-c-brand);
  background: var(--ylf-c-surface-raised);
  transform: translateY(var(--ylf-hover-lift, -1px));
}

.studio-step__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
}

.studio-step__num {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 30px;
  height: 24px;
  padding: 0 8px;
  border-radius: 999px;
  background: var(--ylf-c-brand-soft);
  color: var(--ylf-c-brand);
  font-family: var(--ylf-font-mono, ui-monospace, monospace);
  font-size: 12px;
  font-weight: 700;
}

.studio-step__meta {
  font-family: var(--ylf-font-mono, ui-monospace, monospace);
  font-size: 12px;
  color: var(--ylf-c-text-3);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.studio-step__title,
.studio-module__title,
.studio-principle__title {
  margin: 0;
  font-family: var(--ylf-font-heading);
  font-size: 16px;
  font-weight: 650;
  line-height: 1.4;
  color: var(--ylf-c-text);
}

.studio-step__detail,
.studio-module__detail,
.studio-principle__detail {
  margin: 8px 0 0;
  font-size: 14px;
  line-height: 1.65;
  color: var(--ylf-c-text-2);
}

.studio-modules {
  display: grid;
  grid-template-columns: 1fr;
  gap: 16px;
}

@media (min-width: 768px) {
  .studio-modules {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.studio-module__head {
  margin-bottom: 10px;
}

.studio-badge {
  display: inline-block;
  padding: 2px 8px;
  border: 1px solid var(--ylf-c-border);
  border-radius: var(--ylf-radius-sm);
  background: var(--ylf-c-bg-soft);
  color: var(--ylf-c-brand);
  font-family: var(--ylf-font-mono, ui-monospace, monospace);
  font-size: 12px;
  font-weight: 600;
}

.studio-module__foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: auto;
  padding-top: 16px;
}

.studio-cmd {
  padding: 4px 10px;
  border-radius: var(--ylf-radius-sm);
  background: var(--ylf-c-bg-soft);
  color: var(--ylf-c-text-2);
  font-family: var(--ylf-font-mono, ui-monospace, monospace);
  font-size: 12px;
}

.studio-link {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 13px;
  font-weight: 600;
  color: var(--ylf-c-brand);
  text-decoration: none;
}

.studio-link:hover {
  color: var(--ylf-c-brand-hover);
  text-decoration: underline;
}

.studio-principles {
  display: grid;
  grid-template-columns: 1fr;
  gap: 16px;
}

@media (min-width: 640px) {
  .studio-principles {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.studio-principle__label {
  margin-bottom: 8px;
  font-family: var(--ylf-font-mono, ui-monospace, monospace);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: var(--ylf-c-text-3);
}

.studio-quickstart {
  display: grid;
  grid-template-columns: 1fr;
  gap: 24px;
  align-items: center;
}

@media (min-width: 860px) {
  .studio-quickstart {
    grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
    gap: 36px;
  }
}

.studio-quickstart__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 22px;
}

.studio-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 10px 18px;
  border: 1px solid transparent;
  border-radius: var(--ylf-radius-sm);
  font-size: 14px;
  font-weight: 600;
  line-height: 1.2;
  text-decoration: none;
  transition:
    border-color var(--ylf-duration-fast, 160ms),
    background-color var(--ylf-duration-fast, 160ms),
    color var(--ylf-duration-fast, 160ms);
}

.studio-btn--primary {
  background: var(--ylf-c-brand);
  color: var(--ylf-c-text-on-accent);
  box-shadow: var(--ylf-glow-brand);
}

.studio-btn--primary:hover {
  background: var(--ylf-c-brand-hover);
  color: var(--ylf-c-text-on-accent);
}

.studio-btn--secondary {
  border-color: var(--ylf-c-border-strong);
  background: var(--ylf-c-surface);
  color: var(--ylf-c-text);
}

.studio-btn--secondary:hover {
  border-color: var(--ylf-c-brand);
  background: var(--ylf-c-surface-raised);
  color: var(--ylf-c-brand);
}

.studio-terminal {
  overflow: hidden;
  border: 1px solid var(--ylf-c-border-strong);
  border-radius: var(--ylf-radius);
  background: var(--ylf-c-bg-soft);
  box-shadow: var(--ylf-shadow-control);
}

.studio-terminal__bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 14px;
  border-bottom: 1px solid var(--ylf-c-border);
  background: var(--ylf-c-surface);
}

.studio-terminal__dots {
  display: inline-flex;
  gap: 6px;
}

.studio-terminal__dots i {
  display: block;
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: var(--ylf-c-border-strong);
}

.studio-terminal__title {
  font-family: var(--ylf-font-mono, ui-monospace, monospace);
  font-size: 12px;
  color: var(--ylf-c-text-3);
}

.studio-terminal__code {
  margin: 0;
  padding: 18px 20px;
  overflow-x: auto;
  font-family: var(--ylf-font-mono, ui-monospace, monospace);
  font-size: 13.5px;
  line-height: 1.85;
  color: var(--ylf-c-text);
}

.studio-terminal__prompt {
  color: var(--ylf-c-brand);
  user-select: none;
}

@media (prefers-reduced-motion: reduce) {
  .studio-step,
  .studio-module,
  .studio-principle,
  .studio-window__tab,
  .studio-btn {
    transition: none;
    transform: none;
  }
}
</style>
