# 小云梦工坊视频风格初始化

2026-09-29，作者明确选择「延续小云梦工坊：蓝白、轻松自嘲、温暖收尾」。本次接入已有 Studio，沿用 [Table-VideoSOP a51fea1](https://github.com/duoduoler-ops/Table-VideoSOP/tree/a51fea1c8a1e6b9b0a5d1d42491fd58978816dd0) 的初始化、静态与动态分开验证的方法。上游是 SOP 资料包，没有可直接安装的 `SKILL.md`；本地复用现有 Studio skills。

## 接入位置

| 需要 | 本次落点 |
| --- | --- |
| 个人创作风格的唯一来源 | 根目录 [DESIGN.md](../../DESIGN.md)，含视觉基线、采用证据、角色引用、动作范例与待校准声音范围 |
| 工作台入口 | 「创作 → 视频风格」`/style`，三个静态构图、扁平 Q 版 V2／V1 角色对照、三种表情画廊、静音样片播放器、完整说明、下载与复制交接 |
| 后续 Agent 读取 | 根目录 AGENTS、镜头设计／视频制作／封面 Skill、本地 Codex Campaign 任务提示 |
| 本期采用 | 原有 Brief → 制作稿采用 → Git commit / `sourceRevision`；不增加 Campaign API 字段 |
| 制作规范 | [制作方法](./video-production-playbook.md)与[按需模板](../templates/video-production.md) |

页面从 `DESIGN.md` 原文解析数据，样张直接使用其中的配色、字体栈与参考地址；下载保留全文，复制交接提供同一版本的摘要和读取指令，并适配 Codex 的 4000 字任务输入上限。交接摘要只带当前角色，对照版留在完整文档中。外部工具需同时附上下载的 DESIGN 文件。页面状态来自文件，不用本地勾选冒充持久化批准。状态区分 candidate、unverified、ready-for-review 和 adopted；技术检查通过后可送审，只有实际采用后才记录 adopted，并在同一次修改中更新证据与范围。

## 当前初始化范围

2026-09-30 作者提出「其他表情、静态排版、动态节奏 可以先确定？」。当时记录为 **DESIGN 1.0.0 视觉基线**，当前 1.0.1 补充局部漫符修复，采用范围与原话见根文件 `visualAdoption`，当时参考视频固定为 v4 的哈希。

- 已采用：蓝白、轻松自嘲、温暖收尾；经典动画原则；V2 角色；平常／惊讶／无奈三种神态；开场／关系／收尾三种排版；工位 `expo.inOut`、消息 `expo.out`、弧线跳跃与反转停顿。
- 局部修正：v5 将惊讶符号绑定到角色头部右上方并收紧线条，跟随跳跃与倾斜；表情资产和原有动作时序不变。v6 根据漫画参考改成三束外宽内窄的蓝色放射漫符，原有锚点和全部动作时序继续沿用。参考 v4 的节奏采用、v5 定位修复和 v6 形状修复分别保留。
- 尚待校准：口播、音乐与音效。作者明确「文字稿我之后再准备」，待稿件到位后进入有声制作。
- 历史项目：保留该期产品品牌及采用稿；当前栏目基线不覆盖已有成片。

## 后续怎样开始

**文字稿 → 口播稿 → 分镜草案与声音意图 → 实际口播 Take → 按真实时长细化分镜 → 画面、字幕、音乐音效 → 合成审看与审听。**

先把内容整理成自然口语，再按句意设计画面和神态。分镜阶段就注明音乐情绪与音效触发点；取得真实口播后再确定时码、制作动画并混音。稿件与分镜允许相互微调，不从估时直接生成最终字幕与动作时轴。

当前无需重选视觉。声音的音色、语速、提示音和配乐听感在首段真实口播样片中一起校准；九秒静音测试不完成声音定稿，也不限定下一期视频时长。具体顺序见 [DESIGN 的后续制作顺序](../../DESIGN.md#后续制作顺序)。

DESIGN 按版本继续积累新场景、姿态与制作经验。现有基线直接沿用；普通定位修复、媒体检查与资料整理由 Agent 完成。具体 Campaign 沿用现有 Brief、制作稿采用和素材库流程。

## 环境检查与制作路线

本轮实查 Node 24.18.0、pnpm 11.20.0、FFmpeg／FFprobe 8.1.2、Codex CLI 0.154.0 可调用。仓库要求 Node 24.11.0，当前版本存在差异。应用依赖已安装。新建独立动作测试工程，未改动历史视频的引擎或版本。

既有 ak-ui 工程声明 HyperFrames 0.8.20；其他历史母版可能有自己的渲染 pin，制作时读取对应工程与回执，不能从安装状态推断所有项目版本相同。0.2.0 与 0.3.0 校准使用 HyperFrames 0.8.91；0.4.0 卧室修复时当前 v2 工程经版本检查升级到 0.8.94 并通过 check。旧源码、版本记录和媒体保留在 revisions/before-bedroom-fix；ak-ui 等历史项目未改。v4 新工程经版本检查由 0.8.94 升至 0.8.95，升级验证与新组合 check 均通过；v3 及其他历史工程未改。渲染校验结果以各工程 report 和 DESIGN 中的具体记录为准，未上传或发布。

## 已采用角色与样片复现

- 当前角色 v2：`.studio/style-assets/43c0d75a15d9f8e0d90260aae35c1ecfc8c91994e84e7ea4944031d3c148d3d5.png`，1144×1375，RGBA；生成工具为内置 imagegen。v2 参考 v1 进行编辑，减少细节，仍有少量柔和阴影。
- 对照角色 v1：`.studio/style-assets/d39b2e81d99ade50c56cad328b4145e7325015cec2b53888043db7c75f2ae0ee.png`，1145×1374，RGBA。
- 输入参考：`YunYouJun/yun` 固定版本 `81b359ca3bc49eb6a0c675d3f789bc727f65436b` 的 `images/yun-no-hairpin.png`。
- 生成提示词：v1 为 `.studio/style-assets/imagegen-prompt.txt`；v2 为 `.studio/style-assets/imagegen-flat-v2-prompt.txt`。v2 要点为约 2.5 头身、更少的大色块、简化眼睛与服装细节、保留身份识别点。提示词是设计意图，不替代生成图的实际检查。
- 已采用的表情：`.studio/videos/xiaoyun-style-calibration-v4/assets/xiaoyun-surprised.png` 与 `assets/xiaoyun-resigned.png`；对应 SHA-256 分别为 `46628333de0ccee1fec6f16e93f81635f42012cde5150679a30c1b4a2f949416`、`97986eef2e183a4aaa0cc4beed94586ba919326d032f77bea6130c60445ba193`。内置 imagegen 基于已采用 V2 编辑，均为 1144×1375 RGBA。完整提示词在同工程 `expression-prompts.json`，素材来源、透明度和轮廓边界在 `expressions.json`；可见边界约 2px 的差异保留记录，不能宣称像素级同一身体。
- 当前修正版工程：`.studio/videos/xiaoyun-style-calibration-v6/`，视频 `renders/xiaoyun-style-calibration-v6-manga.mp4`，SHA-256 `f4c34676851eb578cdda9472ee8f8089a70e01a899c93d19b9e72a825c0ccac3`；独立工程由 HyperFrames 0.8.95 升至 0.8.96，检查与复现见工程 REPORT。v5 及 DESIGN 1.0 快照 `.studio/style-assets/design-v1.0.md` 保留。v4 和 DESIGN 快照 `.studio/style-assets/design-v0.6.md` 保留，作为采用时参考。
- 此前表情动态工程：`.studio/videos/xiaoyun-style-calibration-v4/`；读其中 BRIEF、shot-plan、package.json、REPORT 和 check.json 后复现。视频 SHA-256 为 `7458f6ae2590d93b818c626569e30d4a1b00fbeb5149d1c0a4e8589ff67f9dd0`。该轮文件为 `renders/xiaoyun-style-calibration-v4-expressions.mp4`，使用 HyperFrames 0.8.95；平常观察、惊讶跳跃、无奈回稳，表情在情绪节点硬切，整图变换继续使用统一容器。
- 上轮 v3：`.studio/videos/xiaoyun-style-calibration-v3/`，样片 SHA-256 为 `211d1a0a7081a733837607a1544a00089f06f52c1971d125338aa67e9ff1ba85`，HyperFrames 0.8.94，DESIGN 快照 `.studio/style-assets/design-v0.5.md`。保留作表情扩展前的动作对照。
- 上轮 v2：`.studio/videos/xiaoyun-style-calibration-v2/`；卧室修复样片哈希 `dbf0cf0c8c1e5035d61a343ced05217c00b16ce61a299188d5687362cbb65d57`，DESIGN 快照 `.studio/style-assets/design-v0.4.md`。保留作较克制节奏的历史对照。
- 上一版工程：`.studio/videos/xiaoyun-style-calibration-v1/`；对应 DESIGN 快照 `.studio/style-assets/design-v0.2.md`。保留作历史对照，不将 v1 检查结果当成 v2 的证据。
- 媒体：被忽略的 `.studio/style-assets/<sha256>.png`／`.mp4`。工作台 `/api/style-media/<hash>.<ext>` 仅开发模式且已登录可读，验证文件名、目录和完整哈希，支持浏览器拖动所需的字节范围请求，部署后返回不可用。未自动上传到公共 CDN。

媒体不能只放在工具的生成目录。需要跨设备或部署后使用时，通过现有 Drive/COS 素材流程保存，并替换 DESIGN 中的稳定 URL／资产引用；不可伪造云端资产 ID。

## 下一期可用的开工指令

```text
读取 DESIGN.md 与 studio-video-shotcraft，沿用蓝白、轻松自嘲、温暖收尾。
角色沿用已采用范围；参考扁平 Q 版 v2，并按镜头需要使用迪士尼经典动画原则。
待作者提供文字稿后，整理口播稿和按句意编排的分镜草案，同时规划音乐与音效意图。
先核对该期最新采用稿和 DESIGN 1.0 视觉基线；沿用三种表情、静态排版和已采用动作节奏。
取得实际口播后，按其时长做“工位从办公室进入卧室，消息仍继续”的短样片。
检查因果、主体可读尺度、反应和笑点停顿；没有做过的播放或审听保持未验证。
保留项目源码与复现方式，结果作为候选交回，不替代已有 Campaign 的批准。
```

本轮动作测试使用 9 秒独立静音时基。下一期正式片段的约 10–15 秒仍只是工作量建议；未选音频时不冻结正式时间。用静态样张确认外观，再按真实口播细化已经采用的动作节奏；不要求作者逐格填写机器配置。

## 来源

方法文字基于一只桌子的 Table-VideoSOP 改编，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)，有改动：使用 Studio 既有入口与小云身份、候选与已验证分开、不移植默认并行、目录控制台账或固定运动阈值。角色引用的来源及其独立许可见 [DESIGN.md](../../DESIGN.md)。
