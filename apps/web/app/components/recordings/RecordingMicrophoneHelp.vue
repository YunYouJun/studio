<template>
  <div class="microphone-help">
    <p>先选择设备，再点击连接。首次授权前，浏览器可能只显示「系统默认」；它可能是 iPhone。</p>
    <p>使用 iPhone：打开手机「设置 → 通用 → 隔空播放与连续互通 → 连续互通相机」，两台设备使用同一 Apple 账户并开启双重认证，开启蓝牙和 Wi-Fi 并保持靠近。也可用 USB 连接并信任 Mac。</p>
    <p>Mac「系统设置 → 声音 → 输入」能看到设备后，刷新列表再选择。若曾在手机上点过「断开连接」，先用 USB 重新接入。</p>
    <a href="https://support.apple.com/zh-cn/102546" target="_blank" rel="noreferrer">Apple 连接与排障说明 ↗</a>
  </div>
</template>

<style scoped>
.microphone-help { font-size: 12px; line-height: 1.8; color: var(--ylf-c-text-2); }
.microphone-help p { margin: 8px 0; }
.microphone-help a { color: var(--ylf-c-brand); }
</style>
