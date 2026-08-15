# YunYouJun Studio

云游君的私有创作运营工作台。它管理内容项目、下一步动作、发布记录和效果复盘，并把适合自动化的单步流程交给 skills 执行。

> This repository is private by design. 可公开复用的运营方法、发布复盘与使用说明应整理后同步到 `YunYouJun/docs`，而不是直接公开本仓库的运行数据。

## Scope

- `apps/web`：Nuxt 4 工作台，计划部署到 `studio.yunyoujun.cn`
- `packages/core`：与界面和存储无关的 Project、Campaign、发布平台与 skill receipt 领域模型
- `.agents/skills/studio-campaign-planning`：通过受限 API 管理候选池与全局近期队列
- `skills/publish-content`：从项目事实生成多平台发布包并输出可回写回执
- `docs/architecture`：系统边界、决策与后续集成设计
- `docs/product`：MVP 范围与路线图

Studio 不保存视频二进制文件，也不取代 Drive/COS。它只保存资产引用、工作流状态、发布链接和指标记录。

## Development

```bash
pnpm install
pnpm dev
```

本地默认使用内存存储。需要跳过生产 SSO 做界面联调时，在 `apps/web/.env` 中显式启用仅限回环地址的开发会话：

```dotenv
NUXT_STUDIO_DEV_AUTH=true
```

启动后进入登录页会自动建立开发会话。该入口在生产构建和非 localhost 请求中固定返回 404，生产环境也会拒绝使用内存存储。开发模式会跟随 Nuxt 实际使用的 localhost 端口完成同源校验。需要在本地测试真实 SSO 时，保持 `NUXT_STUDIO_DEV_AUTH=false`，并让 `NUXT_PUBLIC_APP_ORIGIN` 与浏览器中的 Origin 完全一致。

本地 memory 会话与 yunlefun 账号的云端数据刻意隔离。当前仓库拥有 ak-ui 视频工作区时，可打开 `/AkUiRevival`，再点击“接入本地 ak-ui 项目”；该开发入口会读取现有 Brief、脚本和分镜，生成独立内存副本，不修改云端 Campaign。生产 Studio 使用同一路由查看 yunlefun 账号中的持久化项目。

完整检查：

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

## Initial workflow

```text
项目 + 宣传主题 -> 候选池 -> 近期队列 -> 确认摘要/平台/下一步
              -> 准备脚本/素材 -> 录制并存入 Drive
              -> 生成平台发布包 -> 人工确认发布 -> 记录链接 -> 24h / 7d 复盘
```

详细边界见 [`docs/architecture/content-system.md`](./docs/architecture/content-system.md)。

## Production runtime

生产环境由 Studio BFF 使用 `CLOUDBASE_APIKEY` 访问 `studio_projects`、`studio_campaigns` 与 `studio_receipts`；浏览器不会拿到该密钥，也不会直接读写数据库。Codex 规划 Skill 只使用独立的 scoped bearer token 调用规划 API，不接触 CloudBase 密钥。完整变量、集合索引和权限说明见 [`docs/architecture/cloud-sync.md`](./docs/architecture/cloud-sync.md)，EdgeOne Git 部署步骤见 [`docs/operations/edgeone-makers.md`](./docs/operations/edgeone-makers.md)。

需要在发布包准备完成时发送飞书审批卡片，可额外配置服务端变量 `NUXT_STUDIO_FEISHU_BOT_WEBHOOK_URL`。卡片只跳转到 Studio，人工批准仍由 Studio 会话完成；配置与安全边界见 [`docs/operations/feishu-bot.md`](./docs/operations/feishu-bot.md)。
