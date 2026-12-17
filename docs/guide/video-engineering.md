# 视频工程与质检指南

Studio 不把视频生产做成不可控的黑盒编排，而是沉淀了一组**渲染器无关、单步可组合、结果可审计**的命令行工具。无论你使用 Remotion、HyperFrames、2.5D 静止系驱动还是外部剪辑软件，导出后都可以接入同一套校验与真机验收闭环。

## 1. 环境预检

开始渲染或批量处理前，先运行一次环境预检确认工具链状态：

```bash
pnpm studio:preflight
```

## 2. 独立 Remotion 起手脚手架

针对长视频与系列化组件复用，可在被 Git 忽略的 `.studio/videos/<project>` 中初始化隔离的 Remotion 工程（不污染主仓库工作区依赖）：

```bash
pnpm video:remotion:init --out .studio/videos/<project> --title "视频标题" --fps 30 --duration 9
```

脚手架会自动完成四件事：

1. 读取根目录 `DESIGN.md` 生成 `src/design-tokens.ts`；
2. 同步 `scripts/video/motion-kit.mjs` 物理动效原语及 TypeScript 类型声明；
3. 预置抖音 / 小红书三层上下安全区常量与 `SafeAreaOverlay` 调试叠层；
4. 配置 PNG 无损中间帧、H.264 `yuv420p`、CRF 15、2 秒 GOP（`setGopSize(60)`）与 `bt709` 色彩空间，提供 `16:9`（1920×1080）与 `9:16`（1080×1920 / 原生 2K `1440×2560`）双画幅导出入口。

## 3. 像素级运动与换场体检（`stillness`）

渲染出预览或成片后，用 `pnpm video:stillness` 排查「假静态停顿」「PPT 卡片配微动」和同章内无过渡硬切：

```bash
pnpm video:stillness \
  --video .studio/videos/<project>/renders/preview.mp4 \
  --out .studio/videos/<project>/snapshots/stillness \
  --cut 45.35,73.26 \
  --reading 186.5:193
```

脚本会生成 `stillness.json`、`stillness.svg` 与 `stillness.png`，从三个维度给出客观信号：

- **逐帧静止**：`30fps` 缩放到 `480×270` 灰度，统计读字窗口之外变化面积 `< 0.5%` 的帧占比与最长连续静止时长；
- **构图多久没变**：`10fps` 缩放到 `32×18` 低分辨率网格，过滤背景粒子或微小装饰抖动，识别长时间不换构图的伪动态；
- **一帧换场**：识别单帧突变并计算轮廓留存度（`< 30%` 判为整场硬切），并与 `--cut` 显式登记的章间转场对照。

## 4. 9:16 抖音 / 小红书真机遮挡模拟器

竖屏视频在 `19.5:9`～`20:9` 全面屏上会被 `aspect-fill` 横裁，还会叠加状态栏、导航栏、右侧互动列、左侧好友点赞头像和底部文案区。渲染前后可直接启动本地模拟器做实景目检：

```bash
pnpm video:portrait-sim --video .studio/videos/<project>/renders/portrait.mp4
```

模拟器覆盖抖音观众态、作者好友赞态、小红书详情态与 3:4 发现流裁切，帮助在全量渲染前拦截文字压边、卡片侵入互动栏和字幕透底问题。

## 5. 导出校验、单遍音画质检与 Contact Sheet

使用 `pnpm video:receipt verify` 对导出文件做 `ffprobe` 规格核验、文件稳定性与 SHA-256 计算；加上 `--qc` 可在同一流程中执行轻量级单遍 FFmpeg 质量体检，加上 `--contact-sheet <dir>` 会额外输出关键帧联系表 PNG 供快速扫图：

```bash
pnpm video:receipt verify \
  --request .studio/video/request.json \
  --out .studio/video/verification.json \
  --qc \
  --contact-sheet .studio/video/contact-sheets
```

开启 `--qc` 后会在回执中附带每个视频产物的结构化质检摘要：

- **音频响度与削波（`volumedetect`）**：记录 `meanVolumeDb` 与 `maxVolumeDb`，当峰值 `>= -0.1 dB`（削波风险）或平均响度过低（`<= -40 dB`）时发出告警；
- **异常长静音（`silencedetect`）**：检测超过 2 秒的静音片段，排查漏轨、导出断音或段间空拍异常；
- **黑屏帧检测（`blackdetect`）**：检测持续 `>= 0.5s` 的黑屏区间，避免渲染漏帧或转场黑场混入母版；
- **关键帧联系表（可选）**：均匀采样帧并拼成 `3×2` 网格图，无需逐秒拖动即可先扫一遍构图与字幕。

上述 FFmpeg 质检与 Contact Sheet 用于产出可复现的客观回执；在 Agent 自主质检与返修闭环中，还应结合**原生带声音完整播放成片**（逐秒核查帧率错配、运动抖动、音画同步与文本停留时长），因为静态抽帧与联系表无法捕捉时域运动问题。

校验通过并上传 Drive 拿到正式 `assetId` 与哈希后，再用 `pnpm video:receipt master` 生成母版导入文件，在工作台视频页完成导入与分画幅审片。

## 相关文档

- 镜头设计、节奏与返工复盘：[视频制作 SOP](/product/video-production-playbook)
- 开场钩子与口播结构自检：[叙事与传播自检方法](/product/storytelling-playbook)
- 2.5D 静止系角色分层与驱动：[2.5D 静止系资产规范](/product/still-motion-asset-spec)
