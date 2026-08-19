# Studio 语义色规范

## 目标

Studio 使用少量高辨识度颜色区分工作流状态，同时保持控制台整体克制、紧凑和可长时间阅读。语义色用于帮助用户扫描优先级与进度，不用于装饰，也不改变 Studio 青绿色的主品牌地位。

本规范适用于 Campaign、Planning、Publication、Badge、指标和状态提示。平台品牌色属于身份识别，不替代业务状态色。

## 权威来源

- 视觉定义与组件资产：[Penpot · Studio Semantic Color Audit](https://design.penpot.app/#/workspace?team-id=81f57451-85cc-819d-8008-8065752e6ec9&file-id=81f57451-85cc-819d-8008-806656d224d0)
- 运行时颜色 Token：[`apps/web/app/assets/main.css`](../../../apps/web/app/assets/main.css)
- 状态到 Badge 的映射：[`apps/web/app/constants/statuses.ts`](../../../apps/web/app/constants/statuses.ts)
- 平台图标与品牌色：[`apps/web/app/constants/platforms.ts`](../../../apps/web/app/constants/platforms.ts)

Penpot 负责视觉设计与组件沟通，代码 Token 负责线上行为。本文件说明两者共同遵守的语义和使用边界；如三者不一致，应在同一次变更中同步修正，而不是长期保留分叉。

## 核心原则

1. **颜色表达语义，不表达装饰偏好。** 相同颜色在所有页面中保持相同含义。
2. **保留主品牌层级。** Studio 青绿色继续用于主要操作、连接状态和当前执行信号；其他高饱和颜色只用于小面积状态表面。
3. **不依赖颜色独立传达信息。** 状态必须同时提供文字、图标、边框或位置等至少一种非颜色线索。
4. **避免整块表面染色。** 优先使用 Badge、窄边缘、数字、选中指示线和轻量提示背景。
5. **浅色与深色主题成对维护。** 新增或调整 Token 时必须同时验证两种主题。
6. **平台色只表示平台身份。** Simple Icons 可以使用官方或近似品牌色，但业务状态仍由语义色表达。

## Token

| 语义 | CSS Token | Light | Dark | 主要用途 |
| --- | --- | --- | --- | --- |
| Signal | `--signal` / `--interactive` | `#0B6B63` | `#66BFB2` | 当前执行、已批准、主要交互 |
| Draft | `--draft` | `#7155C6` | `#A994F4` | 候选、草稿、尚未进入承诺队列 |
| Warning | `--warning` | `#96640D` | `#C6A15A` | 已排队、待审批、测量中、阻塞提醒 |
| Info | `--info` | `#3977F6` | `#78A5FF` | 已准备、发布中、过程信息 |
| Success | `--success` | `#2F7D58` | `#70BD8E` | 已发布、已完成、成功结果 |
| Danger | `--danger` | `#B84152` | `#D97986` | 失败、不可继续的错误 |
| Muted | `--ink-faint` | `#65716B` | `#8B9790` | 已归档、次要或非活跃状态 |

颜色值是当前基线。调整颜色时应优先保持语义不变，并重新验证文本、图标、边框和背景组合的对比度。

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

状态映射必须集中维护在 `statuses.ts`，组件不得重复编写嵌套条件判断。新增领域状态时，应先确定语义，再补齐类型映射和测试。

## 组件使用

### Badge

- Badge 是最基础的状态载体，始终同时显示可读文字。
- 使用 `signal`、`draft`、`warning`、`info`、`success`、`danger`、`muted` 七种语义变体。
- Badge 背景保持低透明度，边框与文字承担主要识别作用。
- 不为单个页面创建含义重复的新颜色变体。

### 卡片与列表

- Campaign 与 Publication 卡片可以使用顶部或左侧窄边缘强化状态。
- 候选、队列和执行阶段的差异应优先体现在窄边缘、Badge 和局部数字上。
- 不使用大面积高饱和背景区分普通状态，避免降低内容可读性。

### 选项卡与指标

- Planning、Production、Complete 等视图可使用对应语义色作为选中指示线和计数颜色。
- 未选中状态保持中性，避免多个颜色同时争夺注意力。
- 数字颜色必须配合明确的文字标签，不能单独依赖颜色解释含义。

### 阻塞与错误

- Warning 用于仍可等待或恢复的阻塞；Danger 用于明确失败。
- 阻塞信息同时提供图标、文字和边框，颜色不是唯一提示。
- 错误态不应误用 Warning，以免弱化失败的严重程度。

### 平台图标

- 使用 Iconify Simple Icons，并在 `platforms.ts` 中集中维护图标类名和颜色。
- X 与 GitHub 使用 `currentColor`，确保在浅色和深色主题中保持对比度。
- 平台品牌色只应用于小尺寸图标；平台名称继续使用正常前景色。

## 无障碍要求

- 所有状态必须有可读文字，不使用只有颜色的圆点或边缘作为唯一信息源。
- 小字号文字优先使用实色前景；透明度主要用于背景和边框。
- 交互控件必须保留现有焦点环、键盘操作和禁用状态。
- 浅色与深色主题都要检查正文、Badge、图标、边框和提示背景。
- 如扩大色彩使用面积或降低字号，应重新测量 WCAG 对比度，而不是沿用小面积状态色的结论。

## 变更与验证流程

1. 在 Penpot 中更新对应 Token、主题和组件变体。
2. 同步修改 `main.css` 中的 Light、Dark 与系统主题回退值。
3. 在 `statuses.ts` 或 `platforms.ts` 中维护集中映射，避免组件内重复条件逻辑。
4. 为完整枚举映射补充或更新 Vitest 测试。
5. 使用代表性数据检查 Planning、Production 与 Publications 的浅色和深色主题。
6. 验证状态文字、图标、边缘和 Badge 一致，浏览器控制台无错误。
7. 在 PR 描述中保存本次 Before/After、测试结果和一次性 QA 结论。

一次性 QA 截图和本机绝对路径不进入长期文档。确需在仓库保存视觉证据时，应使用脱敏示例、仓库相对路径和压缩后的资源文件，并说明对应版本。
