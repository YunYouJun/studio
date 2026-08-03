# YunYouJun Studio

云游君的私有创作运营工作台。它管理内容项目、下一步动作、发布记录和效果复盘，并把适合自动化的单步流程交给 skills 执行。

> This repository is private by design. 可公开复用的运营方法、发布复盘与使用说明应整理后同步到 `YunYouJun/docs`，而不是直接公开本仓库的运行数据。

## Scope

- `apps/web`：Nuxt 4 工作台，计划部署到 `studio.yunyoujun.cn`
- `packages/core`：与界面和存储无关的内容项目、发布平台与 skill receipt 领域模型
- `docs/architecture`：系统边界、决策与后续集成设计
- `docs/product`：MVP 范围与路线图

Studio 不保存视频二进制文件，也不取代 Drive/COS。它只保存资产引用、工作流状态、发布链接和指标记录。

## Development

```bash
pnpm install
pnpm dev
```

完整检查：

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

## Initial workflow

```text
项目链接 -> 创建内容项目 -> 准备脚本/素材 -> 录制并存入 Drive
        -> 生成平台发布包 -> 人工确认发布 -> 记录链接 -> 24h / 7d 复盘
```

详细边界见 [`docs/architecture/content-system.md`](./docs/architecture/content-system.md)。
