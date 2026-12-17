# YunYouJun Studio

云游君的开源本地优先（local-first）创作运营工作台（MIT 协议）。它管理内容项目、下一步动作、发布记录和效果复盘，沉淀了本地 MLX 配音流水线与可复现视频工程能力，并把适合自动化的单步流程交给 skills 执行。

> 本仓库开源代码与公开工作流文档（`.studio/` 个人运行时控制数据、飞书私有创作笔记、`.env*` 凭据以及 Drive/COS 二进制媒体资产均保留在本地或私有存储，永不提交至 Git）。

## Scope

- `apps/web`：Nuxt 4 本地工作台（运行于回环地址 `http://localhost:3000`）
- `packages/core`：与界面和存储无关的 Project、Campaign、发布平台与 skill receipt 领域模型
- `tools/voiceover`：`studio-voiceover` 本地离线 MLX 配音、强制对齐与自动化质量门禁子工具（MIT）
- `docs`：基于 VitePress（`vitepress-theme-yunlefun`）的公开工作流、SOP 与系统架构文档站
- `.agents/skills/studio-campaign-distribution`：多平台发布波次、`UTC+8` 排期窗口与渠道包规范
- `docs/product`：MVP 范围、视频制作 SOP、配音工作流与[设计系统规范](./docs/product/design-system/semantic-colors.md)

Studio 采用本地优先架构。Campaign 的控制记录、不可变工作区快照和审计回执存储在本地 `.studio/control/`，通过 `pnpm studio:sync` 或 `pnpm control:sync`、`pnpm assets:sync`、`pnpm models:sync`、`pnpm references:sync` 与 Google Drive `YunYouJun-Videos/_shared/` 及独立的 `YunLeFun-Models/` 增量备份同步。飞书为主稿创作端，Studio 通过采纳工作流导入对应快照版本。视频、封面与参考素材等二进制由 Drive/COS 或 Google Drive 归档库持有。

## Development

日常本地使用推荐一行启动：

```bash
pnpm studio
```

默认打开[审片台](http://localhost:3000/review)。左侧查看已校验的本地成片，切换同一时长的横竖主片可保留播放进度。右侧从「命令目录」复制调用方式，从「调用轨迹」展开实际执行结果。需要交给本地 Codex 时可以进入对应企划，原有[创作控制台](http://localhost:3000/)继续保留。

Agent 可调用 `studio_commands`、`studio_projects`、`studio_review`、`studio_trace`。同样的查询可用 CLI 获取 JSON，详见[审片与调用记录](./docs/guide/getting-started.md#审片与调用记录)。

```bash
pnpm --silent studio:agent commands
pnpm --silent studio:agent projects
pnpm --silent studio:agent review <projectId>
pnpm --silent studio:agent trace <projectId>
```

Studio 通过回环地址启动，控制状态和不可变快照保存在 `.studio/control/`。本地 Codex 使用 `workspace-write`，最近 20 次执行保存在被 Git 忽略的 `.studio/codex-tasks/`。同步、批准和发布分别授权。

需要用云乐坊账号验证工作区访问时，按[账号登录配置](./docs/guide/getting-started.md#使用云乐坊账号登录)设置获准账号，再用 `pnpm studio -- --login` 启动。

打开 [工具台](http://localhost:3000/tools) 或按 `⌘K` / `Ctrl+K` 搜索。内置工具直接打开，本机命令可复制到终端。

| 入口 | 可直接完成的操作 |
| --- | --- |
| [视频运动体检](http://localhost:3000/tools/video-qa) | 按项目名或文件名筛选 `.studio/videos/**/renders/` 和 `.studio/publish/**/qa/` 下的成片。用 FFmpeg 检查静止、构图停滞和硬切，在报告中点击时间点回看原片。最近 30 份报告可在页面查看，新报告写入 `.studio/qa/stillness/`。 |
| [竖屏遮挡预览](http://localhost:3000/portrait-preview) | 在本地成片的运动体检与竖屏预览之间切换，保留同一条视频。浏览器临时文件和 Drive 下载链接仅供预览。 |
| [本地配音台](http://localhost:3000/tools/voiceover) | 按[配音工作流](./docs/product/voiceover-workflow.md)安装可选依赖后，可创建示例、试跑 Mock、合成真实配音、试听不同候选并导出时间轴。 |
| [跨设备同步](http://localhost:3000/tools#studio-sync) | 打开工具台只比对本地清单。勾选范围后可预演推送或拉取，检查文件明细与冲突。确认后才写入，不强制覆盖冲突文件。 |

默认端口为 `3000`。需要指定端口或禁止自动打开浏览器时使用：

```bash
pnpm studio -- --port 3001
pnpm studio -- --no-open
```

按企划的唯一 `Campaign.id` 直接打开工作台或真人提词页面：

```bash
pnpm studio -- --port 3001 --campaign ak-ui-ai-2019-ui-7d27bff2
pnpm studio -- --port 3001 --campaign ak-ui-ai-2019-ui-7d27bff2 --recording
```

开始录音时，可以直接进入「创作 → 录音工作台」选稿：

```bash
pnpm studio -- --recording
```

工作台列出已读取的制作稿、项目主稿与飞书试读导出。选稿后按核稿、连接麦克风、短段试录并试听、逐段正式录制、下载或归档的顺序操作。支持选择 macOS 已识别的 iPhone 麦克风，首次系统连接仍需在手机与 Mac 上完成。完整操作见[录音流程](./docs/product/recording-workflow.md)。

查看单个项目的全部宣传活动（包括规划、制作、完成及归档）：

```bash
pnpm studio -- --port 3001 --project ak-ui
```

`--project` 支持完整项目 ID、名称或别名，不能与 `--campaign` / `--recording` 同用。同名项目会显示选择列表；正式 ID 精确匹配优先。列表展示当前账号已登记的活动。

`--campaign` 使用企划 ID，并非关联项目的 `projectId`。单独传 `--recording` 打开录音工作台，与 `--campaign` 同用时直接打开该企划的制作稿提词。启动后会等待页面就绪再打开浏览器；`--no-open` 仅输出页面链接。端口已被占用时命令会退出，请选择空闲端口，避免访问到其他项目。

首次使用 Codex 面板前，确认 `codex --version` 可用并已执行 `codex login`。Codex 不可用时 Studio 仍会正常启动，面板会显示诊断信息。

底层开发服务器仍可单独启动：

```bash
pnpm install
pnpm dev
```

本地执行 `pnpm studio` 默认使用 Nitro `fs` 存储控制记录与 `.studio/control` 中的不可变工作区快照；如需无状态纯内存联调，可设置 `NUXT_STUDIO_STORAGE_DRIVER=memory pnpm dev`。全部路由默认只允许回环地址（`localhost` / `127.0.0.1` / `[::1]`）访问，写操作要求精确同源 `Origin`，规划 API 支持本地 bearer `NUXT_STUDIO_AUTOMATION_TOKEN`。

跨设备备份与恢复 `.studio/control/`、`.studio/assets/_shared/` 和 `.studio/references/`：

```bash
pnpm studio:sync status
pnpm studio:sync push
pnpm studio:sync pull
```

也可以按需单独运行 `pnpm control:sync`、`pnpm assets:sync` 或 `pnpm references:sync`。

完整检查：

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

### Dependabot 自动合并

每周将 npm 和 GitHub Actions 的 minor / patch 更新分别分组。`Dependabot auto-merge` 在 PR 的 `CI` 成功后检查当前提交：`check` 和所有其他检查、commit status 都必须成功，且没有要求修改的 review。确认每项升级均为 minor / patch 后 squash merge，删除该 PR 的 Dependabot 分支，并显式触发主分支 CI。

大版本、无法识别的升级元数据、草稿、带 `do-not-automerge` 标签、人工追加提交，以及依赖清单 / 既有 workflow 之外的改动都保留人工处理。只接受一个签名验证通过的 Dependabot 提交；若 `main` 已前进，需要先让 Dependabot rebase，再通过 CI。其他检查超过 10 分钟仍未完成时不合并，重新运行 CI 即可重试。

合并工作流只执行主分支上的策略脚本，不 checkout 或执行 PR 代码，不读取 PR 构建产物，也不使用个人访问令牌。仓库当前套餐不提供私有仓库的分支保护，因此在脚本中明确检查上述条件，而不是依赖 `gh pr merge --auto` 等待 required checks。策略测试包含在 `pnpm test` 中。

## Initial workflow

```text
项目 + 宣传主题 -> 候选池 -> 近期队列 -> 确认摘要/平台/下一步
              -> 准备脚本/素材 -> 录制并存入 Drive
              -> 生成平台发布包 -> 人工确认发布 -> 记录链接 -> 24h / 7d 复盘
```

灵感、旁白与分镜草稿先记录在飞书，采用的制作稿通过「采用制作稿」写入 `.studio/control/` 不可变工作区快照并绑定 Studio 来源版本。知识库层级、每期笔记模板及 skill 交接见[飞书创作笔记工作流](./docs/product/creative-notes.md)。制作稿采用、ChatCut 交接、母版导入、审片和复盘的实际能力与验收状态见[制作工作流](./docs/product/production-workflow.md)。

镜头设计、范例复用与返工复盘见[视频制作方法](./docs/product/video-production-playbook.md)及[按需填写模板](./docs/templates/video-production.md)，上游口播叙事与传播自检见[叙事与传播自检方法](./docs/product/storytelling-playbook.md)，相关要求已接入现有视频制作与分发 skills。

进入「创作 → 视频风格」查看小云梦工坊的视觉基线、扁平 Q 版 V2／V1 对照、三张静态样张、平常／惊讶／无奈表情与静音动态样片，下载或复制制作交接。页面与 Agent 共用根目录 [DESIGN.md](./DESIGN.md)；DESIGN 1.0 已采用整体方向、经典动画原则、V2 角色、三种表情、静态排版与动态节奏；待文字稿准备后，以实际口播校准声音，DESIGN 按版本继续补充，具体 Campaign 的采用范围仍进入该期 Brief。初始化范围见[视频风格初始化](./docs/product/video-style-initialization.md)。

## Local runtime & Google Drive sync

日常运行通过本机 `pnpm studio` 提供网页操作台、本地 Codex 调度、录音/降噪及视频工作流服务，通过 `.studio/control/`、回环 Origin 检查与 `pnpm studio:sync` 管理控制状态与多端同步。

成片单独在 **工具 → 成片同步**（`/tools#drive-releases`）管理。选项目，预演后确认，可保留最近 3 版（默认）或仅最新版。自动同步默认关闭，按项目开启后在本地 Studio 运行期间每两分钟检查一次。也可以直接告诉内置 Codex「预演当前项目的 Google Drive 同步，保留三版，列出将过期的版本」。首次使用需登录本机 `gdrive`，详见[定稿包、MCP 与版本保留规则](./docs/product/video-production-playbook.md#按项目同步成片)。

需要在发布包准备完成时发送飞书审批卡片，可额外配置服务端变量 `NUXT_STUDIO_FEISHU_BOT_WEBHOOK_URL`。卡片只跳转到 Studio，人工批准仍由本地 Studio 操作台完成；配置与安全边界见 [`docs/operations/feishu-bot.md`](./docs/operations/feishu-bot.md)。
