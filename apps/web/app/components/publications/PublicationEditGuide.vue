<script setup lang="ts">
import { CircleHelp, FilePenLine } from '@lucide/vue'
</script>

<template>
  <aside class="publication-edit-guide" aria-label="发布包编辑帮助">
    <CircleHelp class="publication-edit-guide-icon" :size="18" />
    <div>
      <strong>如何快速编辑</strong>
      <span><FilePenLine :size="13" />待审批发布包可从平台卡片底部进入；X 最终确认弹窗左下角也有入口。已登记的内容保持不可变，如需修订请新建后续 Campaign。</span>
    </div>
  </aside>
</template>

<style scoped>
.publication-edit-guide {
  display: flex;
  align-items: flex-start;
  gap: 11px;
  padding: 12px 15px;
  border: 1px solid var(--line);
  border-radius: 6px;
  color: var(--signal);
  background: rgb(var(--interactive-rgb) / 0.035);
}

.publication-edit-guide-icon {
  flex: none;
  margin-top: 1px;
}

.publication-edit-guide strong,
.publication-edit-guide span {
  display: block;
}

.publication-edit-guide strong {
  color: var(--ink);
  font-size: 0.69rem;
}

.publication-edit-guide span {
  margin-top: 3px;
  color: var(--ink-soft);
  font-size: 0.61rem;
  line-height: 1.55;
}

.publication-edit-guide span svg {
  display: inline-block;
  margin: 0 5px 2px 0;
  vertical-align: middle;
}
</style>
