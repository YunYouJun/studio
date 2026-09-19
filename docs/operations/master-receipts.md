# 母版回执与上传恢复

Campaign → 视频预览 → 导入母版回执。JSON 上限 1 MiB，只携带文稿与已在 Drive 验收的素材 ID / SHA-256；不要嵌入文件、临时 URL 或凭证。导入不会重新上传媒体，也不代表批准发布。

回执形状：

```json
{
  "campaignId": "campaign-id",
  "content": {
    "expectedRevision": 1,
    "expectedSourceRevision": 0,
    "brief": { "label": "Brief", "markdown": "完整 Brief" },
    "script": { "label": "脚本", "markdown": "完整脚本" },
    "storyboard": { "label": "分镜", "markdown": "00:00–00:10 开场" },
    "videoPreviews": [{
      "id": "master",
      "label": "母版",
      "artifactRef": "itm_master",
      "assetId": "itm_master",
      "aspectRatio": "16:9",
      "durationMs": 10000,
      "status": "ready"
    }],
    "variants": []
  },
  "assets": [{
    "assetId": "itm_master",
    "provider": "drive",
    "kind": "video",
    "label": "母版",
    "sha256": "替换为 Drive 验收回执中的 64 位 SHA-256"
  }]
}
```

`content` 是完整来源快照，保留需要的现有 Brief、预览和 variants。`assets` 按 ID 合并，可加入 audio、subtitle、cover、image 引用；音轨和字幕的对应关系、分镜时间写入脚本或分镜 Markdown。服务端沿用素材关联的信任模型，登记提交者提供的 Drive 验收哈希，不重新读取媒体计算哈希。

导入同时检查 Campaign REV 与 SOURCE REV，统一创建下一版来源，撤销未发布内容的旧审批。旧平台包保留历史，但来源版本不匹配，必须重新准备。已发布记录保留。冲突时重新读取当前项目并生成回执，不盲目替换回执里的版本号。

网页文件直传 COS。上传上限对齐 COS 的 50,000 GiB，空间配额仍由 Drive 检查；协议上限不代表已验收过该大小的文件。浏览器按需加载已有 COS SDK，单文件、最多两个分片并发，不读取整份文件到内存计算 SHA-256。大文件由 Drive 后台按 8 MiB 范围顺序读取并计算完整哈希，小文件沿用现有 CI 验收。

恢复记录按账号、Campaign 和表单隔离，只保存阶段、上传 ID、幂等键、文件名、大小、修改时间和活动时间；不保存 STS、文件内容或下载 URL。传输中刷新后重选原文件，续签同一个上传任务并复用 COS 分片；已传完的任务自动读取验收状态。失败后手动点“继续验收”，刷新不会再次触发完整哈希。校验成功清除恢复记录；禁用浏览器存储时仍支持本页重试。后台验收期间页面隐藏时暂停查询，组件离开时停止查询，验收继续运行。

文件名、大小和修改时间用于筛选恢复文件，最终资产身份以服务端完整 SHA-256 为准。浏览器会让 COS SDK 核对已上传分片；不要把元数据匹配当成文件内容证明。上传授权续签延长任务的 7 天活动期限，过期只清理未验收临时数据和保留配额；正式资产与归档继续保留。

归档历史提供“清单与原件下载”：按需读取最多 4 MiB 的 canonical 文本包，校验包及 manifest 哈希，再返回需要登录且绑定 SHA-256 的下载入口。媒体保留在 COS，不额外打包；现有容量内仍可生成 ZIP，超限后使用原件入口。清单与文稿作为 canonical JSON 下载，媒体按需逐项下载。

首屏改为客户端懒加载，详情只读取一个 Campaign；GitHub 请求限时 10 秒，并合并同一客户端并发的安装令牌申请。部署后仍须测量真实冷启动，客户端 20 秒超时与重试不能替代服务端性能验证。

首次部署或重建时：先上线 Drive 的状态/续签/验收 API 与上传验收 Worker，完成权限、定时清理和真实大文件探针，再启用 `NUXT_DRIVE_ASYNC_HASH_ENABLED` 并上线 Studio。Worker 和回滚参数见 Drive 仓库 `specs/production-drive-platform/upload-verification-runtime.md`。现网验收见下节；后续修改仍须单独记录部署和验证结果。

## 最终验收状态

2026-09-12 早期记录中“Worker 未部署／权限未完成”的状态已由当天最终回执取代。私有记录 `.studio/acceptance/2026-09-12-upload/receipt.json` 的状态为 `completed`，包含 Worker production v2、真实母版哈希、生产 Git 部署成功、传输中刷新续传、验收中刷新恢复和测试资产清理证据。Drive 完整资源说明在其 `specs/production-drive-platform/upload-verification-runtime.md`。

2026-09-19 只读查询确认 Worker production v2 仍为 Active。边界、详细证据和本轮新能力状态见[制作工作流](../product/production-workflow.md)。本轮没有重复部署 Worker 或重新上传历史母版。

## 多制作工具回执

视频预览可选 `production` 元数据，记录制作引擎、真实版本、稳定工程引用、输入来源 revision／hash、输入资产 hash 和输出技术证据。新回执通过[通用视频回执工具](../../scripts/video/README.md)生成，继续进入同一个母版导入接口；历史回执保持兼容。

服务端检查新输出与当前来源、素材、尺寸比例、时长及 SHA-256 一致。带生产证据的成片必须保留校验时的文稿与 variants；改稿先采用、再校验，不能在导入时顺带替换。保留未变的已有视频时可保留原生产证据；采用新文稿后降为 draft 的视频，不能仅复制旧证据恢复 ready。技术校验、审片和发布批准分别记录。
