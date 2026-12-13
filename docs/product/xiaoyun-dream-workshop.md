# 小云梦工坊

## 栏目定位

- 名称：小云梦工坊
- 主张：把奇怪的想法，做成好玩的网站
- 内容：介绍 YunYouJun 开发的整活、好玩且可实际体验的小工具站点
- 默认平台：哔哩哔哩、抖音
- 标题格式：`我做了一个会 {核心效果} 的网站｜小云梦工坊 #{episode}`

Studio 将栏目建模为独立 `ContentSeries`。栏目拥有长期定位和默认平台；Campaign 通过 `seriesId + episodeNumber` 成为具体一期，仍独立持有事实摘要、素材引用、发布包、批准和回执。

小云的稳定角色特征、栏目默认发卡与项目发卡插槽遵循[小云角色与项目配饰系统](./xiaoyun-character-system.md)。角色设定与基础二进制素材继续由公开的 `YunYouJun/yun` 仓库维护，Studio 只保存来源版本和派生资产引用。

## 第一阶段目标

飞书知识库按「小云梦工坊」组织：创作首页负责导航，「视频项目」放每期创作笔记，「选题与灵感」放候选题，「模板与制作资料」放复用方法，「发布归档」保留固定版本。知识库名称已于 2026-09-15 回读确认为「小云梦工坊」。栏目导航与 Campaign 直达链接、笔记模板及 skill 交接约定见[飞书创作笔记与 Studio 交接](./creative-notes.md)。确认的制作文本仍进入私有 Git 内容仓库。

从一个已有项目网址出发，生成一份可以人工检查并手工投稿的完整视频投稿包。第一阶段证明内容质量和操作闭环，不追求无人值守发布。

```text
projectRef + project URL + demo recipe
  -> capture
  -> script + storyboard
  -> TTS + word timestamps
  -> HyperFrames compositions
  -> Bilibili 16:9 + Douyin 9:16
  -> Everything Generator covers
  -> Drive/COS private assets
  -> Studio human approval
  -> manual platform upload + publication receipt
```

## 交付范围

### 1. 栏目与选题

- [x] 新增持久化栏目模型和 `studio_series` 集合
- [x] 创建「小云梦工坊」栏目
- [x] Campaign 可关联栏目并自动获得下一期编号
- [x] 选择 ak-ui 作为第一期项目并完成标题与分镜设计
- [x] 在 Studio 增加真人旁白、网站录屏和出镜素材的 Recording Take 导入与选择工作流
- [ ] 将 [`小云梦工坊 #01 — ak-ui`](./xiaoyun-dream-workshop-01-ak-ui.md) 的录制清单冻结为可复现的 `demoRecipe`
- [ ] 做一期幕后故事《小云是怎么做出来的？》。从「想看小云的背面」讲起，找出最早的立绘、立牌和第一版 3D 试镜，讲讲为什么改脸、怎么让头发和口型动起来，最后回到小云住进「云之彼端」的镜头。

### 2. 演示录制

- [ ] 定义版本化 `demoRecipe`：访问、点击、输入、等待和截图/录制动作
- [ ] 录制前固定项目 URL、视口、测试数据和隐私遮罩
- [ ] 浏览器录制失败时返回可重试回执，不接受无来源的占位视频

### 3. 脚本、配音与字幕

- [x] 用 `website-to-hyperframes` 产出 `DESIGN.md`、`SCRIPT.md` 和 `STORYBOARD.md`
- [x] 定义与视频引擎解耦的 `VoiceoverProvider` 请求、生成元数据和 Studio 导入回执
- [x] 接入 MiniMax `speech-2.8-hd` 分段合成，并保留 ElevenLabs 词级时间轴 Provider
- [ ] Kokoro 只用于低成本草稿试听
- [x] Studio 记录 voice/model/speed/provider receipt，不保存 Provider 密钥
- [x] 提供真人旁白、录屏与出镜素材的本地预检、降噪/代理、响度校正和 Drive 上传交接工具
- [ ] 用正式 Provider 为 #01 生成试听样片，并通过 Drive 上传真实音频与时间轴
- [x] 生成 MiniMax `speech-2.8-hd` 本地待审样片，未上传、未批准、未发布
- [ ] 录制本人旁白，经过降噪、停顿剪辑、响度校正和字幕转写后替换 AI Take

Provider 的持久化结果：

```ts
interface VoiceoverGenerationReceipt {
  audio: {
    assetId: string
    sha256: string
  }
  consentRef?: string
  durationMs: number
  provider: {
    id: 'elevenlabs' | 'minimax'
    model: string
    receipt: string
    speed: number
    voiceId: string
    voiceKind: 'cloned' | 'preset'
  }
  timing: {
    granularity: 'segment' | 'word'
    words: Array<{ endMs: number, startMs: number, text: string }>
  }
}
```

MiniMax 同步接口本身返回音频时长，适合按分镜逐段生成并得到可复现的段级时间轴；需要逐字卡拉 OK 式字幕时，使用 ElevenLabs timing endpoint，或在 MiniMax 音频生成后做一次本地强制对齐。克隆音色必须带私有 `consentRef`，原始声音样本仍只存 Drive/COS。

### 4. 合成与投稿包

- [x] HyperFrames 以旁白时间戳驱动首版 16:9 镜头和字幕
- [ ] 从同一事实核心渲染 B站横版和抖音竖版，不交叉携带平台水印
- [ ] `$studio-campaign-covers` 通过 `projectRef` 生成两平台封面
- [ ] 投稿包固定标题、简介、标签、封面、字幕、成片资产和内容哈希
- [ ] 人工批准后，先手工投稿并登记平台 URL 与内容 ID

## 验收标准

第一阶段在满足以下条件后结束：

1. 一个真实项目从网址和演示脚本生成两种比例的成片。
2. 中文旁白、词级字幕和镜头节奏一致，成片不需要手工重新对轴。
3. B站与抖音封面均能通过 `projectRef` 在 Everything Generator 中继续微调。
4. 视频、配音、字幕和封面全部进入项目维度的私有 Drive/COS 路径；Studio 只保存不可变引用。
5. Studio 能完成投稿包检查、明确人工批准、手工发布和 URL 回执登记。
6. 每个生成步骤失败时都有可理解、可重试且不泄露密钥的回执。

## 暂不包含

- B站或抖音无人值守自动发布
- 未经授权的声音克隆或数字人出镜
- 自动追热点、自动评论或自动回复
- 24 小时与 7 天指标采集
- 通用视频工作流编排器

完成两期真实内容并记录重复摩擦后，再决定是否接官方投稿 API、将稳定镜头模板迁移到 Remotion，以及增加自动指标回流。
