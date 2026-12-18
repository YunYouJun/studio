<script setup lang="ts">
import type { Campaign } from '@yunyoujun/studio-core'
import { shallowRef } from 'vue'
import { downloadBrowserBlob } from '../../utils/browser-download'
import { Button } from '../ui/button'

const props = defineProps<{ campaign: Campaign }>()
const message = shallowRef('')

function download() {
  downloadBrowserBlob(new Blob([JSON.stringify(props.campaign, null, 2)], { type: 'application/json' }), `${props.campaign.id}.json`)
}

async function copy() {
  const content = props.campaign.content
  if (!content)
    return
  const prompt = [
    `用 ChatCut 为以下 Studio Campaign 交付口播与录屏精剪、字幕和可恢复工程。 ${props.campaign.id}。`,
    `先检查本会话实际可用的 ChatCut 工具和目标项目；记录 hosted / desktop 接入方式，不将插件安装视为连接成功。`,
    `制作输入固定为 SOURCE REV ${content.sourceRevision}，contentHash ${content.contentHash}。以附带的企划快照为准读取脚本、分镜和选定 Take。`,
    '保留原始素材和可编辑工程，按要求的画幅导出。完整回看，核对剪点、口播和字幕同步，修复后复验。',
    '导出后使用 Studio 的 pnpm video:receipt verify 校验本地文件。经授权后上传 Drive并比对 SHA-256，再使用 pnpm video:receipt master 生成母版回执。',
    '将回执交给 Studio 视频预览页导入。保留既有脚本与分镜；需要改稿时先走采用制作稿流程。发布仍使用 Studio 的审批流程。',
  ].join('\n')
  try {
    await navigator.clipboard.writeText(prompt)
    message.value = '交接指令已复制。请同时附上当前企划快照。'
  }
  catch {
    message.value = '无法复制到剪贴板，请使用企划快照和 docs/product/video-production-playbook.md 中的视频回执说明。'
  }
}
</script>

<template>
  <section class="ui-panel video-handoff">
    <h3>交给剪辑工具</h3>
    <p>导出当前制作稿和素材引用，交给 ChatCut 或现有制作工具。成片通过同一母版回执导入。</p>
    <div>
      <Button variant="outline" @click="download">
        下载当前企划快照
      </Button>
      <Button variant="outline" :disabled="!campaign.content" @click="copy">
        复制 ChatCut 交接指令
      </Button>
    </div>
    <p v-if="message" role="status">
      {{ message }}
    </p>
  </section>
</template>

<style scoped>
.video-handoff {
  display: grid;
  gap: 10px;
  padding: 20px;
  margin-bottom: 16px;
}

.video-handoff h3,
.video-handoff p {
  margin: 0;
}

.video-handoff p {
  color: var(--ink-soft);
  font-size: var(--text-sm);
  line-height: 1.7;
}

.video-handoff > div {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
</style>
