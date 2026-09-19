# 通用视频回执

从 Studio 视频页下载当前企划快照。输入与生成文件放在 Git 忽略的 `.studio` 中。以下命令不会调用剪辑器、上传、批准或发布；`--out` 不覆盖已有文件。

## 校验导出

创建 `request.json`，填写真实的引擎版本、工程标识、来源版本／哈希、实际输入素材和要求的导出规格：

```json
{
  "campaignId": "campaign-id",
  "sourceRevision": 2,
  "sourceHash": "替换为企划 content.contentHash",
  "engine": "chatcut",
  "engineVersion": "替换为实际版本",
  "projectRef": "chatcut:实际项目标识",
  "inputAssets": [],
  "allowSilent": false,
  "targets": [{
    "id": "bilibili-master",
    "label": "B站母版",
    "path": "master.mp4",
    "subtitlePath": "master.srt",
    "aspectRatio": "16:9",
    "width": 1920,
    "height": 1080,
    "durationTargetMs": 90000
  }]
}
```

`inputAssets` 列出实际使用的 `{ assetId, sha256 }`。路径相对请求 JSON，字幕可选；每个要求的画幅单列 target。时长容差默认 1000 ms，可显式设置 `durationToleranceMs`（0–10000）。无声视频必须明确 `allowSilent: true`。

```bash
pnpm video:receipt verify --request .studio/video/request.json --out .studio/video/verification.json
```

要求本机有 `ffprobe`。逐个检查尺寸、画幅、时长、必需音轨和文件 SHA-256；任何输出失败都不生成成功回执。视频校验前后还比较文件长度和修改时间。此步骤不做完整解码、视觉审片或字幕语义检查。HyperFrames 的工程级检查继续通过原 `studio-video.mjs inspect/verify` 执行，两者共享底层媒体探测与哈希实现。

## 生成母版导入文件

通过现有 Drive 上传入口上传校验过的全部视频／字幕，将返回值按 verification 中的 artifact ID 整理为 `uploads.json`：

```json
{
  "artifacts": [
    { "id": "bilibili-master", "assetId": "实际视频资产ID", "sha256": "Drive验收的64位哈希" },
    { "id": "bilibili-master.subtitle", "assetId": "实际字幕资产ID", "sha256": "Drive验收的64位哈希" }
  ]
}
```

再次下载当前 Campaign 快照，确认来源未变：

```bash
pnpm video:receipt master --campaign .studio/video/campaign.json --verification .studio/video/verification.json --uploads .studio/video/uploads.json --out .studio/video/master.json
```

生成器逐项比对 Drive 与本地哈希，验证来源指纹，保留现有文稿、其他预览和 variants。若需要同步最终修改的脚本／分镜，先通过「采用制作稿」更新来源，再校验和回写对应成片。

在视频页「导入母版回执」选择 `master.json`。接口沿用 `POST /api/campaigns/:id/master/import`；旧回执仍兼容，新生成的预览包含 `production` 证据。源稿冲突时重新读取和制作，不能手改版本号绕过。

`projectRef` 仅是工程引用；要可恢复，需另行保存并实际重开验证工程及依赖素材。二进制工程包留在本地忽略目录或 Drive/COS，Git 只记录稳定引用。
