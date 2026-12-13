# 快速开始

YunYouJun Studio 是一个**本地优先（local-first）的开源创作运营工作台**（MIT 协议）。它把内容企划、真人提词录音、本地离线 MLX 配音、可复现视频工程与人工审批发布收拢在同一个本地仓库中。

## 1. 环境准备与一键预检

克隆仓库并安装依赖：

```bash
git clone https://github.com/YunYouJun/studio.git
cd studio
pnpm install
```

运行内置环境预检脚本，一次检查本机 Node、pnpm、FFmpeg/ffprobe 以及可选能力（Python / MLX 配音、Codex CLI、rclone 同步）的就绪状态：

```bash
pnpm studio:preflight
```

需要给 Agent 或脚本读取结构化结果时，使用 JSON 输出：

```bash
pnpm studio:preflight -- --json
```

| 依赖 | 级别 | 用途 |
| --- | --- | --- |
| Node.js `24.18+` 或 `26.13+` | 必需 | 运行 Nuxt 工作台与全部工程脚本 |
| pnpm | 必需 | Monorepo 依赖与任务管理 |
| `ffmpeg` / `ffprobe` | 视频链路推荐 | 录音处理、运动体检、音画质检与回执校验 |
| `python3`（Apple Silicon） | 可选 | 运行 `tools/voiceover` 离线 MLX 配音与词级对齐 |
| `codex` CLI | 可选 | 在工作台内启用 Codex 协作面板 |
| `rclone` | 可选 | 使用 `pnpm studio:sync` 跨设备备份 `.studio/` 控制状态 |

## 2. 启动本地工作台

日常开发与创作推荐使用一行启动命令：

```bash
pnpm studio
```

默认只监听回环地址 `http://localhost:3000`（免登录），并把控制状态与不可变工作区快照保存在被 Git 忽略的 `.studio/control/`。

### 审片与调用记录

无参数启动默认打开 `/review`。从「创作 → 审片与调用轨迹」也可进入。选项目后，Studio 校验本地定稿、质检报告和 SHA-256。横竖版主片时长相同时切换会保留进度。短片独立播放。「复制当前时间链接」包含项目、成片 ID、哈希与播放秒数，只适用于能访问该本地工作区的浏览器。未同步到 Drive 也能审片。

| 目的 | MCP 工具 | CLI |
| --- | --- | --- |
| 发现命令 | `studio_commands` | `pnpm --silent studio:agent commands` |
| 查项目 ID | `studio_projects` | `pnpm --silent studio:agent projects` |
| 核验成片与查看审片地址 | `studio_review` | `pnpm --silent studio:agent review <projectId>` |
| 查调用记录 | `studio_trace` | `pnpm --silent studio:agent trace <projectId>` |

目录可离线查询。其他查询需要启动本地 Studio，非默认端口通过 `STUDIO_URL` 指定。启用账号登录后，外部客户端需要[本地自动化凭据](../product/video-production-playbook.md#按项目同步成片)。MCP 的审片和轨迹工具均接收 `projectId`。只读查询不会启动渲染、上传成片或更改发布状态。

「调用轨迹」汇总该项目的本地 Codex 活动，以及通过 Studio 执行的项目查询、审片查询和成片同步。同步条目可展开查看底层 `gdrive` 子命令。列表显示最近 100 条，打开时每 5 秒刷新。Studio 在 `.studio/agent-traces/` 为每个本机用户保留最近 150 条操作摘要，省略原始输出、令牌和文件路径。查询轨迹本身、浏览器播放请求、离线命令目录与独立终端里运行的其他程序不计入轨迹。

常用启动参数：

```bash
# 指定端口或不自动打开浏览器
pnpm studio -- --port 3001 --no-open

# 直接打开真人提词录音工作台
pnpm studio -- --recording

# 按企划 ID 直达工作台或对应制作稿提词
pnpm studio -- --campaign <campaign-id>
pnpm studio -- --campaign <campaign-id> --recording

# 查看单个项目关联的全部企划
pnpm studio -- --project <project-id-or-alias>
```

### 使用云乐坊账号登录

启用后，指定云乐坊账号通过 [统一认证中心](https://auth.yunle.fun) 登录本机 Studio。Studio 使用原有的 `NUXT_STUDIO_USER_ID` 读取工作区，因此已有企划、录音和审批记录仍归同一个本地用户。

认证中心的 `studio-web` 客户端使用 OIDC 授权码与 S256 PKCE，仅申请 `openid profile`。默认登记的回调为 `https://localhost:3000/api/session/callback`。启动时如指定其他端口，所用客户端须登记对应的完整回调地址。可在[客户端目录](https://auth.yunle.fun/v1/auth/clients)核对登记是否已上线。

在 `apps/web/.env` 中设置获准账号的 OIDC `sub`，再启动 HTTPS 本地工作台。使用其他已登记的客户端时，另设 `NUXT_STUDIO_AUTH_CLIENT_ID`。

```bash
# apps/web/.env
NUXT_STUDIO_AUTH_SUBJECT=your-yunlefun-account-sub
```

```bash
pnpm studio -- --login
```

浏览器需要信任本机 HTTPS 证书。Studio 会话在认证令牌到期或工作台重启后失效，账户菜单可退出当前 Studio 会话。

## 3. 仓库结构速览

```text
studio/
├── apps/web/                 # Nuxt 4 本地创作工作台（排期、录音、风格基线、审片、Codex）
├── packages/core/            # 领域模型（Project、Campaign、发布契约与回执）
├── packages/still-motion/    # WebGL2 静止系 2.5D 角色驱动与独立预览舞台
├── packages/xiaoyun-motion/  # 小云角色动效编译器与预览工具
├── tools/voiceover/          # 本地离线 MLX 配音、强制对齐与吞尾门禁（MIT）
├── scripts/                  # preflight 预检、录音处理、视频质检与 Remotion 脚手架
├── docs/                     # VitePress 文档与落地页（studio.yyj.moe）
└── DESIGN.md                 # 视频视觉基线、角色神态、Apple Liquid Glass 与 9:16 安全区规范
```

## 4. 数据与安全边界

Studio 明确区分「公开工程方法」与「个人创作控制状态」：

- **本地控制面**：Campaign 排期、不可变制作稿快照、审片意见与执行回执存储在 `.studio/control/`（已加入 `.gitignore`），可按需通过 `pnpm studio:sync status | push | pull` 备份到私有云盘。
- **媒体与代码分离**：原始视频、录音、封面等二进制资产保留在本地或 Drive / COS，控制层只登记 `assetId` 与 64 位 `sha256` 哈希。
- **人工门禁不可绕过**：工作台内的 Codex 与 CLI 脚本只做整理、渲染与质检，不会自动 `commit`、`push`、批准或对外发布。

### 展示 Google Drive 视频

[作品展示](/showcase)提供「预览视频」和「在 Google Drive 打开」。点击预览才会加载 Google Drive 播放器，访客也可以在 Drive 新标签页观看。

1. 单独上传已批准公开的成片，将该文件的访问权限设为「知道链接的任何人」可查看。
2. 从 `https://drive.google.com/file/d/文件ID/view` 取出文件 ID。用未登录浏览器打开仅包含文件 ID 的链接，确认视频已经处理完成并能播放。
3. 将文件 ID 写入 `docs/showcase-assets.json` 的 `assetId`，再填写成片的 64 位十六进制 `sha256` 和展示标题 `title`。简短说明可填写在 `description`。

## 下一步

- 了解可复现渲染、运动体检与音画质检：[视频工程与质检指南](/guide/video-engineering)
- 浏览从飞书主稿到 24h / 7d 复盘的全链路：[端到端生产流程](/product/production-workflow)
- 搭建离线中文配音与自动吞尾门禁：[本地 MLX 配音工作流](/product/voiceover-workflow)
- 使用 iPhone 连续互通麦克风录制真人旁白：[真人提词录音流程](/product/recording-workflow)
