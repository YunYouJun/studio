<script setup lang="ts">
import type { Component } from 'vue'
import { ArrowRight, Braces, FileLock2, RadioTower, ShieldCheck } from '@lucide/vue'
import { NuxtLink } from '#components'

interface WorkflowStep {
  description: string
  detail: string
  icon: Component
  id: string
  label: string
  title: string
}

const workflowSteps: WorkflowStep[] = [
  {
    id: 'prepare',
    label: 'Prepare',
    title: '固定内容',
    description: '标题、正文、标签、CTA 与素材共同生成不可变内容哈希。',
    detail: '任何内容或素材变化都会产生新的事实版本，旧批准不会被新版本继承。',
    icon: Braces,
  },
  {
    id: 'approve',
    label: 'Approve',
    title: '人工确认',
    description: '批准记录绑定用户、平台、Campaign revision，并在 30 分钟后过期。',
    detail: '批准是一份有时限的执行许可，不是 Campaign 的永久状态。',
    icon: ShieldCheck,
  },
  {
    id: 'publish',
    label: 'Publish adapter',
    title: '受控执行',
    description: '平台 Adapter 只能消费仍有效的批准；失败必须写回可审计回执。',
    detail: '平台结果、失败原因和最终 URL 都回到 Studio，形成完整的执行记录。',
    icon: RadioTower,
  },
]
</script>

<template>
  <div class="page-stack help-page">
    <header class="help-header">
      <div class="help-heading">
        <p class="help-kicker">
          <FileLock2 :size="14" />
          Studio manual / distribution
        </p>
        <h1>发布工作流</h1>
        <p>从内容定稿到平台执行，Studio 把每一次发布拆成三个可验证、可追溯的控制点。</p>
      </div>

      <div class="help-policy" aria-label="发布策略">
        <span class="help-policy-light" />
        <div>
          <span>Active policy</span>
          <strong>Approval gated</strong>
        </div>
        <code>TTL 30:00</code>
      </div>
    </header>

    <div class="help-workspace">
      <aside class="help-index" aria-label="本页目录">
        <span class="help-index-label">On this page</span>
        <a v-for="(step, index) in workflowSteps" :key="step.id" :href="`#${step.id}`">
          <span>{{ String(index + 1).padStart(2, '0') }}</span>
          {{ step.title }}
        </a>
      </aside>

      <main class="help-document">
        <section
          v-for="(step, index) in workflowSteps"
          :id="step.id"
          :key="step.id"
          class="help-step"
        >
          <div class="help-step-rail" aria-hidden="true">
            <span>{{ String(index + 1).padStart(2, '0') }}</span>
            <i />
          </div>
          <div class="help-step-icon" aria-hidden="true">
            <component :is="step.icon" :size="19" />
          </div>
          <div class="help-step-copy">
            <span>{{ step.label }}</span>
            <h2>{{ step.title }}</h2>
            <p>{{ step.description }}</p>
            <small>{{ step.detail }}</small>
          </div>
        </section>

        <footer class="help-footer">
          <div>
            <span>Ready to operate</span>
            <strong>规则在帮助里，操作留在工作台。</strong>
          </div>
          <NuxtLink class="help-action focus-ring" to="/publications">
            打开发布管理
            <ArrowRight :size="15" />
          </NuxtLink>
        </footer>
      </main>
    </div>
  </div>
</template>

<style scoped>
.help-page {
  display: grid;
  gap: 18px;
}

.help-header {
  display: grid;
  min-height: 190px;
  align-items: end;
  gap: 32px;
  padding: clamp(26px, 3.4vw, 44px);
  border: 1px solid var(--line);
  border-radius: 7px;
  background:
    linear-gradient(90deg, transparent 49px, rgb(var(--interactive-rgb) / 0.055) 50px, transparent 51px),
    linear-gradient(0deg, transparent 49px, rgb(var(--interactive-rgb) / 0.055) 50px, transparent 51px),
    var(--surface);
  background-size: 50px 50px;
  grid-template-columns: minmax(0, 1fr) auto;
}

.help-heading {
  max-width: 720px;
}

.help-kicker,
.help-policy span,
.help-policy code,
.help-index,
.help-step-copy > span,
.help-footer span {
  font-family: 'IBM Plex Mono', 'SFMono-Regular', Consolas, monospace;
  text-transform: uppercase;
  letter-spacing: 0.1em;
}

.help-kicker {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  color: var(--ink-faint);
  font-size: 0.53rem;
}

.help-kicker svg {
  color: var(--signal);
}

.help-heading h1 {
  margin: 19px 0 0;
  font-family: 'IBM Plex Mono', 'PingFang SC', monospace;
  font-size: clamp(2.2rem, 5vw, 4.15rem);
  font-weight: 540;
  letter-spacing: -0.075em;
  line-height: 0.95;
}

.help-heading > p:last-child {
  max-width: 610px;
  margin: 18px 0 0;
  color: var(--ink-soft);
  font-size: 0.76rem;
  line-height: 1.75;
}

.help-policy {
  display: grid;
  min-width: 245px;
  align-items: center;
  gap: 11px;
  padding: 13px 14px;
  border: 1px solid var(--line-strong);
  border-radius: 4px;
  background: var(--panel-background);
  grid-template-columns: auto minmax(0, 1fr) auto;
  box-shadow: 0 12px 26px rgb(0 0 0 / 0.06);
}

.help-policy-light {
  width: 7px;
  height: 7px;
  background: var(--success);
  box-shadow: 0 0 0 4px rgb(var(--success-rgb) / 0.1);
}

.help-policy div {
  display: grid;
  gap: 3px;
}

.help-policy span,
.help-policy code {
  color: var(--ink-faint);
  font-size: 0.47rem;
}

.help-policy strong {
  font-family: 'IBM Plex Mono', monospace;
  font-size: 0.65rem;
  font-weight: 580;
}

.help-policy code {
  padding: 5px 6px;
  border: 1px solid var(--line);
  border-radius: 2px;
  background: var(--control-background);
}

.help-workspace {
  display: grid;
  align-items: start;
  gap: 18px;
  grid-template-columns: 210px minmax(0, 1fr);
}

.help-index {
  position: sticky;
  top: 66px;
  display: grid;
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: 5px;
  background: var(--panel-background);
  font-size: 0.56rem;
}

.help-index-label {
  padding: 12px 14px;
  border-bottom: 1px solid var(--line);
  color: var(--ink-faint);
  font-size: 0.48rem;
}

.help-index a {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 14px;
  color: var(--ink-soft);
  transition: color 120ms ease, background 120ms ease;
}

.help-index a:hover {
  color: var(--ink);
  background: var(--control-hover);
}

.help-index a span {
  color: var(--workspace-accent);
}

.help-document {
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: 5px;
  background: var(--surface);
}

.help-step {
  display: grid;
  min-height: 184px;
  scroll-margin-top: 70px;
  border-bottom: 1px solid var(--line);
  grid-template-columns: 50px 68px minmax(0, 1fr);
}

.help-step-rail {
  display: flex;
  align-items: center;
  flex-direction: column;
  border-right: 1px solid var(--line);
  color: var(--ink-faint);
  background: var(--control-background);
  font-family: 'IBM Plex Mono', monospace;
  font-size: 0.52rem;
}

.help-step-rail span {
  padding-top: 27px;
}

.help-step-rail i {
  width: 1px;
  flex: 1;
  margin-top: 14px;
  background: var(--line-strong);
}

.help-step:last-of-type .help-step-rail i {
  background: linear-gradient(var(--line-strong), transparent);
}

.help-step-icon {
  display: grid;
  width: 34px;
  height: 34px;
  margin: 25px auto 0;
  place-items: center;
  border: 1px solid rgb(var(--workspace-accent-rgb) / 0.32);
  color: var(--workspace-accent);
  background: rgb(var(--workspace-accent-rgb) / 0.07);
}

.help-step-copy {
  max-width: 820px;
  padding: 25px 32px 29px 4px;
}

.help-step-copy > span,
.help-footer span {
  color: var(--ink-faint);
  font-size: 0.49rem;
}

.help-step-copy h2 {
  margin: 11px 0 0;
  font-size: 1.08rem;
  font-weight: 640;
}

.help-step-copy p {
  margin: 11px 0 0;
  color: var(--ink);
  font-size: 0.75rem;
  line-height: 1.65;
}

.help-step-copy small {
  display: block;
  margin-top: 13px;
  padding-top: 13px;
  border-top: 1px dashed var(--line);
  color: var(--ink-soft);
  font-size: 0.65rem;
  line-height: 1.65;
}

.help-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  padding: 20px 24px;
  background: var(--surface-muted);
}

.help-footer div {
  display: grid;
  gap: 6px;
}

.help-footer strong {
  font-size: 0.72rem;
}

.help-action {
  display: inline-flex;
  min-height: 34px;
  align-items: center;
  gap: 8px;
  padding: 0 12px;
  border: 1px solid var(--line-strong);
  border-radius: 3px;
  color: var(--ink);
  background: var(--surface);
  font-family: 'IBM Plex Mono', 'PingFang SC', monospace;
  font-size: 0.62rem;
  transition: border-color 120ms ease, background 120ms ease;
}

.help-action:hover {
  border-color: var(--workspace-accent);
  background: var(--control-hover);
}

@media (max-width: 820px) {
  .help-header,
  .help-workspace {
    grid-template-columns: 1fr;
  }

  .help-policy {
    width: min(100%, 300px);
  }

  .help-index {
    position: static;
    display: flex;
    overflow-x: auto;
  }

  .help-index-label {
    display: none;
  }

  .help-index a {
    min-width: max-content;
  }
}

@media (max-width: 560px) {
  .help-header {
    min-height: 0;
    padding: 22px;
  }

  .help-step {
    grid-template-columns: 38px 48px minmax(0, 1fr);
  }

  .help-step-icon {
    width: 28px;
    height: 28px;
  }

  .help-step-copy {
    padding: 24px 18px 25px 2px;
  }

  .help-footer {
    align-items: flex-start;
    flex-direction: column;
  }
}
</style>
