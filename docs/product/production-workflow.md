# 制作工作流与能力状态

本页记录当前代码提供的入口和已取得的验收证据。功能配方、工具连接和真实制作验收分别判断；安装插件不自动改变 Campaign 状态。

## 当前路径

飞书创作笔记 → Studio「采用制作稿」预览／确认 → 私有 Git checkpoint → HyperFrames 或 ChatCut 等制作工具 → 导出文件校验 → Drive 验收 → Studio「导入母版回执」→ 分画幅审片 → 平台包／审批／发布 → 24 小时与 7 天复盘。

| 环节 | 已实现 | 当前边界 |
| --- | --- | --- |
| 创作库 | Studio 与飞书 Base 读写同一份项目／选题数据 | 本地真实双端回读见飞书接入文档；不等于文档正文同步 |
| 采用制作稿 | Brief 页及空内容页可粘贴采用稿、记录来源／版本／实际读取时间、对照预览后确认 | 输入是用户或 Agent 已读取的快照；不从任意 URL 自动抓正文 |
| 版本保护 | 预览指纹、Campaign REV、SOURCE REV 三者检查；通过已有存储层生成 Git checkpoint | 冲突后重读并重新预览，不静默覆盖 |
| HyperFrames | 工程检查、媒体验证、Drive 交接 | 工程检查器仅理解 HyperFrames 时间线 |
| ChatCut / 其他编辑器 | 企划快照与交接指令、独立媒体校验、通用母版回执生成 | 2026-09-19 会话已加载 ChatCut 技能，但未发现可调用编辑工具；真实成片验收待完成 |
| 母版回写 | 一次导入文稿、预览、素材；可记录制作引擎／版本、工程引用、输入版本／哈希及输出证据 | Drive 返回资产 ID 后才能生成正式回执；服务端登记可信提交者的验收证据，不重新下载媒体计算哈希 |
| 审片 | 选择横／竖版、播放哈希绑定的 Drive 素材、定位时间点、记录／解决意见 | 意见绑定 SOURCE REV、preview ID、asset ID、SHA-256；旧意见显示历史版本。没有自动局部重渲染 |
| 复盘 | 从真实发布时间推导 24h／7d 任务；人工录入播放、完播率、收藏、点击、制作耗时；导出脱敏 Markdown 候选 | 页面到期提示；尚无后台推送、自动平台数据采集或自动公开发布 |
| 大文件上传 | 分片直传、续签、刷新恢复、异步完整哈希、正式资产登记 | 已有真实生产验收；50,000 GiB 是协议上限，不是实测容量承诺 |

## 制作稿采用

在 Campaign 内容页的 Brief 中点击「整理采用内容」。填写原稿链接、可取得的版本号、实际读取时间和本次采用的三份文稿。预览只读；修改任一输入后必须重新预览。

确认后保存来源记录与新制作稿。已有媒体和发布记录保留；旧视频预览降为 `draft`，未发布审批撤销，旧平台包按来源版本失效。只有确认对应新稿的成片才能再次进入 `ready`。采用操作不会创建新 Campaign、触发付费生成或发布。

接口：`POST /api/campaigns/:id/content/adopt`，`mode: preview | apply`。两阶段携带同一组文稿、`source: { url, version?, retrievedAt }`、`expectedRevision` 与 `expectedSourceRevision`；确认还需回传预览的 `proposalHash`。

## 剪辑工具接入

视频页可下载当前企划 JSON 并复制 ChatCut 交接指令。原稿、选定 Takes 和素材哈希来自该快照；实际连接后再记录工具版本与工程引用。制作中源稿变化时重新交接。

ChatCut 的 hosted Agent Plugin 与 Desktop 本地连接需要分别核对，不能从安装技能推断当前项目可访问。[官方 Agent Plugin 文档](https://chatcut.io/docs/agent-plugin)说明 hosted 连接；[Desktop 文档](https://chatcut.io/docs/desktop-app)说明桌面工作流。官方文档核对日期：2026-09-19。

成片工具命令与请求示例见 [视频回执工具](../../scripts/video/README.md)。现有 HyperFrames 工程校验继续保留；通用工具只验证导出文件，不宣称审过时间线、字幕内容、剪辑质量或工程可恢复性。

## 审片与复盘的数据边界

- 审片意见和指标属于 Campaign 控制数据，随现有 owner 权限和 revision 检查持久化，不进入 Git 文稿。只修改这些字段不会创建无意义的内容 checkpoint。
- 审片时间必须落在当前视频时长内，且素材哈希仍匹配。换母版或采用新文稿后，历史意见保留但不再跳转到新素材。
- 复盘数据绑定平台、真实发布 URL 和采集窗口；采集时间必须在该窗口到期之后，且不能是未来时间。零是实际值，空白是未知。同一窗口可显式修正，保存时检查 Campaign REV。
- 导出仅包含平台、窗口、观测时间与数值，不含私有文稿、审片意见、资产 ID、私有项目标题或发布凭证。公开前仍需人工审阅。

## 已有生产验收

2026-09-12 的最终私有回执 `.studio/acceptance/2026-09-12-upload/receipt.json` 状态为 `completed`：Drive / Studio EdgeOne Git 部署成功；170,647,218 字节母版完整哈希一致；上传中刷新后续用同一 reservation；验收中刷新后恢复回执。5.24 GiB 探针单独验证版本固定的服务端分片复制，不代表该体积完整上传／哈希已验收。

2026-09-19 只读复核：SCF `default` namespace 中 `drive-upload-verification-worker` 的 `production` 指向版本 `2`，状态 `Active`，256 MiB，超时 7200 秒，入口 `upload-verification.main`。请求 ID：`da743811-0fab-42a7-b051-9d61a86dee19`。该函数不在 CloudBase 环境同名 namespace 内；查询错误 namespace 返回不存在不能作为未部署证据。

上述历史上传验收不代表本轮新增工作流已部署。

## 本地工作流验收（2026-09-19）

- `pnpm lint`、`pnpm typecheck`、`pnpm test`（70 个文件、322 项测试）、`pnpm build` 通过。运行环境为 Node 24.18.0，仓库声明版本为 24.11.0，存在版本提示。
- 浏览器在隔离内存存储中验证采用预览／确认、母版文件导入、横竖版选择、视频定位、意见保存／解决、复盘保存与刷新回读、零与未知区分、脱敏 Markdown 下载；390px 手机与 1440px 桌面视口通过。Drive 媒体请求使用本地视频模拟，未向生产系统写入。
- 两段 3 秒合成 MP4 经真实 `ffprobe` 与 SHA-256 校验，通用 CLI 生成的母版回执通过 API 导入；引擎诚实记录为 `other`，没有标成 ChatCut 导出。换版后旧意见保留并禁用定位。证据保存在忽略目录 `.studio/workflow-check/acceptance.json`。
- 浏览器发现并修复 B 站静态 reconciliation 路由遮蔽通用平台接口的问题；专用处理移入动态平台路由并检查平台，现有 B 站 URL 保持有效。新增路由回归覆盖平台包、dispatch、execution、reconcile 与发布登记。
- 删除未使用的 `splitCampaignPublications` 导出、无执行实现的录制配方占位和无调用的页面属性；合并重复的媒体探测／哈希与浏览器文件下载实现。移除创作库仅供测试使用的参数，测试沿用真实读取／导出入口。控制状态更新不再生成无意义的 Git 内容提交。保留 HyperFrames 制作与已有上传路径。

## 后续验收

- 用一个真实口播／录屏 Campaign 验证 ChatCut 项目读取、编辑、导出与恢复；连续两期记录操作时间和返工次数后再判断是否默认使用。
- 验证本轮新增入口的生产部署与真实数据回读。
- 按实际需求增加飞书正文读取适配、后台复盘提醒和平台指标采集；现有显式交接与人工采集可以独立使用。
