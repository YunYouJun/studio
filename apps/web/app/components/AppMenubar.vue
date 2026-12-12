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
  Mic,
  Moon,
  Palette,
  Sun,
} from '@lucide/vue'
import { NuxtLink } from '#components'
import { computed, navigateTo, useRoute, useRuntimeConfig } from '#imports'
import { useStudioTheme } from '../composables/useStudioTheme'
import { useStudioUser } from '../composables/useStudioUser'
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
const { user } = useStudioUser()
const { theme, toggleTheme } = useStudioTheme()

const displayName = computed(() => user.value.name || user.value.handle || 'YunYouJun')
const driveOrigin = computed(() => String(config.public.driveOrigin))
const creationCurrent = computed(() => (
  isCurrent('/', '/series', '/creative', '/style')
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
              <span>本地工作台</span>
            </div>
          </div>
        </MenubarContent>
      </MenubarMenu>
    </Menubar>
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
</style>
