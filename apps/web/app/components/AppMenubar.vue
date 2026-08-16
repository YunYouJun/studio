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
  Moon,
  RadioTower,
  Sun,
} from '@lucide/vue'
import { NuxtLink } from '#components'
import { computed, navigateTo, useRoute, useRuntimeConfig, useUserSession } from '#imports'
import { useStudioTheme } from '../composables/useStudioTheme'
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
const { clear, user } = useUserSession()
const { theme, toggleTheme } = useStudioTheme()

const displayName = computed(() => user.value?.name || user.value?.handle || 'YunYouJun')
const driveOrigin = computed(() => String(config.public.driveOrigin))
const creationCurrent = computed(() => isCurrent('/', '/series') || route.path.startsWith('/campaigns/'))

function isCurrent(...paths: string[]): boolean {
  return paths.includes(route.path)
}

async function goTo(path: string): Promise<void> {
  await navigateTo(path)
}

async function signOut(): Promise<void> {
  await clear()
  await navigateTo('/login')
}
</script>

<template>
  <header class="studio-topbar">
    <NuxtLink class="studio-brand topbar-brand" to="/" aria-label="返回 Studio 控制台">
      <span class="brand-mark" aria-hidden="true"><span /></span>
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
          <MenubarLabel>Creation</MenubarLabel>
          <MenubarItem :current="isCurrent('/')" @select="goTo('/')">
            <ChartNoAxesGantt :size="15" />
            <span>创作控制台</span>
            <Check v-if="isCurrent('/')" class="menu-check" :size="14" />
            <MenubarShortcut>01</MenubarShortcut>
          </MenubarItem>
          <MenubarItem :current="isCurrent('/series')" @select="goTo('/series')">
            <LibraryBig :size="15" />
            <span>内容专栏</span>
            <Check v-if="isCurrent('/series')" class="menu-check" :size="14" />
            <MenubarShortcut>02</MenubarShortcut>
          </MenubarItem>
        </MenubarContent>
      </MenubarMenu>

      <MenubarMenu>
        <MenubarTrigger :class="{ 'is-current': isCurrent('/skills', '/assets') }">
          能力
        </MenubarTrigger>
        <MenubarContent>
          <MenubarLabel>Capability & assets</MenubarLabel>
          <MenubarItem :current="isCurrent('/skills')" @select="goTo('/skills')">
            <Blocks :size="15" />
            <span>Skill 用例</span>
            <Check v-if="isCurrent('/skills')" class="menu-check" :size="14" />
            <MenubarShortcut>03</MenubarShortcut>
          </MenubarItem>
          <MenubarItem :current="isCurrent('/assets')" @select="goTo('/assets')">
            <FolderOpen :size="15" />
            <span>素材引用</span>
            <Check v-if="isCurrent('/assets')" class="menu-check" :size="14" />
            <MenubarShortcut>04</MenubarShortcut>
          </MenubarItem>
          <MenubarSeparator />
          <MenubarItem as-child>
            <a :href="driveOrigin" rel="noreferrer" target="_blank">
              <ExternalLink :size="15" />
              <span>打开 Drive</span>
              <MenubarShortcut>↗</MenubarShortcut>
            </a>
          </MenubarItem>
        </MenubarContent>
      </MenubarMenu>

      <MenubarMenu>
        <MenubarTrigger :class="{ 'is-current': isCurrent('/publications') }">
          发布
        </MenubarTrigger>
        <MenubarContent>
          <MenubarLabel>Distribution</MenubarLabel>
          <MenubarItem :current="isCurrent('/publications')" @select="goTo('/publications')">
            <Clapperboard :size="15" />
            <span>发布管理</span>
            <Check v-if="isCurrent('/publications')" class="menu-check" :size="14" />
            <MenubarShortcut>05</MenubarShortcut>
          </MenubarItem>
        </MenubarContent>
      </MenubarMenu>

      <MenubarMenu>
        <MenubarTrigger :class="{ 'is-current': isCurrent('/help') }">
          帮助
        </MenubarTrigger>
        <MenubarContent>
          <MenubarLabel>Studio manual</MenubarLabel>
          <MenubarItem :current="isCurrent('/help')" @select="goTo('/help')">
            <BookOpenText :size="15" />
            <span>工作流与安全边界</span>
            <Check v-if="isCurrent('/help')" class="menu-check" :size="14" />
            <MenubarShortcut>?</MenubarShortcut>
          </MenubarItem>
        </MenubarContent>
      </MenubarMenu>
    </Menubar>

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

    <div class="topbar-session" title="个人会话已连接">
      <RadioTower :size="13" />
      <span>SESSION</span>
    </div>

    <Menubar class="studio-account-menu" aria-label="账户菜单">
      <MenubarMenu>
        <MenubarTrigger class="account-trigger" aria-label="打开账户菜单">
          <CircleUserRound :size="16" />
          <span>{{ displayName }}</span>
          <ChevronDown :size="13" />
        </MenubarTrigger>
        <MenubarContent align="end">
          <MenubarLabel>Personal session</MenubarLabel>
          <div class="menu-session-card">
            <span class="state-light" />
            <div>
              <strong>{{ displayName }}</strong>
              <span>UID allowlist verified</span>
            </div>
          </div>
          <MenubarSeparator />
          <MenubarItem variant="danger" @select="signOut">
            <LogOut :size="15" />
            <span>退出 Studio</span>
          </MenubarItem>
        </MenubarContent>
      </MenubarMenu>
    </Menubar>
  </header>
</template>
