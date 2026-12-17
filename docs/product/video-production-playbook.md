# 视频制作：从叙事设计到返工复盘

本页将 Table-VideoSOP 的制作方法接入 Studio。适用于产品演示、口播配画面、MG 讲解；按当前任务取用，不要求每期填完所有表。它是文档与 Skill 执行约定，不是新增的 API、自动检查器或 Campaign 状态。

## 参考依据与取舍

2026-09-26 首次阅读一只桌子的 [Table-VideoSOP，commit b0f61e2](https://github.com/duoduoler-ops/Table-VideoSOP/tree/b0f61e234e911691b8685512bd0c443dd1900a77)；2026-11-26 同步吸收至 [commit 4968fe4（2026-11-22）](https://github.com/duoduoler-ops/Table-VideoSOP/tree/4968fe4e33b3bb52f31a3d5cbff0bab570a4eb80)。重点参考其 [制作 SOP](https://github.com/duoduoler-ops/Table-VideoSOP/blob/4968fe4e33b3bb52f31a3d5cbff0bab570a4eb80/docs/02_制作SOP.md)、[镜头剧本](https://github.com/duoduoler-ops/Table-VideoSOP/blob/4968fe4e33b3bb52f31a3d5cbff0bab570a4eb80/templates/镜头剧本.template.md)、[验收与返修](https://github.com/duoduoler-ops/Table-VideoSOP/blob/4968fe4e33b3bb52f31a3d5cbff0bab570a4eb80/docs/04_验收与返修.md)、[DESIGN 建立与校验](https://github.com/duoduoler-ops/Table-VideoSOP/blob/4968fe4e33b3bb52f31a3d5cbff0bab570a4eb80/docs/09_DESIGN建立与校验.md)、[复盘模板](https://github.com/duoduoler-ops/Table-VideoSOP/blob/4968fe4e33b3bb52f31a3d5cbff0bab570a4eb80/templates/复盘.template.md)，以及 MIT 许可的 `scripts/stillness.mjs` 运动体检和 `motion-kit` 物理默认件（已分别落地为 `pnpm video:stillness` 与 `scripts/video/motion-kit.mjs`）。

动画表演与运动设计参考 [DESIGN.md 的动画原则资料](../../DESIGN.md#已确认的动画方法)，其中收录 CLIP STUDIO 的中文解释与示例、维基百科术语索引和既有 Adobe 英文参考。按镜头目的选择适用原则；本期动作参数与已采用样片仍在 Brief 中固定具体版本。

以下是结合 Studio 现状的判断。上游提供方法与模板，没有附带完整制作工程；作者披露的局部测试不能证明 Studio 已完成端到端制作验收。

| 值得借鉴 | Studio 现状与缺口 | 本次接入 |
| --- | --- | --- |
| 按叙事任务划段，明确画面增量 | 已有脚本、分镜和 Shotcraft 镜头参考；缺少统一的「声音已说什么、画面再补什么」检查 | 在分镜中补段落设计与观看过程，再选效果 |
| 静态风格与动态风格分别有样本依据 | 已有设计系统、栏目设定与实际成片；静态截图不能说明运动手感 | 在 Brief 引用适用的视觉约定和已采用样片，只补当前使用的参数 |
| 同类复用范例，新做法先验证 | 已有预览与审片，可减少反复从零试样的成本 | 同类成片连看对标；无范例或高返工风险时，验证真正的难点 |
| 配音驱动时基，给输入与结果留阅读时间 | 已有选定 Takes、字幕与时轴检查 | 未选定音频时只做语义规划；录屏保留输入、操作与真实结果的关系 |
| 验收有范围、有证据，返修只检查受影响部分 | 已有哈希绑定审片与输出校验 | 分开记录技术校验、画面审看、声音审听；用改动影响表确定复查范围 |
| 复盘同时保存好样例、返工原因和可删规则 | 已有 24h／7d 指标，缺少统一的制作学习模板 | 在创作笔记写定性复盘，现有数值仍回 Studio；经验更新到相关 Skill |

## 落在现有入口

```text
飞书创作笔记：故事与视觉方案
  → Brief：本期视觉约定；脚本：作者确认措辞；分镜：段落与观看过程
  → 采用制作稿：固定本地不可变工作区快照 / sourceRevision
  → Shotcraft 选参考 + 当前制作工具：复用范例或验证新做法
  → 现有母版校验与导入 → Studio 审片 → 平台包与发布
  → 制作复盘 + 24h / 7d 效果记录 → 更新范例与必要规则
```

| 信息 | 唯一落点 |
| --- | --- |
| 未采用的视觉、分段、旁白想法 | 该期飞书创作笔记 |
| 已采用视觉约定、脚本、分镜及稳定素材引用 | Studio 本地工作区快照（`.studio/control/`）的 `brief.md`、`script.md`、`storyboard.md` 与现有资产清单 |
| 当前阶段、下一步、所选 Takes、审片意见、批准、发布和指标 | Studio 本地控制数据；不再建 Markdown 进度／审批台账 |
| 工程、预览、抽帧、测量日志 | 被忽略的本地制作工作区；需持久化的二进制交给 Drive/COS |
| 视频分类归档与多端取用副本 | Google Drive `YunYouJun-Videos/<project>/<YYYY-MM-campaign-slug>/`；与 Studio 自有 Drive/COS 审片回执互补，不替代 `assets.yunyoujun.cn` |
| 正面范例 | 笔记或 Brief 引用媒体资产 ID、哈希、时间段和适用条件；媒体仍在 Drive/COS |
| 定性制作复盘 | 该期飞书笔记；引用 Studio 原始审片意见，避免维护第二份问题状态 |
| 可公开的通用方法 | 脱敏、审阅后整理到 `YunYouJun/docs`；本页保留 Studio 接入约定 |

采用过程继续使用[现有制作稿入口](./production-workflow.md#制作稿采用)。模板中的栏目是 Markdown 内容，不是新增请求字段；不向 API 发送 `design`、`segments`、`qaStatus` 等虚构字段。

### Google Drive 视频分类归档约定

```text
YunYouJun-Videos/
├── _archive/                    # 退役系统的冷归档（非日常热数据）
│   └── 2026-11-legacy-migration/
│       ├── cloudbase-full-export-2026-11-29.json
│       └── studio-content-final-101b55b-2026-11-28.tar.gz
├── _shared/                     # 跨期共享控制面、2D 源资产与参考库（pnpm studio:sync）
│   ├── control/                 # Studio 本地控制状态与工作区快照（与 .studio/control/ 同步）
│   ├── assets/                  # 跨期复用 2D 源资产（与 .studio/assets/_shared/ 同步，如 psd/）
│   │   ├── MANIFEST.json        # path + driveFileId + sha256 增量同步清单
│   │   └── psd/                 # 只读源 PSD（不上传拆层中间 PNG 与渲染缓存）
│   └── references/              # 跨期参考素材库（与 .studio/references/ 同步）
│       ├── MANIFEST.json        # path + driveFileId + sha256 增量同步清单
│       ├── motion/              # 动效、运镜、转场与节奏参考
│       ├── composition/         # 静态构图、排版、封面与配色参考
│       └── audio/               # 配乐情绪、SFX 与节奏参考
├── <projectId>/04-renders/      # Studio 成片同步维护的项目版本与 MANIFEST.json
└── <project>/                   # 对应项目仓库短名，如 fairy-tale-xiaowu、yun
    └── <YYYY-MM-campaign-slug>/ # 对应一次企划，如 2026-11-ios-1.0-launch
        ├── 01-brief-and-script/ # 定稿 Brief、口播稿、分镜快照（Markdown / PDF）
        ├── 02-recordings/       # 原始录屏、实拍截图、品牌资产快照
        ├── 03-audio/            # 选定口播 Take、BGM、SRT 字幕
        ├── 04-renders/          # 最终成片（16x9 / 9x16 / 预告版）与校验报告 / SHA-256
        ├── 05-covers/           # 各平台封面图
        └── 06-archive/          # 去依赖后的可复现工程归档（不含 node_modules、.hyperframes、缓存）

YunLeFun-Models/                # 独立跨项目 3D 模型库（与 .studio/models/ 同步，pnpm models:sync）
├── MANIFEST.json                # path + driveFileId + sha256 增量同步清单
├── CATALOG.json                 # 模型索引：分类、标签、来源仓库/提交、SHA-256 与预览入口
├── characters/                  # 角色模型（如 xiaoyun-chibi/）
├── vehicles/                    # 交通工具（如 yunbot-01/）
│   └── <asset-slug>/            # 推荐结构：asset.json、README.md、preview.png、preview.html、<assetId>.glb
├── buildings/                   # 建筑与地标
├── scenes/                      # 舞台与空间场景（如 keynote-studio/）
└── props/                       # 道具、家具与立牌（如 xiaoyun-standee/）
```

1. 本地制作和高频渲染仍在被忽略的 `.studio/videos/` 完成，阶段成品核验后再归档到 Google Drive；跨设备共享的四个热库（`control`、`assets`、`models`、`references`）统一通过 `pnpm studio:sync <status|push|pull>`（或拆分为 `pnpm control:sync`、`pnpm assets:sync`、`pnpm models:sync`、`pnpm references:sync`）按 `MANIFEST.json` 做增量同步（`.studio/style-assets/` 保持独立，不混入上述目录）。
2. Google Drive 用于分类归档与跨端预览/分享；Studio 控制面审片回执与公开静态资源（`assets.yunyoujun.cn`）仍走自有 Drive / COS。
3. 严禁上传 `node_modules/`、`.hyperframes/`、未筛选中间缓存或 `.env*` 等私密凭证；`06-archive/` 归档前须解引用外部软链接，确保自包含。
4. 默认保持私有权限，未经作者明确要求不开启公网任意访问（`anyone`）。
5. **只上传定稿与必要复现资产（不传废稿）**：云盘仅归档已确认的定稿成片（及 `MANIFEST.json` / SHA-256 清单）；探索阶段的废稿或已被新版替代的过渡版本不上云盘，并在本地 `.studio/videos/` 中按需清理。
6. **模型资产统一进 `YunLeFun-Models/`**：跨期、跨项目复用的 3D 模型统一按类型归入 `YunLeFun-Models/<category>/<asset-slug>/`，项目归档目录的 `drive-archive.json` 通过引用关联，不重复存放预览图与预览页。

### 按项目同步成片

从审片台点击「Drive 同步」可直接定位该项目。按名称找不到共享根目录时，Studio 会核对本机企划的 `drive-archive.json`，通过唯一的历史 ID 验证名称、目录类型和共享范围。遇到多个 ID 时停止。只读查询达到配额后会有限重试，写入失败时先检查轨迹并重新预演。

1. 准备支持 `readonly` 和 `mutate` 子命令的 Google Drive CLI，使用同一账号执行 `gdrive auth login`。可在启动 Studio 前通过 `GDRIVE_BIN` 指定可执行文件。默认依次查找 `~/.gemini/{antigravity-cli,antigravity}/plugin_bin/gdrive/gdrive` 与 PATH。云端需要一个唯一的私有 `YunYouJun-Videos` 根目录。Studio 不修改共享权限，遇到公开、全域共享或无法核实的目录会停止。
2. 只把定稿放到 `.studio/publish/<企划目录>/vN/`。用 `publication-preparation.json` 记录 `version`、`campaignId`、`sourceRevision` 和 `assets`，来源提交须匹配本地已采纳的企划。每个视频记录固定的 `id`、`localPath`、`bytes`、`frames`、`sha256`、`qa` 和可选的 `captions`。质检报告须匹配文件名、字节数、解码帧数与哈希，且 `failures` 为空。最后生成覆盖清单、质检报告和素材的 `SHA256SUMS`。只同步列出的横竖屏与短片 MP4、关联 SRT 和校验清单内的封面。质检报告、工程、凭据和中间产物留在本机。
3. 运行 `pnpm studio`，进入 **工具 → 成片同步**。选择项目和保留数，可勾选自动同步。点击「预演同步」核对文件与过期版本，确认后才会写入并保存策略。自动同步默认关闭，开启后 Studio 每两分钟检查新定稿。可随时暂停后续同步。此操作独立于审批、发布和 `pnpm studio:sync` 的三个热库。

**版本与恢复**　每个项目首次只同步最新定稿，以后保留最近 3 次成功同步的不同定稿，也可选 1 版。同一企划按数字版号排序，跨企划按 Studio 企划创建时间排序。修改已同步的成片请升版。相同视频 ID、同名字幕和封面沿用当前 Drive 文件链接。相同内容跳过上传，旧版本引用的文件按需在云端复制。云端清单通过校验后，才把过期版本独占的文件移入回收站。保留数不涉及 Drive 自带的修订历史、本地定稿、手工归档或其他项目。同步中断时保留原定稿目录并重新预演，Studio 优先补完中断的版本。保管好本机 `.studio/drive-sync/` 下的项目记录，记录缺失或远端校验不一致时不会自动接管现有清单。

**AI 控制**　内置 Codex 自动连接 `studio_drive`。用 `studio_drive_list` 查项目，用 `studio_drive_preview` 提交 `projectId`、`keep`（1 或 3）和 `automatic`。预演无阻塞时，`studio_drive_apply` 使用相同参数与返回的 `planId`，在 Codex 面板确认后执行。用 `studio_drive_pause` 暂停该项目，已有文件保持原样。

外部 MCP 客户端以仓库根目录为工作目录，启动 `node apps/web/scripts/drive-mcp.ts`（或 `pnpm --silent studio:mcp`）。通过进程环境传入本机 `STUDIO_URL` 和 `STUDIO_AUTOMATION_TOKEN`，后者需与启动 Studio 时设置的 `NUXT_STUDIO_AUTOMATION_TOKEN` 相同且至少 32 字符。外部客户端使用 `NUXT_STUDIO_AUTOMATION_USER_ID` 对应的项目，留空时使用本机用户。将写入工具设为需要本人确认，勿把令牌写入仓库。

## 当前默认制作顺序

沿用 [DESIGN 1.0 视觉基线](../../DESIGN.md)：作者提供文字稿后，整理口播稿，按句意做分镜草案并规划音乐／音效意图；选定实际口播 Take 后按真实时长细化镜头和字幕，再制作画面、放置音效、铺音乐与混音，最后合成审看和审听。正式时码来自实际口播，九秒风格测试只提供视觉和节奏范例。音乐可以在分镜阶段选情绪与段落，不必等画面全部完成才考虑声音。

## 制作引擎选型：HyperFrames 与 Remotion 双轨

Studio 底层数据模型（`VideoProductionEvidence.engine`）与成片收口工具（`pnpm video:stillness`、`pnpm video:receipt`）均为渲染器无关设计，允许按片型选择 HyperFrames 或 Remotion：

| 维度 | HyperFrames（`0.9.x`） | Remotion（`4.0.x`） |
| --- | --- | --- |
| **优先场景** | 30–90 秒快节奏产品发布/功能演示、需 Registry 现成动效组件、需桌面/网页 Studio 拖拽微调，以及 `packages/still-motion` 编译出的 WebGL2 2.5D 静止系角色视频 | 1–3 分钟以上多镜头长片、强系列化栏目复用（将 `DESIGN.md` token、小云表情包、字幕与录屏框沉淀为长期 TypeScript 组件库）、数据驱动批量渲染 |
| **工程路径与隔离** | 独立放在被忽略的 `.studio/videos/<slug>`；新建或进行中工程锁定 `0.9.x`（如 `0.9.104`），已归档旧工程保持原锁版本以保可复现 | 通过 `pnpm video:remotion:init --out .studio/videos/<slug>` 生成独立工程（自带锁文件）；**严禁**把 React / Remotion 依赖写入主仓库根 `package.json` 或 `pnpm-workspace.yaml` |
| **通用原语与授权** | `scripts/video/motion-kit.mjs` 可用 esbuild 打包接入；Apache 2.0 商用无限制 | `init-remotion` 自动同步 `DESIGN.md` token 与 `scripts/video/motion-kit.mjs`；Remotion 对个人及 3 人以下团队免费（扩大团队或商业分发前核对官方授权） |
| **校验与收口** | 先走 `npx hyperframes check --json` + `snapshot`，再走 `studio-video.mjs verify` 或通用 `pnpm video:receipt` | 在独立工程内跑 `pnpm typecheck`、Studio 预览与渲染，完成后统一走 `pnpm video:stillness` 与 `pnpm video:receipt verify/master` 导入 Studio |

## 开工前：设计观众的观看过程

使用[按需填写模板](../templates/video-production.md)，由 Agent 从已有材料整理，作者只判断有分歧的创作选择。进入分段前，如口播或故事主线仍需打磨，可先按需过一遍[叙事与传播自检方法](./storytelling-playbook.md)（前两秒信息差、Layer 3 价值、「但是／因此」因果推进与伏笔回收）。

1. 复用已有栏目设定、产品品牌和已采用成片。在 Brief 写清适用的配色、字体、构图、字幕安全区、运动方式与允许变化；静态和动态分别引用证据。未知项写待验证，不能从一张截图推断动画参数。复杂系列确需独立 `DESIGN.md` 时只引用其精确版本，不另抄一套参数。
2. 按叙事目的、视觉关系、制作路线或风险变化分段，先写各段看点与「镜头怎么走」。每段回答声音已提供的信息、画面新增的证据／关系／情绪、必需文字和素材来源；尽量每句有分量的配音安排一次有份量的画面变化或取景切换，不按一句话一镜头机械切割；若涉及分层、视差、透视或真实 3D，在分镜开头列出《全片空间镜头表》统一评估观看收益与阅读代价。
3. 先写主体的起点 → 动作 → 结果，再划镜头；说明视线、阅读停顿与每个接点延续的主体、动作、因果或注意力，以及切换动机，最后选择 Shotcraft 卡片或设计图。保留必要的阅读与情绪停顿，不为持续运动添加无关装饰；同章内容优先连续演进，不用一帧硬切清场。
4. 选定配音或口播 Take 后，核对内容、顺序、停顿与实际时间。规划估时明确标为估计，字幕区间不能冒充逐词起音。静音作品写明其独立时基。编写含录屏的剧本时，当场核对源片真实区间，找不到或看不清立刻改画法；连续录屏少硬剪、多局部加速。
5. 优先揭示会造成返工的缺口，并给出替代路线。例如真实录屏缺失时可以先做其他段落，但不能生成一个结果界面冒充产品证据。生成素材可表达隐喻和情绪；参考图分别注明角色、画风、构图等职责。

这些工作合并进已有制作稿预览和审片，不新增逐表审批。既有明确授权继续有效；只有尚未决定且确实影响结果的选择才询问。

## 制作中：复用范例，验证风险

**同类型**需要视觉系统、对象变化方式、镜头方式及观看条件仍适用。记录一个准确的已采用范例，完成后比较主体可读尺度、信息推进和阅读节奏。换成竖屏或明显更密集的文字时，重新检查变化的条件。

**新类型或高返工风险**先做一段覆盖难点的实际预览，例如复杂遮挡、对象交接或新的空间运镜；写明验证问题和通过条件。沿用已有样片／预览确认，确认后登记为下次范例。无风险时跳过，不能以简单标题动画证明复杂交互已通过。

- **物理动效与声音节制**：程序化动效可调用 [scripts/video/motion-kit.mjs](../../scripts/video/motion-kit.mjs)，按职责区分缓动曲线（`ease.camera` / `push` / `reveal` / `travel` / `process` / `leave` / `fall`），并用 `LAG`、重力下落挤压回弹 `drop` 与余摆 `sway` 做出分量感；注意快到看不出过程也算突现，字与图只等比缩放，新零件先出样张。同类元素连续出现（如多条列表卡片或标签相继弹出）时，只给首个或重点配一次音效，避免机械连响。

| 常见问题 | 优先检查 |
| --- | --- |
| 画面像幻灯片 | 删去解释性标题后，关系或证据是否仍成立；后续事件是否承接前一步，主体状态与注意力是否无故重置 |
| 运动太快或突然 | 先检查过程与转场分到的时长，再检查预备、停稳，最后调整曲线；时间不够时删减非关键变化 |
| 录屏读不清 | 分别检查完整输入态与结果态的稳定阅读时间，等待可压缩，关键过程不能一起加速 |
| 接点跳变或露底 | 看相邻镜头首尾状态、交接对象、图层与裁切，并检查接点两侧连续帧 |
| 声音错位或重复 | 裁切、变速、替换素材后重新对点；抽取原声后检查容器音轨是否重复播放 |

不把上游的单次秒数、静止比例或检测阈值设成通用合格线。输出时可用现有工具生成总览与关键动作密集帧定位问题；这些证据不代替正常速度审看、审听。

一段交接只需写清：输入 `sourceRevision`、素材 ID／哈希、源片与成片入出点、首尾状态、音轨策略、源码与复现入口、实际检查及未解决项。需要对比两套方案或拆分独立片段时，可在互不重叠的写入范围或独立 worktree 中并行推进，并按同一验收标准汇总对比，不直接覆盖主分支或已有改动。

## 审片与返修：先确定影响范围

沿用现有母版回执和 Studio 审片。技术检查、画面审看、声音审听分别写实际结果：通过、未通过、未验证、不适用及原因。每项注明对象哈希、范围与证据；这些是交接文字，不是新的 API 枚举。

- **草稿交接与同帧候选**：未采用的草稿阶段仅交付预览路径、检查结果与三行关键说明；当视觉方向或风格有两种理解且全片重渲成本高时，先做**同帧候选**（同一帧并排 2–3 套方案）由作者选定再渲染。
- **渲染器无关运动体检与原生音画自检**：成片渲染后，Agent 应把自动化体检（`pnpm video:stillness --video <mp4> --out <dir> [--cut ...] [--reading ...]`、`pnpm video:receipt verify --qc`、`pnpm video:portrait-sim`）与**原生带声音完整观看/试听成片**结合起来，排查逐帧静止、帧率错配抖动、锚点/接触错位、音画对点与 `< 2s` 短停留文字，按时间戳定位并自主修复重渲；进入最终采用与发布判断时，仍需作者 1 倍速人工审看、审听最终文件。

已有 Studio 审片意见保留作者原话。新反馈在授权写回时使用现有审片接口，绑定当前预览与时间点；Agent 的诊断与修复建议单独表述。修改前整理「改什么、保持什么、复查什么」，不要把用户意见改写后冒充原话；返修先局部试渲并跑完检查、附改前改后同帧对照后再递增版本号。

| 本次变化 | 复查范围 |
| --- | --- |
| 配音内容、停顿、顺序或时长 | 对应画面、字幕、声音点与后续时间；重新审看受影响段落和接点 |
| 只调音色、增益或配乐，时长不变 | 声音、混音与最终合成；沿用未变画面依据 |
| 改画面、裁切或入出点 | 画面、接点、对应字幕遮挡和声音；时长变化时追踪下游 |
| 只改字幕文字、断句或样式 | 字幕与对应画面；事实变化先更新采用稿 |
| 只改平台标题、简介、标签 | 平台包与成片承诺的一致性，复用已验证媒体 |
| 文件改名且哈希相同 | 引用路径与可访问性；原检查可按原哈希引用 |

局部复查不会保留已失效的发布批准。源稿、素材或平台包改变时继续执行 Studio 的版本与审批规则；同路径换了内容不能沿用旧哈希结论。新导出仍需验证最终交付字节；片段通过后检查完整总装，不能用局部预览代表全片。

平台包生成时逐项对照：标题／封面承诺、成片对应证据、正文和 CTA。成片缺少依据时，调整承诺或回到制作补证据；不让宣传措辞扩大实际能力。

## 交付后：制作经验与传播效果分别复盘

按模板先记满意片段及可复用条件，再看返工。把问题分为：规则缺失、已有规则未执行、本期特例、尚未验证的判断。已有规则未执行时修入口或模板的触发位置，优先合并重复条目；每次增加规则，同时检查是否能删减一项负担。

制作效率先在飞书记录口径一致的首轮通过段数／实际送审段数、返工轮数和主要耗时；未测量写未知，不补估计数字冒充实测。Studio 已有 `productionMinutes` 与平台 24h／7d 指标；制作细分数据没有专用字段，暂不扩展 API。窗口未到时不提前伪造观测记录。

连续两期观察返工与耗时，再决定是否需要产品化的段落面板、范例库或动态检查器。播放量与完播率只作为观测，不从单期变化推出制作方法的因果效果。本轮已完成文档接入，尚无采用本流程的真实成片验证。

## 来源与改编

本页与配套模板、相关 Skill 补充基于一只桌子的 Table-VideoSOP 文本改编，按 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 署名；[scripts/video/stillness.mjs](../../scripts/video/stillness.mjs) 与 [scripts/video/motion-kit.mjs](../../scripts/video/motion-kit.mjs) 基于上游 MIT 许可代码改编（同步至 commit `4968fe4e33b3bb52f31a3d5cbff0bab570a4eb80`）。有改动：收敛到 Studio 既有存储与审批入口、按需取用模板、保持制作引擎和已获授权、移除默认并行与强制人工外部生图绑定，并按 ESM / `@antfu/eslint-config` 与 macOS 符号链接适配工具脚本。未引入上游封面、截图或角色素材。详见[第三方声明](../../THIRD_PARTY_NOTICES.md#table-videosop)。
