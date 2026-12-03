# Content system boundaries

## Decision

Studio 是私有的创作运营控制面，不是 CMS、网盘或自动发布机器人。首版只维护一个从项目动态到发布复盘的纵向闭环。

长期栏目属于 Studio 的持久化运营状态。栏目保存定位与默认平台，Campaign 在规划期只保存 `seriesId`，开始制作时才分配 `episodeNumber`；视频生成 skill 不拥有栏目状态。

Project 是稳定的作品身份，保存规范链接与名称；Campaign 是围绕同一 Project 的一次宣传企划。两者是一对多关系：同一个项目可以因首发、重大版本或新角度拥有多条 Campaign，但每条 Campaign 只有一个主 Project。

```text
YunYouJun/studio (private runtime)
  ├─ campaign workflow control state
  ├─ approvals, receipts and publication URLs
  ├─ metrics collection schedule
  └─ adapters that invoke skills
          │
          ├─ Drive / COS: binary media, derived files and immutable archives
          ├─ Feishu wiki: declared creative master and discussions
          ├─ Local Studio (`.studio/control/`): control records and adopted immutable workspace snapshots
          ├─ Google Drive (`YunYouJun-Videos/`): control backup, shared asset/reference libraries, and video archives
          ├─ GitHub projects: project facts and release context
          ├─ Platform: manual publishing in MVP
          └─ YunYouJun/docs: one-way public knowledge export
```

## Ownership

| System | Owns | Does not own |
| --- | --- | --- |
| Local Studio (`.studio/control/`) | campaign identity, immutable workspace snapshots (`campaign-workspace-head` / `campaign-workspace-revision`), next action, approvals, dispatch, receipts, publication URLs, metrics | media bytes, immutable archive bytes |
| Feishu wiki | declared creative master, inspirations, script/storyboard drafts and discussions | confirmed production revisions, approvals, dispatch, canonical media assets |
| Drive / COS | originals, recordings, covers, transcoded media, immutable Campaign archive bundles | campaign state, mutable platform copy |
| Google Drive (`YunYouJun-Videos/`) | local control backup (`_shared/control/`), shared assets (`_shared/assets/`), reference library (`_shared/references/`), and categorized video archives (`01..06`) | canonical live approval lock, public CDN URLs |
| YunYouJun/docs | reusable public methods, final case studies, public postmortems | credentials, drafts, unpublished metrics |
| Publishing platforms | final published copy and platform analytics | canonical internal workflow |

Studio only stores an `assetId`, immutable SHA-256, provider and metadata for media. A Drive adapter resolves a short-lived download or preview URL when needed.

同一正文只在已声明的主稿中持续编辑（当前以飞书为核心创作主稿，历史遗留未迁移稿件保持原归属）。飞书主稿按采用范围单向整理进入本地 Studio（`.studio/control/`）不可变工作区快照；固定快照 revision 是某次制作的输入，不成为第二份日常主稿。正文变化先更新主稿再重新采用；批准和当前制作指针仍只由 Studio 维护。见[单一编辑来源](../product/creative-notes.md#单一编辑来源)。

知识库入口与每期笔记直达链接分开保存；目前采用 Brief Markdown 链接与主稿入口声明约定，未实现主稿所有权专用字段、编辑锁或正文同步接口。

An explicit archive action reads an exact immutable workspace snapshot, freezes selected files into a Drive artifact and binds the archive record to that `contentRef`. Workspace revisions remain editing snapshot history; Drive archive bytes remain approval evidence. See [Campaign archive bundles](./campaign-archives.md).

## Planning state

```text
Project 1 ── * Campaign
                  candidate -> queued -> draft -> prepared -> recorded -> published -> measuring
                       \---------- direct start ----------/
                  any active planning/execution state -> archived
```

候选池用于保存尚未承诺的宣传企划；单一全局近期队列使用人工顺序表达接下来准备投入的工作，默认入队尾部，软上限为五项。`targetDate` 只做提醒，不参与自动排序、启动或发布。候选与队列共用同一 Campaign 记录，因此不存在需要同步的第二份队列数据。

## Campaign content source

Campaign 的工作材料以不可变工作区快照持久化在本地 `.studio/control/`（通过 Nitro `fs` 存储，跨设备经 `pnpm studio:sync` 与 Google Drive `_shared/control/` 增量同步）；UI 读取时与 control 记录组合成 `Campaign` view：

```text
SOURCE REV N
  ├─ Brief markdown snapshot
  ├─ narration script snapshot
  ├─ storyboard snapshot
  ├─ video preview references
  ├─ platform reframe variants
  └─ publication packs derived from REV N
```

`Campaign.revision` 负责控制面并发，不可变工作区快照序列（`campaign-workspace-head` / `campaign-workspace-revision`）与 `treeSha` 负责内容面并发；`content.sourceRevision` 只描述内容血缘。读取、编辑与批准前实时校验最新版本，写冲突通过 optimistic CAS 拒绝，不会 silent last-write-wins。

平台变体不复制母稿。比如抖音 9:16 版本只保存来源预览、复用的 beat IDs、目标时长和安全区／节奏覆盖项；二进制视频仍由 Drive / COS 持有。

The first-party asset path is deliberately indirect:

```text
Studio -> Drive Picker / @yunlefun/assets -> Drive control plane -> private COS
```

Studio never receives COS SecretId/SecretKey or a durable signed URL. The Picker only returns `assetId + sha256`; all later byte access is re-authorized by Drive.

## Public export

Studio and public docs share a stable `contentId`, but do not perform bidirectional document sync.

1. Studio owns the private campaign and its working material.
2. After review, Studio creates a sanitized public export candidate.
3. A human confirms the diff before it enters `YunYouJun/docs`.
4. Public links are written back to the campaign as publication records.

This keeps public history Git-native while preventing private runtime state from leaking into the documentation repository.

## First vertical slice

```text
GitHub project URL
  -> create Project + candidate Campaign
  -> optionally enqueue and manually order
  -> confirm summary, platforms and next action
  -> bind Brief / script / storyboard to one source revision
  -> prepare landscape preview and platform reframe variants
  -> record and store in Drive
  -> prepare Bilibili / Douyin / X packs
  -> human publishes
  -> record URLs
  -> collect 24h and 7d metrics
```

The loopback-only local workbench, local `.studio/control/` persistence with Google Drive sync, revision-checked updates and audit receipts are implemented. CloudBase, EdgeOne Makers, and YunLeFun SSO are retired; live Drive Picker and platform automation remain gated behind their respective control-plane contracts.
