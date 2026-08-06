# Drive 直传集成

Studio 通过 Drive 管理个人 COS，但文件字节不经过 Studio 或 Drive 的应用服务器。Drive 是鉴权、资产和
回执控制面，COS 是上传数据面。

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

Drive 的现代 Server Core 已有并测试 `createUpload -> direct COS -> completeUpload` 应用协议。当前生产 Nuxt
组合仍通过旧兼容服务处理 `/api/v1/uploads`，并显式拒绝 Drive 自有生产上传。下一实施切片属于 Drive：

1. 上传所需的最小事务型 CloudBase Repository 已实现并覆盖授权、父目录、配额、状态迁移、补偿、隔离与幂等；
2. 官方 COS 短期能力、HEAD/CRC/版本检查、内容字节 MIME 检测、精确版本私有接收、私有下载/删除和
   128 MiB 以下同步 SHA-256 Provider 已完成；
3. 生产上传路由已具备显式 `NUXT_DRIVE_DIRECT_UPLOAD_ENABLED` 切换，默认关闭；未部署异步哈希 worker 时
   ≥128 MiB 上传会 fail closed，不会永久停在处理中；
4. 在 `@yunlefun/drive-client` 提供直传编排器；
5. 将 Studio 封面 Skill 接为第一个真实消费者并完成生产烟测。

启用路由前仍需在 CloudBase 建立与真实个人 UID 一致的 tenant、`spc_studio` owner membership 和 quota，部署
staging cleanup worker，审查私有 COS/STS CAM 子账号，并完成一次真实小文件直传烟测。大文件上传还要求 CI
异步 hash worker；这些条件未满足时不得只打开环境变量。该切换不使用、绑定或修改 CloudBase 自带公开存储。

Drive 的规范决策见
[ADR-0011](https://github.com/YunLeFun/drive/blob/main/docs/decisions/0011-studio-direct-cos-upload.md)。
