---
name: studio-video-craft
description: FFmpeg transcode safety, loop limits, Studio visual invariants, motion physics & 2D presenter integrity rules, 9:16 portrait safe zones, cover compliance constraints, and autonomous audiovisual render QC loops for Remotion / HyperFrames videos.
---

# Studio Video Craft · 视觉约束、动效安全边界与自检闭环

依据 DESIGN.md、现有素材、目标受众和交付画幅确定视觉方案。

---

## 一、视觉基线与硬性渲染边界

- **亮场暗窗对比度红线**：浅色背景下嵌套深色终端或代码窗时，面板底色必须保持高不透明（`>= 0.84`），确保正文对比度 `>= 9:1`、次要信息 `>= 5:1`，禁止低透明度暗窗被浅蓝背景冲灰导致可读性崩塌。
- **Chromium 合成与可读性红线**：
  - 禁止玻璃套玻璃（不要在已有 `backdropFilter` 容器内部再嵌套 `backdropFilter`）。
  - `backdropFilter` 元素若存在 `opacity < 1` 的祖先容器，切场过渡可能触发 Backdrop Root 跳变，必须抽检过渡中间帧确认无闪烁。
  - 状态卡片或对比提示除色彩外，必须保留 `✓` / `✗` / 文字标签等非颜色区分信号。

---

## 二、动效、2D 角色防穿帮与 9:16 安全区硬约束

1. **有因果的物理动效**：
   - 优先使用 `scripts/video/motion-kit.mjs` 的物理曲线与阻尼/压扁回弹原语，避免生硬线性淡入；`clipWipe` 在完成态（`p >= 0.999`）必须返回 `'none'`，避免截断 Chromium `backdrop-filter` 采样。
2. **`CameraRig` 视口安全焦点边界**：
   - **16:9 横屏**：`zoom <= 1.06` 且 `focusY <= 0.50`。
   - **9:16 竖屏**：硬钳位 `zoom <= 1.0`，禁止把安全区边缘推进全面屏 `20:9` 裁切区。
3. **2D 立绘实心前景与零穿帮待机动画**：
   - 人物立绘保持实心赛璐璐不透明度，仅在脚底加落地影或暗场环境投影。
   - **严禁离散步进竖跳**：绝对禁止把离散帧标量（如 30fps `lipLevel = 0|1|2|3`）直接乘像素驱动 `translateY`，否则说话时人物会高频上下抖动。
   - **五官/鞋底锚定零错位**：全身轻摆以鞋底（`50% 94%`）为锚点并保持与 `MouthOverlay` 同步；若对头发/裙摆使用 `feDisplacementMap` 局部微风，必须设 `colorInterpolationFilters="sRGB"`、背景保持中性 `#808080`（保证五官与鞋底位移为 `0px`）、锁定垂直通道 `G=128` 消除细线抖边，仅通过水平通道 `R` 配小幅度 `scale` 驱动。
4. **9:16 抖音 / 小红书全画幅与三层安全区（Anti-Shrink 铁律）**：
   - **严禁把后期 FFmpeg 缩框贴边作为常规流程**：新片必须背景 100% 全画幅满铺（full-bleed）+ 前景组件原生排入安全区。
   - **三层上下安全区 + 双向左右避让（`1080×1920` 逻辑坐标）**：
     - `top >= 240px`（避让灵动岛与顶部导航）；
     - **上半屏 `upper`（`y: 240..820`）**：左右对称留白 `>= 96px`（内容宽 `<= 888px`），主卡严禁跨过 `y = 820`；
     - **中下屏 `lower-mid`（`y: 820..1185`）**：居中 `left=right=190px`（内容宽 `<= 700px`），避让右侧互动列；
     - **最下双边安全区 `lower-safe`（`y: 1185..1330`）**：居中 `left=right=220px`（内容宽 `<= 640px`），同时避让左侧好友点赞头像/弹幕区（`x: 0..220`）与右侧互动列；
     - `CaptionBar` 锚定 `bottom: 430px`、`maxWidth <= 640px`，使用高不透明胶囊（`>= 0.84`）防止角色线条透过字幕文字；前景卡片与小云立绘必须停在字幕天花板 **`y <= 1330`（`bottom >= 590px`）** 之上。
   - **最小字号底线**：9:16 正文字号 `>= 28px`，标签与 **SVG 实显字号（含 `viewBox` 缩放后）`>= 22px`**，禁止缩微文字与竖屏硬塞横屏双栏。

---

<a id="ffmpeg"></a>

## FFmpeg 转码安全

适用于临时命令、预览、批处理与成片。执行前逐项检查，尤其是静态背景、遮罩、循环音乐和横转竖合成。

1. **确定时长**。优先采用剪辑时间线的目标秒数 D。等长转码可用 `ffprobe -v error -select_streams v:0 -show_entries stream=duration -of csv=p=0 INPUT` 读取主视频时长。拒绝空值、`N/A`、非有限值和非正数，缺失时先从可靠的时间线或时间戳确定 D。按目标帧率 F 核对预期帧数。
2. **限制每个输入及每个输出**。静态图优先用单帧。确需 `-loop 1`、`-stream_loop -1`、`loop=loop=-1` 或 `aloop=loop=-1` 时，给每个循环输入在对应 `-i` 之前加 `-t D`，循环滤镜后用 `trim=duration=D` 或 `atrim=duration=D`。在所有输入之后、每个输出路径之前再加 `-t D`。输入限制不会自动传递到输出。仅视频输出也可加 `-frames:v N` 作为帧数上限。
3. **逐层处理结束信号**。主视频加遮罩使用 `[video][mask]alphamerge=shortest=1[fg]`，再用 `[bg][fg]overlay=shortest=1[out]`。仅在最外层加 `shortest=1` 或 `eof_action=endall`、仅依靠音轨结束，都无法保证内层循环会结束。先用 1 秒、30 fps 的短样本验证恰好输出 30 帧，再跑全片。
4. **运行保护**。用参数数组启动 FFmpeg，记录子进程身份，设置与分辨率、试跑速度相符的实际运行超时。通过 `-progress pipe:1 -nostats` 读取 `out_time_us`。若超过目标加一帧、长时间无进展、到达超时或收到取消，向本任务子进程发送 SIGINT 并等待退出。非零退出或保护触发时中止整批，禁止自动继续下一条或按进程名批量终止。
5. **先验收再替换**。写入独立临时输出，保留源文件及上一份合格成片。使用 `ffprobe -v error -show_entries stream=codec_type,duration,nb_frames,avg_frame_rate:format=duration -of json OUTPUT` 核对视频、预期音轨及总时长。视频时长误差不超过一帧，恒帧率同时复核帧数，音频单独考虑编码延迟。缺失字段须补测，超差或缺轨时不得发布或覆盖合格文件。记录目标与实测值、退出状态、超时及校验结果，日志脱敏。继续执行下方成片验收。

## 三、成片验收标准与自主纠错闭环

试渲染只验证本次改动及相关风险。以下标准适用于交付成片，按工程、画幅和内容选择对应检查。发现问题时按时间戳定位，修复后重新验证。

1. **类型与静态校验**：代码改动时检查受影响工程。Remotion 工程 `npx tsc --noEmit` 与仓库 `pnpm lint && pnpm typecheck` 全过，且不污染主仓库根依赖。
2. **配音来源与门禁**：有声预演与成片严禁使用系统 `say` 机械导轨；AI 配音必须走 [.agents/skills/studio-voiceover/SKILL.md](../studio-voiceover/SKILL.md)（`pnpm voiceover:mlx` 生成并通过 `check` 门禁产出 `voice-manifest.json`），真人旁白须经录音处理与响度校正，时间轴与字幕由清单驱动。
3. **母版编码规格**：PNG 无损中间帧（`Config.setVideoImageFormat('png')`）、`CRF 15`、2 秒 GOP（`Config.setGopSize(60)`）、显式 `bt709` 色彩元数据；抖音 / 小红书优先用 `render:9x16:2k`（`--scale=1.3333333333333333`）原生矢量输出 **`1440×2560` 2K** 。
4. **自动化技术门禁**：
   - `pnpm video:receipt verify --qc`（黑屏、长静音、响度削波与 `ffprobe` 规格核验）与 `pnpm video:stillness`；
   - `SafeAreaOverlay` 结合 `pnpm video:portrait-sim` 抽检首尾、最高密度、转场与定格帧，确认零裁切遮挡；
   - `cleanMode=true` 竖屏版确认全片画面、字幕、封面、口播与 CTA 零外链/域名/二维码，群名与群人数已打码且无高风险导流词；
   - 全片 Scene 边界帧亮度均值无 `YAVG < 30` 黑帧与 `PanelSwap` 闪烁；动态角色抽两帧做 `difference` 帧差核实五官与鞋底零位移；
   - `ffmpeg loudnorm` 实测综合响度 `-16 ± 1 LUFS`、True Peak `< -1.5 dBFS`。
5. **原生音画全程自检（自主修复闭环）**：
   - 对每个最终导出版本，**原生带声音完整观看/试听成片**（不单独依赖静态帧、Contact Sheet 或转录文本替代回看）。
   - 重点排查：帧间运动是否顺滑（无抖动、无类似 60fps 嵌 24fps 的帧率错配）、锚点与接触关系是否稳定（鞋底贴地、五官/口型零错位）、音效/重音是否与画面节拍同步、屏幕文字是否有 `>= 2s` 稳定阅读时间。
   - 交付时附检查结果和未解决问题的时间戳。全片复查通过即完成，未回看的版本标为未验证。

---

## 四、多平台封面交付边界（Cover Craft Constraints）

1. **原生分辨率重排，禁止缩微截图拼图**：在 Remotion `<Still>` 中按目标平台分辨率原生渲染矢量与 UI 组件；不要把小字视频截屏缩进手机壳或四宫格缩略图，避免手机信息流糊成噪点。
2. **信息流缩略图可读性验证**：确保主视觉焦点清晰、主标题无意外折行，渲染后在移动端缩略图尺度下实际目检可读性与对比度。
3. **平台 UI 安全区与反导流合规**：
   - B站 `4:3 / 16:9` 主体留出右下角约 `180×64` 原生时长角标区（封面本身不烘焙假时间角标）；
   - 抖音 / 小红书 `3:4`（`1242×1656`）与视频号 `6:7` 底部预留平台标题/交互遮挡安全区，零外链域名、零站外二维码、零高风险引流词。
