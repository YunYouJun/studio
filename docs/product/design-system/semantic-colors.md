# Studio 设计体系与语义色规范

## 三层架构与边界

YunYouJun Studio 采用**「一套云乐坊基座 + 一层 Studio Variant 扩展 + 独立视频画面基线」**的三层设计分工，确保公开文档落地页（`studio.yyj.moe`）、本地 Nuxt 4 工作台（`apps/web`）以及 2.5D 独立预览舞台（`packages/*-motion`）视觉同源，同时保持视频画面风格独立演进：

| 层级 | 权威来源 | 适用范围 | 职责边界 |
| --- | --- | --- | --- |
| **Layer 0 · 云乐坊基座** | `@yunlefun/ui`（`--ylf-*`）+ `vitepress-theme-yunlefun` | `docs/`、`apps/web`、`packages/*-motion/preview` | 晴空（Light `#f8fafc`）/ 夜空（Dark `#0b111c`）表面、文字阶梯、边框、镜面玻璃高光（`--ylf-glass-highlight`）、深色舞台（`--ylf-c-stage`）与晴空蓝主品牌（`#006aeb` / `#38acff`） |
| **Layer 1 · Studio Variant** | `apps/web/app/assets/tokens.css`、`docs/.vitepress/theme/studio-variant.css` | 工作台界面与文档落地页 | 玻璃高光顶栏（`--ylf-glass-chrome-bg` + `--ylf-glass-highlight`）、紧凑控制台字号与行高、审片深色舞台底、7 维工作流业务语义色 |
| **Layer 2 · 视频画面基线** | 根目录 [`DESIGN.md`](../../../DESIGN.md) | 小云梦工坊视频成片、Remotion / HyperFrames | 角色神态、Apple Liquid Glass 视频包装、9:16 抖音/小红书真机安全区；**不反向接管 Studio App UI** |

## 权威代码入口

- 工作台运行时 Token 映射：[`apps/web/app/assets/tokens.css`](../../../apps/web/app/assets/tokens.css)
- 文档站 Studio Variant 扩展：[`docs/.vitepress/theme/studio-variant.css`](../../.vitepress/theme/studio-variant.css)
- 主题同步（`data-theme` + `.dark` + `.ylf-theme-*`）：[`apps/web/app/composables/useStudioTheme.ts`](../../../apps/web/app/composables/useStudioTheme.ts)
- 状态到 Badge 的集中映射：[`apps/web/app/constants/statuses.ts`](../../../apps/web/app/constants/statuses.ts)
- 平台图标与品牌色：[`apps/web/app/constants/platforms.ts`](../../../apps/web/app/constants/platforms.ts)

## 核心原则

1. **单一基座，不做第二套色板。** 工作台与预览台的底色、卡片表面、边框和正文色一律映射至 `@yunlefun/ui` 的 `--ylf-*` 变量，不另写冲突的中性灰或第二套主色。
2. **双轨暗黑模式同步。** 切换主题时必须同时维护 `data-theme`、`html.dark` 与 `.ylf-theme-dark` / `.ylf-theme-light` 以及 `meta[name="theme-color"]`（Light `#f8fafc` / Dark `#0b111c`），确保 `@yunlefun/vue` 原语、工作台面板与独立预览器零闪烁一致。
3. **颜色表达语义，不依赖颜色独立传意。** 业务状态必须同时提供文字、图标、边框或位置中的至少一种非颜色线索。
4. **避免整块高饱和染色。** 优先使用低透明语义 Badge、窄状态边线、选中指示线与克制的镜面高光顶栏。
5. **平台色只代表平台身份。** Simple Icons 保留平台识别色（X / GitHub 使用 `currentColor`），不替代业务状态色。

## 表面与品牌 Token（来自 `@yunlefun/ui`）

| 角色 | Studio Token | 基座映射 | Light（晴空） | Dark（夜空） |
| --- | --- | --- | --- | --- |
| 页面画布 | `--paper` | `--ylf-c-bg` | `#f8fafc` | `#0b111c` |
| 次级画布 | `--paper-deep` | `--ylf-c-bg-soft` | `#f1f5f9` | `#101826` |
| 主卡片表面 | `--surface` | `--ylf-c-surface` | `#ffffff` | `#141d2b` |
| 抬升表面 | `--surface-raised` | `--ylf-c-surface-raised` | `#f6f9ff` | `#1b2638` |
| 玻璃顶栏 | `--topbar-background` | `--ylf-glass-chrome-bg` | `rgba(255,255,255,0.82)` | `rgba(20,29,43,0.90)` |
| 审片舞台底 | `--media-background` | `--ylf-c-stage` | `#0f172a` | `#060a12` |
| 正文主色 | `--ink` | `--ylf-c-text` | `#0f172a` | `#e7eef8` |
| 次要文字 | `--ink-soft` | `--ylf-c-text-2` | `#475569` | `#b9c6d9` |
| 边框 | `--line` | `--ylf-c-border` | `#e2e8f0` | `#24324a` |

## 悬浮控件的材质

Studio 使用 `@yunlefun/ui` 的三组背景与滤镜变量。每个容器只处理一次背景，子按钮用填色和焦点环反馈。正文、表单、命令结果列表和时间轴保留实底。

| 场景 | 背景 | 滤镜 |
| --- | --- | --- |
| 工作台顶栏和文档导航 | `--ylf-glass-chrome-bg` | `--ylf-glass-chrome-blur` |
| 菜单、命令面板外层和文档桌面搜索框 | `--ylf-glass-popover-bg` | `--ylf-glass-popover-blur` |
| 送审视频播放提示和动效预览标签 | `--ylf-glass-hud-bg` | `--ylf-glass-hud-blur` |

媒体提示用 `--ylf-glass-hud-text` 浅色前景。用户选择减少透明度、增强对比度或浏览器不支持背景模糊时，导航和菜单改用实底，媒体提示改用深色舞台底。强制颜色模式下关闭模糊，前景和背景遵循系统配色。

文档示意窗复用 `vitepress-theme-yunlefun/workbench.css`。文档搜索框在视口宽度小于 `48rem` 时铺满屏幕并保持实底。成片和平台模拟画面保持独立。

## 7 维业务语义色 Token

| 语义 | CSS Token | 基座 / 扩展 | Light | Dark | 主要用途 |
| --- | --- | --- | --- | --- | --- |
| **Signal** | `--signal` / `--interactive` | `--ylf-c-brand` | `#006aeb` | `#38acff` | 主品牌交互、当前执行、已批准、已录制 |
| **Draft** | `--draft` | `--ylf-status-draft-text` | `#5b37e8` | `#c4b5fd` | 候选池、草稿、尚未进入排期队列 |
| **Warning** | `--warning` | `--ylf-status-warning-text` | `#854d0e` | `#fde047` | 已排队、待审批、测量中、可恢复阻塞 |
| **Info** | `--info` | `--ylf-status-info-text` | `#155e75` | `#67e8f9` | 已准备、发布中、过程信息 |
| **Success** | `--success` | `--ylf-status-success-text` | `#166534` | `#86efac` | 已发布、已完成、校验通过 |
| **Danger** | `--danger` | `--ylf-status-danger-text` | `#b91c1c` | `#fca5a5` | 失败、不可继续的错误（与 Warning 琥珀色清晰区分） |
| **Muted** | `--ink-faint` | `--ylf-c-text-3` | `#5a697e` | `#8d9db4` | 已归档、次要或非活跃状态 |

## 状态映射

### Campaign

| Campaign Stage | 语义 |
| --- | --- |
| `candidate`、`draft` | Draft |
| `queued`、`measuring` | Warning |
| `prepared` | Info |
| `recorded` | Signal |
| `published` | Success |
| `archived` | Muted |

### Publication

| Publication Status | 语义 |
| --- | --- |
| `planned` | Draft |
| `ready` | Warning |
| `approved` | Signal |
| `publishing` | Info |
| `published` | Success |
| `failed` | Danger |

状态映射集中维护在 `apps/web/app/constants/statuses.ts`，组件不得重复编写嵌套条件判断。

## 品牌标识与站点互链

- 官网文档站（`studio.yyj.moe`）与工作台（`apps/web`）统一使用 `@yunlefun/icons` 的 `brand-mark`（播放三角 + 录制圆点画框）作为 Favicon 与导航标识。
- 工作台与文档站**部署分离、体验相连**：工作台顶栏「能力」菜单直链 `studio.yyj.moe`，文档站聚焦公开 SOP、工具链与工作台示意，不混入私人写接口或运行态 Cookie。

## 无障碍与变更核验

- 所有状态必须带可读文本标签，小字号正文与徽章保持实色前景、低透明背景。
- 交互控件保留键盘焦点环与 `prefers-reduced-motion` 降级。
- 每次调整设计 Token 时，同步检查 `apps/web` 浅/深色主题、`docs/` 晴空/夜空主题以及 `packages/*-motion` 独立预览器，并运行 `pnpm lint && pnpm typecheck && pnpm test && pnpm docs:build`。
