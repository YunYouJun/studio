<script setup lang="ts">
import { NuxtLink } from '#components'
import { useRoute } from '#imports'

const route = useRoute()

function isCurrent(path: string): boolean {
  return route.path === path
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
        <span class="nav-glyph">⌁</span>
        发射台
      </NuxtLink>
      <NuxtLink class="nav-link focus-ring" :class="{ active: isCurrent('/skills') }" to="/skills">
        <span class="nav-glyph">✦</span>
        Skill 用例
      </NuxtLink>
    </nav>

    <div class="sidebar-foot">
      <div class="system-state">
        <span class="state-light" />
        <div>
          <p class="utility-label text-[#7a8198]">
            System
          </p>
          <p>本地演示模式</p>
        </div>
      </div>
      <p class="sidebar-note">
        凭据、运行数据与草稿只留在私有工作台。
      </p>
    </div>
  </aside>
</template>
