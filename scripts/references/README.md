# 参考素材库同步（`.studio/references/` ↔ Google Drive）

将跨期复用的参考素材（动效、运镜、静态构图、配色、音频情绪参考等）保存在被 Git 忽略的 `.studio/references/`，并与 Google Drive `YunYouJun-Videos/_shared/references/` 按 `MANIFEST.json` 做增量同步。

## 目录分工

```text
.studio/references/                   <->  YunYouJun-Videos/_shared/references/
├── MANIFEST.json                          ├── MANIFEST.json
├── motion/        # 动效、运镜、转场、节奏 ├── motion/
├── composition/   # 静态构图、排版、封面配色 ├── composition/
└── audio/         # 配乐情绪、SFX、节奏参考 └── audio/
```

边界约定：

- 仅同步跨期值得复看的参考素材；一次性选题灵感与外链仍记在飞书创作笔记。
- `.studio/style-assets/` 保持独立（SHA-256 命名 + 本地工作台 `/api/style-media` 预览，不混入此目录）。
- 单期制作与交付归档沿用 `YunYouJun-Videos/<project>/<YYYY-MM-campaign-slug>/01..06/`；正式审片与发布媒体仍走自有 Drive/COS（`assetId + sha256`）。
- Google Drive 目录默认保持私有，不设置 `anyone` 公开权限。

## 常用命令

> 注意：`gdrive` CLI 由 Antigravity 的 `gdrive` 插件注册在 Agent `PATH` 中，普通用户终端默认找不到 `gdrive`。涉及云端读写的 `init`、`push`、`pull` 请通过 Antigravity 执行，或显式传入 `--gdrive-bin` / `GDRIVE_BIN`。`status` 可完全离线运行。

```bash
# 1. 初始化本地与 Google Drive 目录及 MANIFEST.json（幂等）
pnpm references:sync init

# 2. 离线检查本地新增、修改与缺失项
pnpm references:sync status

# 3. 预览或增量上传本地新增 / 修改的参考素材（按 path + sha256 判断）
pnpm references:sync push --dry-run
pnpm references:sync push

# 4. 在另一台设备拉取参考素材并校验 SHA-256（默认不覆盖本地冲突文件，需 --force 显式覆盖）
pnpm references:sync pull --dry-run
pnpm references:sync pull
```

## `MANIFEST.json` 字段说明

- `driveRootId`：Google Drive `YunYouJun-Videos/_shared/references/` 文件夹 ID。
- `entries[]`：按 `path` 排序，每条记录 `path`、`category`、`driveFileId`、`sha256`、`sizeBytes`、`updatedAt`，以及可选的人工备注字段 `usage`、`sourceUrl`、`timeRange`、`notes`（文件原位更新时保留这些备注）。
