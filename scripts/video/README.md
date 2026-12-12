# 通用视频回执

从 Studio 视频页下载当前企划快照。输入与生成文件放在 Git 忽略的 `.studio` 中。以下命令不会调用剪辑器、上传、批准或发布；`--out` 不覆盖已有文件。

## 校验导出

创建 `request.json`，填写真实的引擎版本、工程标识、来源版本／哈希、实际输入素材和要求的导出规格：

```json
{
  "campaignId": "campaign-id",
  "sourceRevision": 2,
  "sourceHash": "替换为企划 content.contentHash",
  "engine": "chatcut",
  "engineVersion": "替换为实际版本",
  "projectRef": "chatcut:实际项目标识",
  "inputAssets": [],
  "allowSilent": false,
  "targets": [{
    "id": "bilibili-master",
    "label": "B站母版",
    "path": "master.mp4",
    "subtitlePath": "master.srt",
    "aspectRatio": "16:9",
    "width": 1920,
    "height": 1080,
    "durationTargetMs": 90000
  }]
}
```

`inputAssets` 列出实际使用的 `{ assetId, sha256 }`。路径相对请求 JSON，字幕可选；每个要求的画幅单列 target。时长容差默认 1000 ms，可显式设置 `durationToleranceMs`（0–10000）。无声视频必须明确 `allowSilent: true`。

```bash
pnpm video:receipt verify --request .studio/video/request.json --out .studio/video/verification.json
```

要求本机有 `ffprobe`。逐个检查尺寸、画幅、时长、必需音轨和文件 SHA-256；任何输出失败都不生成成功回执。视频校验前后还比较文件长度和修改时间。HyperFrames 的工程级检查继续通过原 `studio-video.mjs inspect/verify` 执行，两者共享底层媒体探测与哈希实现。

### 可选音画自检与关键帧联系表（`--qc`）

追加 `--qc`（及可选 `--contact-sheet <dir>`）会在同一次校验中调用单遍 `ffmpeg` 完成轻量质量体检，并将结构化 `qc` 摘要写入回执：

```bash
pnpm video:receipt verify \
  --request .studio/video/request.json \
  --out .studio/video/verification.json \
  --qc \
  --contact-sheet .studio/video/contact-sheets
```

- **音频响度与削波（`volumedetect`）**：记录 `meanVolumeDb` / `maxVolumeDb`，标记峰值 `>= -0.1 dB`（削波风险）或均响 `<= -40 dB`（过小声）；`allowSilent: true` 时跳过音频检查。
- **异常长静音（`silencedetect`）**：标记超过 `2.0s` 且低于 `-50 dB` 的静音段。
- **黑屏帧检测（`blackdetect`）**：标记持续 `>= 0.5s` 的黑屏区间。
- **关键帧联系表（`--contact-sheet`）**：均匀采样 6 帧并拼为 `3×2` 网格图（`<targetId>-contact-sheet.png`），方便审片前快速扫图。

> `--qc` 提供客观的告警与抽图辅助，不替代 1 倍速人工审看、审听与字幕语义核对。

## 生成母版导入文件

通过现有 Drive 上传入口上传校验过的全部视频／字幕，将返回值按 verification 中的 artifact ID 整理为 `uploads.json`：

```json
{
  "artifacts": [
    { "id": "bilibili-master", "assetId": "实际视频资产ID", "sha256": "Drive验收的64位哈希" },
    { "id": "bilibili-master.subtitle", "assetId": "实际字幕资产ID", "sha256": "Drive验收的64位哈希" }
  ]
}
```

再次下载当前 Campaign 快照，确认来源未变：

```bash
pnpm video:receipt master --campaign .studio/video/campaign.json --verification .studio/video/verification.json --uploads .studio/video/uploads.json --out .studio/video/master.json
```

生成器逐项比对 Drive 与本地哈希，验证来源指纹，保留现有文稿、其他预览和 variants。若需要同步最终修改的脚本／分镜，先通过「采用制作稿」更新来源，再校验和回写对应成片。

在视频页「导入母版回执」选择 `master.json`。接口沿用 `POST /api/campaigns/:id/master/import`；旧回执仍兼容，新生成的预览包含 `production` 证据。源稿冲突时重新读取和制作，不能手改版本号绕过。

`projectRef` 仅是工程引用；要可恢复，需另行保存并实际重开验证工程及依赖素材。二进制工程包留在本地忽略目录或 Drive/COS，Git 只记录稳定引用。

## 运动静止与换场体检（stillness）

渲染出预览或成片 MP4 后，可运行渲染器无关的像素级运动体检（改编自 `Table-VideoSOP` `scripts/stillness.mjs`，MIT 许可）：

```bash
pnpm video:stillness --video .studio/videos/<project>/renders/preview.mp4 --out .studio/videos/<project>/snapshots/stillness [--cut 45.35,73.26,...] [--reading 186.5:193]
```

工具会一次检测三件事，并生成 `stillness.json`、`stillness.svg` 与 `stillness.png`：

1. **逐帧静止**：`30fps` 缩放至 `480×270` 灰度，统计读字窗口之外变化面积 `< 0.5%` 的帧占比与最长连续静止时长（提示假静态停顿）。
2. **构图多久没变**：`10fps` 缩放至 `32×18` 极低分辨率灰度网格，过滤粒子闪烁和细微装饰抖动，识别“PPT 卡片配微动”的伪动态。
3. **一帧换场**：定位单帧剧烈突变并对比 `240×136` 轮廓留存度（`< 30%` 判定为整场切换），用于排查同一章内无过渡的硬切；章间转场用 `--cut` 显式登记。

> 诊断结果仅作排查与复盘信号，不替代 1 倍速人工审看、审听与 `studio-video.mjs` / Studio 审片回执。

## 通用物理动效默认件（motion-kit）

[motion-kit.mjs](./motion-kit.mjs) 提供零依赖的纯 ESM 物理动效原语（改编自 `Table-VideoSOP` `assets/motion/production-core/{timing,motion-kit}.cjs`，MIT 许可），可直接导入 Node / 剧本排时脚本，或使用 `esbuild --bundle --format=iife --global-name=MotionKit` 打包给 HyperFrames 合成页面调用：

- **职责分明的速度曲线**：`ease.camera`、`ease.push`、`ease.reveal`、`ease.travel`、`ease.process`、`ease.leave`、`ease.fall`、`createTiming`。
- **因果滞后与物理响应**：`LAG`（`near` 3 帧 / `mid` 5 帧 / `far` 7 帧，按 60fps 换算秒）、`drop`（重力下落 + 落地挤压回弹 + 附属件延迟下压）、`actionEnvelope`（预备压缩 → 拉伸放出 → 回正）、`dampedStep`、`sway`、`press`、`shake`、`respond`、`chain`、`findGaps`。

## 独立 Remotion 起手模板（init-remotion）

为长视频与系列化组件复用生成独立 Remotion 工程（严格隔离在被 Git 忽略的 `.studio/videos/<project>` 中，不污染主仓库 Nuxt / pnpm workspace 依赖）：

```bash
pnpm video:remotion:init --out .studio/videos/<project> [--title "标题"] [--id <compositionId>] [--fps 30] [--duration 9]
```

脚手架会自动从根目录读取 `DESIGN.md`（生成 `src/design-tokens.ts`）并同步拷贝 `scripts/video/motion-kit.mjs` 及其完整 TypeScript 类型声明（`src/lib/motion-kit.d.ts`），同时生成三层上下安全区（`src/lib/safe-area.ts`、`src/components/SafeAreaOverlay.tsx`）与高清编码配置（`remotion.config.ts` 默认 PNG 无损帧、H.264 `yuv420p`、CRF 15、`setGopSize(60)` 与 `bt709` 色彩空间），预设 `16:9`（1920×1080）与 `9:16`（1080×1920 / `render:9x16:2k` 原生 `1440×2560`）双画幅入口。之后进入生成目录执行 `pnpm install`、`pnpm studio` 与 `pnpm render:16x9` / `pnpm render:9x16:2k`，渲染后可用根目录 `pnpm video:portrait-sim` 在本地抖音/小红书真机遮挡模拟器中核查 9:16 排版，并统一回接上方的 `pnpm video:stillness` 与 `pnpm video:receipt verify/master`。
