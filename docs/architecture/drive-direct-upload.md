# Drive 直传集成

Studio 通过 Drive 管理个人 COS，但文件字节不经过 Studio 或 Drive 的应用服务器。Drive 是鉴权、资产和
回执控制面，COS 是上传数据面。

本地送审同样通过同源 BFF 预约，再由浏览器直传 COS。Drive 私有桶的 CORS 必须包含精确来源
`http://localhost:3000`、`http://127.0.0.1:3000`（2026-09-13 已配置），其他端口需单独配置，不能使用通配来源。
保留线上来源及现有请求方法、请求头和响应暴露头。若出现 `CORS blocked or network error`，先检查 COS
OPTIONS 预检是否允许当前 Origin；不要改 CloudBase 安全域名或增加媒体转发代理。
归档清单文件名包含内容指纹，以内容 SHA-256 隔离上传恢复记录；生成的 File 使用固定时间戳，避免点击
重试时被误判为不同文件，也避免同版本重新生成清单时与失败任务占用的文件名冲突。

```text
Studio / Skill             Drive                       私有 COS
     |                       |                            |
     |-- 预约上传 ---------->|                            |
     |<-- 精确短时能力 -------|                            |
     |------------------------- 直接上传 ---------------->|
     |-- 完成上传 ---------->|-- HEAD / MIME / SHA 校验 ->|
     |<-- assetId + sha256 ---|                            |
```

因此“接入 Drive”和“COS 直传”并不冲突。禁止的方案是 Studio 持有永久 COS 密钥、选择任意 Bucket/Key，
或者把媒体字节代理经过 Nitro/Cloud Functions。

## 封面生成批次

一次封面生成会产生 `cover.json`、`manifest.json`、各平台 PNG 和审计报告。Skill 对每个文件分别完成 Drive
预约、COS 直传与 Drive 确认；只有全部文件获得稳定引用后，才调用 Studio 的 Campaign 封面导入接口。
任何单文件失败都不得提交部分 Campaign 回执。

私有文件进入 Drive 管理的 `yunlefun-drive-prod-1325586649`。`cover.json` 默认保持私有；“在封面生成器中
微调”入口在点击时向 Drive 换取短时读取能力，不把会过期的 COS 签名 URL 保存到发布包。人工批准后的
最终封面可以由现有发布代理复制并校验到 `yunyoujun-assets-prod-1325586649`，稳定公开 URL 使用
`assets.yunyoujun.cn`。

Studio 只持久化：

- Drive `assetId`；
- 权威 SHA-256；
- 稳定的私有项目引用；
- 经批准的不可变公开 URL；
- Campaign revision、审批与 Skill 回执。

Studio 不持久化 Bucket、Region、私有 ObjectKey、STS 临时凭证或短时签名 URL。

## CloudBase Storage 的位置

CloudBase 传统云存储 SDK 同样会先取得临时上传信息，再由客户端直传其环境绑定的 COS；PG Storage 则通过
Storage API 协调对象元数据。它们适合“文件归 CloudBase 环境所有”的场景，但当前 Drive 私有源是独立 COS
Bucket，且 Drive 需要自行派生精确 staging key、预留配额、验收对象并返回稳定 `assetId`，因此默认上传
transport 使用 COS JavaScript SDK。CloudBase 仍是 Drive 元数据与事务控制面的生产来源。

现有 `yunlefun-8g7ybcxc7345c490` 的 CloudBase 自带存储固定作为公开应用资源面，只放头像、站点图片等明确
允许匿名读取的资源。它已有线上对象，不绑定、替换或重定向到 Drive 私有 COS。草稿、录屏、`cover.json`、
审计回执和 staging 对象进入 `yunlefun-drive-prod-1325586649`；审核通过的不可变成品才复制到
`yunyoujun-assets-prod-1325586649`。如果以后验证 CloudBase 外部存储，应使用独立环境或独立存储边界，不在
现有公开资源桶上试验。

如果未来某个 Space 明确采用 CloudBase-owned storage，只需实现相同的 Drive 上传 transport，不改变 Studio
Campaign、封面 Skill 或回执结构。

## 当前实现状态

Drive 生产小文件路由、个人 `spc_studio`、配额、COS/CI 与精确 STS 已就绪。Studio 现已实现同源鉴权 BFF：
长期 consumer bearer 只存在 Nitro 私有 runtime config；浏览器调用 reserve / complete，并用官方 COS SDK 把
字节直传 exact staging key。Drive 同时校验 active application、Space grant、credential scope/expiry、delegated
user membership、HEAD/大小/MIME 与权威 SHA-256；SRT/VTT 也按内容字节识别。

生产 consumer secret、`https://studio.yunyoujun.cn` 精确 CORS、Drive/Studio Git 部署与真实 WAV/SRT 烟测已在
2026-08-11 完成。WAV（576102 bytes）和 SRT（74 bytes）均通过 reserve、官方 COS SDK 直传、HEAD/MIME/大小
校验、私有接收与权威 SHA-256 回执，返回哈希与本地逐字节计算一致。Studio 生产部署 `dp1m6mhbatmu` 固定到
提交 `6a7dc6a`；已登录用户可访问素材上传界面，页面无浏览器错误，跨源请求返回 `403`，同源未登录请求返回
`401`。自动化选择本地文件仍需要给 Chrome 扩展开启 file URL 权限，但不影响普通用户手工选择文件。

未配置 secret 时 Studio BFF 仍必须以 `503` 失败关闭。上述为 2026-08-11 小文件首期验收；2026-09-12 已部署独立异步 hash Worker，并完成真实大文件和生产刷新恢复验收，详见[母版回执与上传恢复](../operations/master-receipts.md)。当前浏览器按协议上限校验，实际配额和异步验收能力由 Drive 检查。该链路不使用、绑定或修改 CloudBase 自带公开存储。

Drive 的规范决策见
[ADR-0011](https://github.com/YunLeFun/drive/blob/main/docs/decisions/0011-studio-direct-cos-upload.md)。
