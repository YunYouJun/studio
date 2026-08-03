<script setup lang="ts">
import { Blocks, ChartNoAxesGantt, Clapperboard, FolderOpen, LogOut, RadioTower } from '@lucide/vue'
import { NuxtLink } from '#components'
import { navigateTo, useRoute, useUserSession } from '#imports'

const route = useRoute()
const { clear, user } = useUserSession()

function isCurrent(path: string): boolean {
  return route.path === path
}

async function signOut(): Promise<void> {
  await clear()
  await navigateTo('/login')
}
</script>

<template>
  <aside class="studio-sidebar">
    <div class="studio-brand">
      <span class="brand-mark" aria-hidden="true">
        <span />
      </span>
      <div>
        <p class="utility-label text-[#68708b]">
          YunYouJun
        </p>
        <p class="brand-name">
          Studio
        </p>
      </div>
    </div>

    <nav class="studio-nav" aria-label="主导航">
      <NuxtLink class="nav-link focus-ring" :class="{ active: isCurrent('/') }" to="/">
        <span class="nav-glyph"><ChartNoAxesGantt :size="16" /></span>
        控制台
      </NuxtLink>
      <NuxtLink class="nav-link focus-ring" :class="{ active: isCurrent('/skills') }" to="/skills">
        <span class="nav-glyph"><Blocks :size="16" /></span>
        Skill 用例
      </NuxtLink>
      <NuxtLink class="nav-link focus-ring" :class="{ active: isCurrent('/assets') }" to="/assets">
        <span class="nav-glyph"><FolderOpen :size="16" /></span>
        素材引用
      </NuxtLink>
      <NuxtLink class="nav-link focus-ring" :class="{ active: isCurrent('/publications') }" to="/publications">
        <span class="nav-glyph"><Clapperboard :size="16" /></span>
        发布管理
      </NuxtLink>
      <button class="nav-link mobile-signout focus-ring" type="button" @click="signOut">
        <LogOut :size="16" />
        退出
      </button>
    </nav>

    <div class="sidebar-foot">
      <div class="system-state">
        <span class="state-light"><RadioTower :size="12" /></span>
        <div>
          <p class="utility-label text-[#7a8198]">
            Personal session
          </p>
          <p>{{ user?.name || user?.handle || 'YunYouJun' }}</p>
        </div>
      </div>
      <button class="sidebar-signout focus-ring" type="button" @click="signOut">
        退出 Studio
      </button>
      <p class="sidebar-note">
        凭据、运行数据与草稿只留在私有工作台。
      </p>
    </div>
  </aside>
</template>
