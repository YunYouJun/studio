<script setup lang="ts">
import {
  Blocks,
  BookOpenText,
  ChartNoAxesGantt,
  Check,
  ChevronDown,
  CircleUserRound,
  Clapperboard,
  ExternalLink,
  FolderOpen,
  LibraryBig,
  LogOut,
  Mic,
  Moon,
  Palette,
  Search,
  Smartphone,
  Sun,
  Wrench,
} from '@lucide/vue'
import { NuxtLink } from '#components'
import { computed, navigateTo, shallowRef, useRoute, useRuntimeConfig } from '#imports'
import { useStudioTheme } from '../composables/useStudioTheme'
import { useStudioUser } from '../composables/useStudioUser'
import StudioCommandPalette from './StudioCommandPalette.vue'
import {
  Menubar,
  MenubarContent,
  MenubarItem,
  MenubarLabel,
  MenubarMenu,
  MenubarSeparator,
  MenubarShortcut,
  MenubarTrigger,
} from './ui/menubar'

const route = useRoute()
const config = useRuntimeConfig()
const { accountEnabled, user } = useStudioUser()
const { theme, toggleTheme } = useStudioTheme()

const displayName = computed(() => user.value?.name || user.value?.handle || (accountEnabled ? '云乐坊账号' : 'YunYouJun'))
const docsOrigin = computed(() => String(config.public.docsOrigin))
const driveOrigin = computed(() => String(config.public.driveOrigin))
const paletteOpen = shallowRef(false)
const logoutForm = shallowRef<HTMLFormElement>()
const creationCurrent = computed(() => (
  isCurrent('/', '/review', '/series', '/creative', '/style', '/portrait-preview')
  || route.path.startsWith('/campaigns/')
  || route.path.startsWith('/recordings')
  || route.path.startsWith('/projects')
))

function isCurrent(...paths: string[]): boolean {
  return paths.includes(route.path)
}

async function goTo(path: string): Promise<void> {
  await navigateTo(path)
}
</script>

<template>
  <header class="studio-topbar">
    <NuxtLink class="studio-brand topbar-brand" to="/" aria-label="返回 Studio 控制台">
      <span class="brand-mark brand-mark--studio" aria-hidden="true">
        <svg viewBox="0 0 100 70" width="18" height="13" fill="currentColor">
          <path d="m44 35-16.5 9.526V25.474zm30 0a9 9 0 11-18 0 9 9 0 0118 0" />
          <path fill-rule="evenodd" d="M85 0H15v15H0v40h15v15h70V55h15V15H85zm0 15H15v40h70z" clip-rule="evenodd" />
        </svg>
      </span>
      <div class="brand-meta">
        <p class="utility-label">
          YunYouJun
        </p>
        <p class="brand-name">
          Studio
        </p>
      </div>
    </NuxtLink>

    <Menubar class="studio-command-menu" aria-label="Studio 主菜单">
      <MenubarMenu>
        <MenubarTrigger :class="{ 'is-current': creationCurrent }">
          创作
        </MenubarTrigger>
        <MenubarContent>
          <MenubarLabel>创作空间</MenubarLabel>
          <MenubarItem :current="isCurrent('/review')" @select="goTo('/review')">
            <Clapperboard :size="15" />
            <span>审片与调用轨迹</span>
            <Check v-if="isCurrent('/review')" class="menu-check" :size="14" />
          </MenubarItem>
          <MenubarItem :current="isCurrent('/')" @select="goTo('/')">
            <ChartNoAxesGantt :size="15" />
            <span>创作控制台</span>
            <Check v-if="isCurrent('/')" class="menu-check" :size="14" />
          </MenubarItem>
          <MenubarItem :current="isCurrent('/creative')" @select="goTo('/creative')">
            <BookOpenText :size="15" />
            <span>飞书创作库</span>
            <Check v-if="isCurrent('/creative')" class="menu-check" :size="14" />
          </MenubarItem>
          <MenubarItem :current="isCurrent('/series')" @select="goTo('/series')">
            <LibraryBig :size="15" />
            <span>内容专栏</span>
            <Check v-if="isCurrent('/series')" class="menu-check" :size="14" />
          </MenubarItem>
          <MenubarItem :current="isCurrent('/style')" @select="goTo('/style')">
            <Palette :size="15" />
            <span>视频风格</span>
            <Check v-if="isCurrent('/style')" class="menu-check" :size="14" />
          </MenubarItem>
          <MenubarItem :current="isCurrent('/portrait-preview')" @select="goTo('/portrait-preview')">
            <Smartphone :size="15" />
            <span>竖屏预览</span>
            <Check v-if="isCurrent('/portrait-preview')" class="menu-check" :size="14" />
          </MenubarItem>
          <MenubarItem :current="route.path.startsWith('/recordings')" @select="goTo('/recordings')">
            <Mic :size="15" />
            <span>录音工作台</span>
            <Check v-if="route.path.startsWith('/recordings')" class="menu-check" :size="14" />
          </MenubarItem>
        </MenubarContent>
      </MenubarMenu>

      <MenubarMenu>
        <MenubarTrigger :class="{ 'is-current': isCurrent('/skills', '/assets') }">
          能力
        </MenubarTrigger>
        <MenubarContent>
          <MenubarLabel>工具与素材</MenubarLabel>
          <MenubarItem :current="isCurrent('/skills')" @select="goTo('/skills')">
            <Blocks :size="15" />
            <span>技能用例</span>
            <Check v-if="isCurrent('/skills')" class="menu-check" :size="14" />
          </MenubarItem>
          <MenubarItem :current="isCurrent('/assets')" @select="goTo('/assets')">
            <FolderOpen :size="15" />
            <span>素材引用</span>
            <Check v-if="isCurrent('/assets')" class="menu-check" :size="14" />
          </MenubarItem>
          <MenubarSeparator />
          <MenubarItem as-child>
            <a :href="docsOrigin" rel="noreferrer" target="_blank">
              <BookOpenText :size="15" />
              <span>文档与落地页</span>
              <MenubarShortcut>↗</MenubarShortcut>
            </a>
          </MenubarItem>
          <MenubarItem as-child>
            <a :href="driveOrigin" rel="noreferrer" target="_blank">
              <ExternalLink :size="15" />
              <span>打开云盘</span>
              <MenubarShortcut>↗</MenubarShortcut>
            </a>
          </MenubarItem>
        </MenubarContent>
      </MenubarMenu>
    </Menubar>

    <nav class="topbar-direct-nav" aria-label="快捷导航">
      <NuxtLink
        class="ui-menubar-trigger topbar-direct-link focus-ring"
        :class="{ 'is-current': route.path.startsWith('/tools') }"
        :aria-current="route.path.startsWith('/tools') ? 'page' : undefined"
        to="/tools"
      >
        <Wrench :size="14" />
        工具台
      </NuxtLink>

      <NuxtLink
        class="ui-menubar-trigger topbar-direct-link focus-ring"
        :class="{ 'is-current': isCurrent('/publications') }"
        :aria-current="isCurrent('/publications') ? 'page' : undefined"
        to="/publications"
      >
        <Clapperboard :size="14" />
        发布
      </NuxtLink>

      <NuxtLink
        class="ui-menubar-trigger topbar-direct-link focus-ring"
        :class="{ 'is-current': isCurrent('/help') }"
        :aria-current="isCurrent('/help') ? 'page' : undefined"
        to="/help"
      >
        <BookOpenText :size="14" />
        帮助
      </NuxtLink>
    </nav>

    <button
      class="topbar-command-trigger focus-ring"
      type="button"
      aria-label="打开工具与页面快速索引 (⌘K)"
      title="快速搜索工具与页面 (⌘K)"
      @click="paletteOpen = true"
    >
      <Search :size="14" />
      <span>搜索工具</span>
      <kbd>⌘K</kbd>
    </button>

    <button
      class="theme-toggle focus-ring"
      type="button"
      :aria-label="theme === 'dark' ? '切换为浅色模式' : '切换为暗色模式'"
      :title="theme === 'dark' ? '切换为浅色模式' : '切换为暗色模式'"
      @click="toggleTheme"
    >
      <Sun v-if="theme === 'dark'" :size="15" />
      <Moon v-else :size="15" />
    </button>

    <Menubar class="studio-account-menu" aria-label="账户菜单">
      <MenubarMenu>
        <MenubarTrigger class="account-trigger" aria-label="打开账户菜单">
          <CircleUserRound :size="16" />
          <span>{{ displayName }}</span>
          <ChevronDown :size="13" />
        </MenubarTrigger>
        <MenubarContent align="end">
          <MenubarLabel>当前账号</MenubarLabel>
          <div class="menu-session-card">
            <span class="state-light" />
            <div>
              <strong>{{ displayName }}</strong>
              <span>{{ accountEnabled ? '云乐坊账号' : '本地工作台' }}</span>
            </div>
          </div>
          <MenubarItem v-if="accountEnabled" @select="logoutForm?.requestSubmit()">
            <LogOut :size="15" />
            <span>退出 Studio</span>
          </MenubarItem>
        </MenubarContent>
      </MenubarMenu>
    </Menubar>
    <form v-if="accountEnabled" ref="logoutForm" action="/api/session/logout" method="post" hidden />
    <StudioCommandPalette v-model:open="paletteOpen" />
  </header>
</template>

<style scoped>
.studio-command-menu {
  margin-right: 0;
}

.topbar-direct-nav {
  display: flex;
  align-items: center;
  gap: var(--space-1);
  margin-right: auto;
}

.topbar-direct-link {
  cursor: pointer;
}

.topbar-command-trigger {
  display: inline-flex;
  height: var(--control-height-sm);
  align-items: center;
  gap: 7px;
  padding: 0 9px;
  border: 1px solid var(--chrome-line);
  border-radius: var(--radius-sm);
  color: var(--chrome-muted);
  background: var(--surface);
  font-size: var(--text-xs);
  cursor: pointer;
  transition: background-color 90ms ease, color 90ms ease, border-color 90ms ease;
}

.topbar-command-trigger:hover {
  border-color: var(--line-strong);
  color: var(--chrome-ink);
  background: var(--chrome-surface);
}

.topbar-command-trigger kbd {
  padding: 1px 5px;
  border: 1px solid var(--line);
  border-radius: 4px;
  color: var(--chrome-faint);
  background: var(--surface-subtle);
  font-family: var(--font-mono);
  font-size: 0.68rem;
}

@media (max-width: 720px) {
  .topbar-command-trigger span,
  .topbar-command-trigger kbd {
    display: none;
  }
}

@media (max-width: 540px) {
  .topbar-direct-nav { gap: 0; }
  .topbar-direct-link { padding-inline: 5px; }
  .topbar-direct-link svg, .account-trigger span, .account-trigger svg:last-child { display: none; }
  .topbar-command-trigger { padding-inline: 6px; }
}

@media (max-width: 370px) {
  .studio-topbar { gap: 1px; padding-inline: 3px; }
  .studio-topbar :deep(.ui-menubar-trigger) {
    padding-inline: 4px;
    font-size: var(--text-xs);
    white-space: nowrap;
  }
}
</style>
