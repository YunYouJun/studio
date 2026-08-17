# Content system boundaries

## Decision

Studio 是私有的创作运营控制面，不是 CMS、网盘或自动发布机器人。首版只维护一个从项目动态到发布复盘的纵向闭环。

长期栏目属于 Studio 的持久化运营状态。栏目保存定位与默认平台，Campaign 在规划期只保存 `seriesId`，开始制作时才分配 `episodeNumber`；视频生成 skill 不拥有栏目状态。

Project 是稳定的作品身份，保存规范链接与名称；Campaign 是围绕同一 Project 的一次宣传企划。两者是一对多关系：同一个项目可以因首发、重大版本或新角度拥有多条 Campaign，但每条 Campaign 只有一个主 Project。

```text
YunYouJun/studio (private runtime)
  ├─ content campaign and workflow state
  ├─ approvals, receipts and publication URLs
  ├─ metrics collection schedule
  └─ adapters that invoke skills
          │
          ├─ Drive / COS: binary media and derived files
          ├─ GitHub: project facts and release context
          ├─ Platform: manual publishing in MVP
          └─ YunYouJun/docs: one-way public knowledge export
```

## Ownership

| System | Owns | Does not own |
| --- | --- | --- |
| Studio | campaign state, current editable draft, next action, approvals, receipts, publication URLs, metrics | media bytes, immutable archive bytes, public long-form knowledge |
| Drive / COS | originals, recordings, covers, transcoded media, immutable Campaign archive bundles | campaign state, mutable platform copy |
| YunYouJun/docs | reusable public methods, final case studies, public postmortems | credentials, drafts, unpublished metrics |
| Publishing platforms | final published copy and platform analytics | canonical internal workflow |

Studio only stores an `assetId`, immutable SHA-256, provider and metadata for media. A Drive adapter resolves a short-lived download or preview URL when needed.

An explicit archive action freezes the current draft into a downloadable Markdown-and-media ZIP registered through Drive. Studio stores only the archive index and bundle `assetId + sha256`; fast edits remain mutable database state and do not create historical copies. See [Campaign archive bundles](./campaign-archives.md).

## Planning state

```text
Project 1 ── * Campaign
                  candidate -> queued -> draft -> prepared -> recorded -> published -> measuring
                       \---------- direct start ----------/
                  any active planning/execution state -> archived
```

候选池用于保存尚未承诺的宣传企划；单一全局近期队列使用人工顺序表达接下来准备投入的工作，默认入队尾部，软上限为五项。`targetDate` 只做提醒，不参与自动排序、启动或发布。候选与队列共用同一 Campaign 记录，因此不存在需要同步的第二份队列数据。

## Campaign content source

Campaign 的工作材料以一个可选的 `content` source bundle 持久化：

```text
SOURCE REV N
  ├─ Brief markdown snapshot
  ├─ narration script snapshot
  ├─ storyboard snapshot
  ├─ video preview references
  ├─ platform reframe variants
  └─ publication packs derived from REV N
```

`Campaign.revision` 继续负责并发控制和批准失效；`content.sourceRevision` 只描述内容血缘。Brief、脚本、分镜、视频预览和平台变体必须绑定同一个 source revision。发布包的 `sourceRevision` 与当前内容源不一致时，Studio 会将它视为过期产物并阻止批准或发布。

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

The SSO consumer, personal UID allowlist, persistent campaign database, revision-checked updates and audit receipts are implemented. The live Drive Picker and platform automation remain gated behind their respective control-plane contracts.
