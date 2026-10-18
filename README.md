# YunYouJun Studio

云游君的私有创作运营工作台。它管理内容项目、下一步动作、发布记录和效果复盘，并把适合自动化的单步流程交给 skills 执行。

> This repository is private by design. 可公开复用的运营方法、发布复盘与使用说明应整理后同步到 `YunYouJun/docs`，而不是直接公开本仓库的运行数据。

## Scope

- `apps/web`：Nuxt 4 工作台，计划部署到 `studio.yunyoujun.cn`
- `packages/core`：与界面和存储无关的 Project、Campaign、发布平台与 skill receipt 领域模型
- `.agents/skills/studio-campaign-planning`：通过受限 API 管理候选池与全局近期队列
- `skills/publish-content`：从项目事实生成多平台发布包并输出可回写回执
- `docs/architecture`：系统边界、决策与后续集成设计
- `docs/product`：MVP 范围、路线图与[设计系统规范](./docs/product/design-system/semantic-colors.md)

Campaign 的可编辑文本与资产引用保存在专用 Git 内容仓库；Studio 数据库只保存工作流控制状态与精确 commit 指针。视频等二进制仍由 Drive/COS 持有。

## Development

日常本地使用推荐一行启动：

```bash
pnpm studio
```

该命令固定使用 `.studio/control` 本地控制状态与 `.studio/content` Git 内容仓库，启用回环地址开发登录，自动打开浏览器，并连接本机已登录的 Codex CLI。进入制作中的 Campaign 后，可在 `Codex` 页签直接发送“唯一下一步”或自由任务；对话与最近 20 次执行保存在被 Git 忽略的 `.studio/codex-tasks/`。Codex 只获得当前仓库的 `workspace-write` 权限，不会继承 Studio 的云端密钥，也不会自动 commit、push、批准或对外发布。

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

工作台列出已读取的制作稿、本地项目草稿与飞书试读导出。选稿后按核稿、连接麦克风、短段试录并试听、逐段正式录制、下载或归档的顺序操作。支持选择 macOS 已识别的 iPhone 麦克风，首次系统连接仍需在手机与 Mac 上完成。完整操作见[录音流程](./docs/product/recording-workflow.md)。

查看单个项目的全部宣传活动（包括规划、制作、完成及归档）：

```bash
pnpm studio -- --port 3001 --project ak-ui
```

`--project` 支持完整项目 ID、名称或别名，不能与 `--campaign` / `--recording` 同用。同名项目会显示选择列表；正式 ID 精确匹配优先。列表展示当前账号已登记的活动；本地模式同时读取项目清单中明确关联的草稿，不会根据目录前缀猜测归属。

`--campaign` 使用企划 ID（也是内容目录 `campaigns/<id>` 的名称），并非关联项目的 `projectId`。单独传 `--recording` 打开录音工作台，与 `--campaign` 同用时直接打开该企划的本地稿件。启动后会等待页面就绪再打开浏览器；`--no-open` 仅输出页面链接。端口已被占用时命令会退出，请选择空闲端口，避免访问到其他项目。

首次使用 Codex 面板前，确认 `codex --version` 可用并已执行 `codex login`。Codex 不可用时 Studio 仍会正常启动，面板会显示诊断信息。

底层开发服务器仍可单独启动：

```bash
pnpm install
pnpm dev
```

本地默认使用内存控制面和 `.studio/content` Git 内容仓库，也可以在首页授权另一个本地 Git checkout。需要跳过生产 SSO 做界面联调时，在 `apps/web/.env` 中显式启用仅限回环地址的开发会话：

```dotenv
NUXT_STUDIO_DEV_AUTH=true
```

启动后进入登录页会自动建立开发会话。该入口在生产构建和非 localhost 请求中固定返回 404，生产环境也会拒绝使用内存存储。开发模式会跟随 Nuxt 实际使用的 localhost 端口完成同源校验。需要在本地测试真实 SSO 时，保持 `NUXT_STUDIO_DEV_AUTH=false`，并让 `NUXT_PUBLIC_APP_ORIGIN` 与浏览器中的 Origin 完全一致。

本地 memory 会话与 yunlefun 账号的云端控制状态刻意隔离。内容仓库支持正常的 `pull`、编辑、commit 与 push；Studio 自动更新只执行干净工作区上的 fast-forward，不自动 merge、rebase、stash 或 force push。

完整检查：

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

### Dependabot 自动合并

每周将 npm 和 GitHub Actions 的 minor / patch 更新分别分组。`Dependabot auto-merge` 在 PR 的 `CI` 成功后检查当前提交：`check`、`edgeone-runtime` 和所有其他检查、commit status 都必须成功，且没有要求修改的 review。确认每项升级均为 minor / patch 后 squash merge，删除该 PR 的 Dependabot 分支，并显式触发主分支 CI。

大版本、无法识别的升级元数据、草稿、带 `do-not-automerge` 标签、人工追加提交，以及依赖清单 / 既有 workflow 之外的改动都保留人工处理。只接受一个签名验证通过的 Dependabot 提交；若 `main` 已前进，需要先让 Dependabot rebase，再通过 CI。其他检查超过 10 分钟仍未完成时不合并，重新运行 CI 即可重试。

合并工作流只执行主分支上的策略脚本，不 checkout 或执行 PR 代码，不读取 PR 构建产物，也不使用个人访问令牌。仓库当前套餐不提供私有仓库的分支保护，因此在脚本中明确检查上述条件，而不是依赖 `gh pr merge --auto` 等待 required checks。策略测试包含在 `pnpm test` 中。

## Initial workflow

```text
项目 + 宣传主题 -> 候选池 -> 近期队列 -> 确认摘要/平台/下一步
              -> 准备脚本/素材 -> 录制并存入 Drive
              -> 生成平台发布包 -> 人工确认发布 -> 记录链接 -> 24h / 7d 复盘
```

灵感、旁白与分镜草稿先记录在飞书，采用的制作稿再进入私有 Git 内容仓库并绑定 Studio 来源版本。知识库层级、每期笔记模板及 skill 交接见[飞书创作笔记工作流](./docs/product/creative-notes.md)，存储职责见[内容架构](./docs/architecture/content-system.md)。制作稿采用、ChatCut 交接、母版导入、审片和复盘的实际能力与验收状态见[制作工作流](./docs/product/production-workflow.md)。

镜头设计、范例复用与返工复盘见[视频制作方法](./docs/product/video-production-playbook.md)及[按需填写模板](./docs/templates/video-production.md)，相关要求已接入现有视频制作与分发 skills。

进入「创作 → 视频风格」查看小云梦工坊的视觉基线、扁平 Q 版 V2／V1 对照、三张静态样张、平常／惊讶／无奈表情与静音动态样片，下载或复制制作交接。页面与 Agent 共用根目录 [DESIGN.md](./DESIGN.md)；DESIGN 1.0 已采用整体方向、经典动画原则、V2 角色、三种表情、静态排版与动态节奏；待文字稿准备后，以实际口播校准声音，DESIGN 按版本继续补充，具体 Campaign 的采用范围仍进入该期 Brief。初始化范围见[视频风格初始化](./docs/product/video-style-initialization.md)。

## Production runtime

生产环境由 Studio BFF 使用 `CLOUDBASE_APIKEY` 访问控制集合，并通过仅安装到内容仓库、只有 Contents 读写权限的 GitHub App 读取或 checkpoint Campaign 文件。浏览器不会拿到任何服务端密钥。完整边界见 [`docs/architecture/git-content-workspaces.md`](./docs/architecture/git-content-workspaces.md) 与 [`docs/architecture/cloud-sync.md`](./docs/architecture/cloud-sync.md)。

需要在发布包准备完成时发送飞书审批卡片，可额外配置服务端变量 `NUXT_STUDIO_FEISHU_BOT_WEBHOOK_URL`。卡片只跳转到 Studio，人工批准仍由 Studio 会话完成；配置与安全边界见 [`docs/operations/feishu-bot.md`](./docs/operations/feishu-bot.md)。

### 本地项目资料与活动清单

本地模式读取内容仓库的 `projects/*.json`，用于显示项目简介、在线图标和活动草稿。字段包括 `title`、`aliases`、`canonicalUrl`、`websiteUrl`、`iconUrl`、`description`，以及 `campaigns: [{ id, title, summary }]`。项目 ID 根据 `canonicalUrl` 按现有规则生成；活动关联使用明确 ID，不根据文件夹前缀推断。在线地址仅允许 HTTP(S)，图标加载失败时保留文字资料。

项目页合并控制库活动与清单草稿，同一活动 ID 以控制库记录为准。本地清单仅提供展示和提词入口，不创建审批、发布状态或控制库记录；该读取接口仅在本地开发登录模式可用。
