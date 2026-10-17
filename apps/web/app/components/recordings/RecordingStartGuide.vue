<script setup lang="ts">
import RecordingMicrophoneHelp from './RecordingMicrophoneHelp.vue'
</script>

<template>
  <section class="recording-guide" aria-label="录音流程">
    <ol class="recording-steps">
      <li><span>01</span><div><strong>核对稿件</strong><p>确认角色、段落与本次要读的版本。</p></div></li>
      <li><span>02</span><div><strong>选择并连接麦克风</strong><p>选好输入设备，再点连接；会记住上次成功连接的设备。</p></div></li>
      <li><span>03</span><div><strong>先试录，再试听</strong><p>点「试录 20 秒」，自动结束后播放，确认声音清楚。</p></div></li>
      <li><span>04</span><div><strong>逐段录制并保存</strong><p>每段录两遍，尾部留 3 秒，下载原件与来源记录。</p></div></li>
    </ol>
    <details class="recording-phone-help">
      <summary>第一次用 iPhone 麦克风？</summary>
      <RecordingMicrophoneHelp />
    </details>
  </section>
</template>

<style scoped>
.recording-guide { border: 1px solid var(--ylf-c-border); border-radius: var(--ylf-radius-lg); background: var(--ylf-c-surface); padding: 24px; }
.recording-steps { list-style: none; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 24px; padding: 0; margin: 0; }
.recording-steps li { display: flex; gap: 12px; }
.recording-steps li > span { color: var(--ylf-c-brand); font-size: 11px; font-variant-numeric: tabular-nums; padding-top: 4px; }
.recording-steps strong { font-size: 14px; }
.recording-steps p { font-size: 12px; line-height: 1.8; color: var(--ylf-c-text-2); margin: 7px 0 0; }
.recording-phone-help { margin-top: 22px; padding-top: 18px; border-top: 1px solid var(--ylf-c-border); font-size: 12px; line-height: 1.8; color: var(--ylf-c-text-2); }
.recording-phone-help summary { cursor: pointer; color: var(--ylf-c-text); }
@media (max-width: 900px) { .recording-steps { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 540px) { .recording-steps { grid-template-columns: minmax(0, 1fr); gap: 16px; } .recording-guide { padding: 20px; } }
</style>
