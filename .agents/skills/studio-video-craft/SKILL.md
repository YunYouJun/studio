---
name: studio-video-craft
description: Reusable Studio visual material presets, motion physics laws, character idle-sway rules, and render QC workflows for Remotion / HyperFrames videos. Use whenever designing scenes, styling UI cards/terminals, tuning motion curves, animating 2D presenter sprites without tearing, or auditing dual-master renders (16:9 & 9:16).
---

# Studio Video Craft · 视觉质感与动效规范

沉淀自小云梦工坊长视频制作与多轮实景对比（`v15` → `v16 Liquid Glass`），聚焦「质感、克制动效、高对比可读性与全自动化验收」，供后续所有视频项目直接取用。

---

## 一、5 套可选视觉风格配方（按题材选用）

> 不把所有视频强行统一成单一模板；开片前根据栏目和段落性质挑选主/辅配方，同一视频内保持跨场景视觉连贯。

### 1. Apple Liquid Glass 光学磨砂（技术讲解 / 产品演示主力）
- **背景层**：切忌死白平铺；浅场使用 `#ECF5FD` 叠加天青 / 冰蓝 `radial-gradient` 漫射光池 + 羽化云朵与微颗粒（防 H.264 色带）；暗场使用 `#070D19` 叠加青蓝 / 靛青光池，让上层透明玻璃产生真实色彩折射。
- **卡片光学参数（参考 `SurfaceCard.tsx` `GLASS_STYLES`）**：
  - `light`：`linear-gradient(155deg, rgba(255,255,255,0.80), rgba(255,255,255,0.62))`，`backdropFilter: blur(26px) saturate(180%)`，`border: none`，`boxShadow` 组合：`0 0 0 0.75px rgba(255,255,255,0.90)`（白内倒角）+ `0 0 0 1.5px rgba(23,43,67,0.045)`（微轮廓）+ 漫射投影 + `inset 0 1.5px 0 rgba(255,255,255,0.98)`。
  - `lightFocused`：提至 `0.85 → 0.68`，`0 0 0 1.5px rgba(37,120,184,0.16)` 浅蓝光边，突出视觉主角。
  - **语义角光卡（拒绝 `2–6px` 粗边框与生硬红顶条）**：`tintDanger` / `tintSuccess` / `tintWarning` / `tintPrimary` 用左上 `radial-gradient(ellipse at 18% 0%, rgba(...), transparent 56%)` 叠 `0.86 → 0.70` 半透着色玻璃 + 始终保留 `✗` / `✓` / 标签等非颜色提示。
  - **内嵌凹槽与无框标签**：外层玻璃里的次级容器使用 `insetSurface`（`rgba(255,255,255,0.62)` + 内阴影 `inset 0 1px 2px rgba(23,43,67,0.05)`），禁止玻璃套玻璃（内层不加 `backdropFilter`）。

### 2. macOS Dark Smoked Terminal（代码 / CLI / 单元测试硬核段落）
- **亮场 / 暗场必须拆分两套透明度（铁律）**：
  - **暗场专用 `darkWindow`**：`0.66 → 0.48`（`blur 28px saturate(165%)`），允许背景光池透出。
  - **亮场嵌套必用 `darkWindowOnLight`**：`linear-gradient(160deg, rgba(11,18,32,0.90), rgba(15,23,42,0.84))`（`blur 20px`），禁止把低于 0.80 的深色窗直接盖在浅蓝底上，否则暗窗会被冲淡成 `#50677D` 灰糊、导致正文对比度崩塌（正文需 ≥ 9:1，次要信息需 ≥ 5:1）。
- `<MacWindowDots />`（红黄绿小圆点）只用于终端 / 代码 / 编辑器窗口，普通内容卡不加。

### 3. Bento Editorial（高密度观点对比 / 多宫格清单）
- 保持 2.5 栏以内的明确大小层级（1 张视觉主卡占优 + 1–2 张辅卡），留白率 ≥ 25%。
- 色相统一归收主色系，高密数据用等宽字体 + 右对齐数字，避免每张小卡都挂发光效果。

### 4. Blueprint Engineering（架构图 / 波形 / 时序链路拆解）
- 搭配细点阵或微弱参考虚线、`pathLength="100"` 渐进连线与示踪高光圆点（`SignalBus` / `FlowSplitter`），把抽象概念（音色锚点、非对称裁剪、门禁扫描）转化为可读的状态机动画。

### 5. Warm Paper（人物自述 / 故事转折 / 温暖收尾）
- 通过 `SkyBackdrop` 的 `warmMix` 从冷蓝平滑过渡到暖金微光，减小工程点阵存在感；文字卡片留足呼吸停顿（至少 1.5–2s 纯净收尾帧，收尾稳停可暂时隐藏字幕胶囊让结尾卡片完整呼吸）。

---

## 二、动效物理与 2D 角色演出铁律

1. **有因果的物理曲线，拒绝裸线性淡入**：
   - 使用 `motion-kit.mjs` 的 `dampedStep`（欠阻尼过冲回稳）、`stampPhysics`（物理落锤挤压 + 3 帧延迟受压面板下沉回弹）、`clipWipe`（几何裁切揭幕，且在 `p >= 0.999` 返回 `'none'` 避免截断 Chromium `backdrop-filter` 采样）。
2. **`CameraRig` 视口安全焦点边界**：
   - **16:9 横屏**：`zoom <= 1.06` 且 `focusY <= 0.50`；**9:16 竖屏**：锁定 `zoom <= 1.0`（在 `CameraRig` 中对竖屏硬钳位），不得把安全区边缘推入 `20:9` 裁切区。
3. **`PanelSwap` 与透明祖先兼容**：
   - `backdrop-filter` 元素若遇到祖先 `opacity < 1` 可能触发 Chromium Backdrop Root 跳变；切场后需抽中间帧验证过渡丝滑。
4. **2D 立绘保持实心前景 + 克制零穿帮待机动画**：
   - **人物实、UI 透**：Q 版立绘保持清晰赛璐璐不透明度，仅加脚底落地影与暗场环境光 `drop-shadow`。
   - **禁止离散步进竖跳**：绝对禁止把离散帧标量（如 30fps `lipLevel = 0|1|2|3`）直接乘像素驱动 `translateY`，否则说话时人物会呈现明显“高频上下抖动”。
   - **柔顺待机双层方案**：
     - 全身以鞋底（`50% 94%`）为锚做单频极慢摆动（`~7.6s` 周期，`±0.42°` + 相位滞后 `±0.28° skewX` + `~4.65s` 轻呼吸），保证五官与口型叠加容器 `MouthOverlay` 100% 同步零错位。
     - 局部头发/呆毛/裙摆用平滑径向渐隐 `feDisplacementMap`：**必须设 `colorInterpolationFilters="sRGB"`**，背景严守中性 `#808080` 保证五官与鞋底位移为 0px；锁定垂直通道 G=`128` 消除细线抖边，水平通道 R 用满幅动态范围配小 `scale`（约 `5.0 @ height=680`）把 `1.4–2.2px` 微风分成约 200 个平滑整数步进。
5. **9:16 竖屏字幕与人物避让**：
   - `CaptionBar` / `ChapterHud` 使用高不透明胶囊（亮 `0.92 → 0.84` / 暗 `0.90 → 0.84`），防止下方角色鞋尖或线条透过字幕文字弄脏阅读主路径。
6. **9:16 抖音 / 小红书三层安全区与防糊底线（Anti-Shrink 铁律）**：
   - **严禁后期 FFmpeg 缩框贴边作为常规流程**（仅作历史成片应急）：新片必须背景 100% 全画幅满铺（full-bleed）+ 前景组件原生排入安全区。
   - **三层上下安全区 + 双向左右避让（`1080×1920` 逻辑坐标）**：`top >= 240px`（避灵动岛 + `<`/`🔍`）；**上半屏 `upper`（`y: 240..820`）左右对称 `96px`（宽 `888px`）**且主卡严禁跨过 `y = 820`；**中下屏 `lower-mid`（`y: 820..1185`）居中 `left=right=190px`（宽 `700px`）**避让右侧互动列；**最下双边安全区 `lower-safe`（`y: 1185..1330`）居中 `left=right=220px`（宽 `640px`）**同时避让抖音左侧好友赞头像列/弹幕（`x: 0..220`）与右侧互动列；`CaptionBar` 锚定 `bottom: 430px`、`maxWidth <= 640px`，前景卡片与小云立绘必须停在字幕天花板 **`y <= 1330`（`bottom >= 590px`）** 之上。
   - **字号与密度**：9:16 正文字号 `>= 28px`，标签与 **SVG 实显字号（含 `viewBox` 缩放后）`>= 22px`**，禁止缩微文字与竖屏硬塞横屏双栏。
   - 渲染前用 `SafeAreaOverlay` 抽检（含定格/转场帧），并在 `pnpm video:portrait-sim` HTML 真机遮挡模拟器中实测观众流/作者好友赞态。

---

## 三、全量成片前 5 项硬核验收清单

1. **类型与静态校验**：Remotion 工程 `npx tsc --noEmit` 与仓库 `pnpm lint && pnpm typecheck` 全过（且不污染根目录依赖）。
2. **无损帧捕获 + 2K 母版与 2 秒 GOP**：Remotion 统一启用 `Config.setVideoImageFormat('png')`、`CRF 15`、`Config.setGopSize(60)`（2s GOP）与显式 `bt709` 色彩元数据（`color_space=bt709`）；投抖音/小红书推荐通过 `render:9x16:2k`（`--scale=1.3333333333333333`）原生矢量输出 **`1440×2560` 2K** 并经电脑网页端创作者平台上传，再用同片段对比平台转码后实际回放画质；动态角色微摆需抽两帧做 `difference` 帧差图核实五官与鞋底静止、边缘顺滑。
3. **9:16 分层安全区与 `cleanMode` 卫生抽检**：开启 `SafeAreaOverlay` 并结合 `pnpm video:portrait-sim` 抽检首尾、最高密度帧及转场/定格态确认零截断；`cleanMode=true` 竖屏版同步核验全片画面、字幕、封面、口播与 CTA 链接无外链/域名/二维码，群名与群人数已打码且无高风险导流词。
4. **跨场边界巡检（24 边界帧 YAVG）**：对全片各 Scene 切换前后帧抽样计算亮度均值（确认无 `YAVG < 30` 黑帧与无 `PanelSwap` 闪烁）。
5. **音画对齐与广播级响度**：`ffprobe` 核实双端画幅（`1920×1080` / `1440×2560` 或 `1080×1920`）、`30fps`、`bt709` 色彩与总帧数/口播时长；`ffmpeg loudnorm` 测量综合响度稳定 `-16 ± 1 LUFS`、True Peak 安全低于 `-1.5 dBFS`。

---

## 四、高点击率多平台封面制作铁律（Cover Craft Laws）

1. **禁止缩小裁剪手机截图做封面拼图**：绝不把小字视频截屏缩进手机壳或四宫格缩略图，导致手机信息流里完全糊成噪点；改为直接在 Remotion `<Still>` 中以原生高清矢量/UI 组件按各端分辨率重排。
2. **标题 + 情绪钩子卡打破留白与说教感**：2 行高对比主标题（尽量不用生僻缩写如「单测」→ 用完整「单元测试」且 `whiteSpace: nowrap` 严防折成 3 行）必须配 1 张带反差或悬念的情绪钩子卡（如微倾群聊气泡 + 斜盖红章「不是真人！」），填满中段空白并建立第一秒点击欲。
3. **高密度 DAW 波形针 + 防折行终端窗口**：波形对照条按 `44–56` 根纤细高密度柱绘制（禁止 `26` 根以内的粗方格），终端标题强制 `whiteSpace: nowrap` 单行不折行，保留 3 条高对比证据行。
4. **严格预留平台 UI 安全区与反导流合规**：
   - B站 `4:3 / 16:9` 主角立绘适度放大并向内微收，避开右下角约 `180×64` 原生时长角标（封面本身不烘焙假 `07:17` 角标）；
   - 抖音/小红书 `3:4` 与视频号 `6:7` 底部预留安全区，零外链域名、零站外二维码、零引流引导词。
