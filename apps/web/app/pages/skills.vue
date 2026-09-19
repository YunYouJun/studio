<script setup lang="ts">
import { skillRecipes } from '@yunyoujun/studio-core'
import { NuxtLink } from '#components'
import { useSeoMeta } from '#imports'
import SkillCard from '../components/SkillCard.vue'

useSeoMeta({
  title: 'Skill 用例',
  description: '查看 Studio 可调用的创作运营 skills 与回执边界。',
})
</script>

<template>
  <div class="page-stack skills-page">
    <header class="skills-hero">
      <div>
        <p class="utility-label">
          Capability directory
        </p>
        <h1>把流程做成<br><em>可交付的动作。</em></h1>
      </div>
      <div class="skills-manifesto">
        <p>
          Skill 是可替换的执行器，不是第二套内容数据库。它收到有限输入，完成一个动作，并返回可审计的 receipt。
        </p>
        <NuxtLink class="text-action focus-ring" to="/">
          返回发射台 <span aria-hidden="true">→</span>
        </NuxtLink>
      </div>
    </header>

    <section class="boundary-board" aria-labelledby="boundary-title">
      <div class="boundary-title">
        <span class="boundary-orbit" aria-hidden="true"><i /></span>
        <div>
          <p class="utility-label">
            Stable boundary
          </p>
          <h2 id="boundary-title">
            一次调用，一份回执。
          </h2>
        </div>
      </div>
      <div class="boundary-columns">
        <div>
          <span class="utility-label">Studio provides</span>
          <p>内容项目 ID、已确认输入、权限范围与期望输出。</p>
        </div>
        <div>
          <span class="utility-label">Skill returns</span>
          <p>产物引用、执行状态、人工确认项、错误与可重试信息。</p>
        </div>
        <div>
          <span class="utility-label">Studio records</span>
          <p>谁在何时执行、输入版本、结果链接与状态迁移。</p>
        </div>
      </div>
    </section>

    <section class="skill-catalog">
      <div class="section-heading">
        <div>
          <p class="utility-label">
            Recipes / {{ String(skillRecipes.length).padStart(2, '0') }}
          </p>
          <h2>首批用例</h2>
        </div>
        <p>配方已实现不代表当前环境已连接。执行前检查工具、账号和素材；真实验收记录见工作流文档。</p>
      </div>

      <div class="skill-grid">
        <SkillCard
          v-for="(recipe, index) in skillRecipes"
          :key="recipe.id"
          :index="index"
          :recipe="recipe"
        />
      </div>
    </section>

    <section class="skill-rule">
      <span class="rule-mark">∴</span>
      <div>
        <p class="utility-label">
          Extraction rule
        </p>
        <h2>什么情况下，才值得把 skill 拆成独立仓库？</h2>
        <p>只有当它拥有独立使用者、独立版本生命周期，或必须隔离的权限边界。否则先作为 Studio 内的 recipe 和 adapter 演进。</p>
      </div>
    </section>
  </div>
</template>
