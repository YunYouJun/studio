# 本地 MLX 配音工作流

> 把“AI 念稿吞尾音 + 改一个字全片重对轴”的痛点，变成一套可校验、可局部热更新、词级驱动画面的本地工程化流水线（对应工具子项目 [`tools/voiceover`](https://github.com/YunYouJun/studio/tree/main/tools/voiceover)）。

---

## 在 Studio 里试跑

运行 `pnpm studio`，打开「工具台 → 本地 MLX 配音台」。首次使用需要 Python 3.11 或更新版本、NumPy、SoundFile 和 FFmpeg。用 Mock 试跑时无需安装模型。

1. 在 `.studio/voiceover/<项目>/` 或 `.studio/videos/<项目>/` 放入配音 JSON 脚本，也可以输入代号「新建示例」。页面读取脚本，在文件里修改台词后点「刷新项目」。
2. 先点「静态预检」，再选后端全量构建。Mock 生成测试音，Breeze-MLX 使用本机模型。两种后端独立输出，已有命令行工程的文件会保留。
3. 构建完成后点「门禁核验」。分段尾音、句尾余量和分句停顿按脚本阈值检查，同时校验 WAV 哈希与字幕时间。旧清单缺少尾音数据时，可只重跑缺记录的片段。重新合成可能改变声音和时长，剪辑前请再次试听并核验时间轴。
4. 在播放器上方选择完整配音或某一段的候选音频。标有「已选用」的是合成器选中的版本。切换试听不改脚本。修改一句后点「仅重跑本句」，其余片段需有同一后端的可复用结果。
5. 视频工程可直接读取页面显示的清单路径，或下载时间轴 JSON、SRT 字幕和单句 WAV。移动网页构建产物时，保持 `voice-manifest.json` 与 `audio/<片段ID>.wav` 的相对目录结构。

网页构建在脚本旁的 `build/studio-<脚本标识>/<后端>/` 内保留最近一次成功结果，包括供试听的分段候选。构建失败时旧版仍可用。需要保留某版用于剪辑时，请先将成品归档到媒体存储，再继续试跑。

## 背景：为什么走这条路

做第一期视频时我才意识到，真正卡住进度的往往不是做项目，也不是写文案，而是**自己对着文本开口念出来那一瞬间的羞耻感**。总觉得今天声音不对、语调太怪，“下次状态好一点再录吧”——结果一拖再拖，配音反而成了整条制作链路里最大的阻塞点。

从实际发布节奏也能看出来：第一期《小云梦工坊》是硬着头皮自己配音完成的；后面原本想做「小云配音 + 自己真人配音」的双人配合，反而一直卡在等自己录完那几句而一拖再拖；直到索性改为纯画面无配音，或者完全交给小云本机离线配音，制作链路彻底解耦，才真正跑出了每周稳定发布的节奏。有意思的是，前几期小云配音的视频发出去后，因为断句和语气足够接近真人，群友甚至以为是作者女朋友帮忙配的音——这也更促使我把整套本机离线配音流水线整理开源出来。

不过实话实说，回头看数据，第一期自己配音的播放量反而是最高的（当然也可能有选材本身的原因）。这恰恰说明**AI 配音解决的是“消除开口阻力、保持稳定周更”的下限，而真人声音的情感温度和选题本身的共鸣依然不可替代**。因此 Studio 同时保留两条工作流：走心长故事继续使用 [真人提词录音台](./recording-workflow.md)，高频改稿、角色出镜与快节奏周更则交给本机可控流水线——在“自己听着喜欢、像小云”和“能稳定发出来”之间找到长期平衡。

## 1. 为什么做本地配音流水线

Studio 并行保留「真人提词录音」和「本机离线 AI 配音」两条路线，按片型取舍：

| 路线 | 适合场景 | 优点 | 取舍与边界 |
| --- | --- | --- | --- |
| **真人提词录音台** | 走心长故事、真实vlog、需要本人情感张力的成片 | 呼吸、停顿与语气最真实 | 半夜找安静环境难；后期改词补录与重对轴成本高 |
| **云端 TTS API**<br>*(MiniMax / ElevenLabs)* | 无 Apple Silicon 算力、需要多音色预设或托管回执 | 上手快、中文清晰 | 高频打磨期每试一句心里都在“跳表”，且部分接口仅返段级时长 |
| **本地 MLX 流水线**<br>*(`Breeze-TTS-2` + `Qwen3-ForcedAligner`)* | 快节奏产品演示、系列虚拟角色口播、高频改稿与自动卡点 | **零 API 费用、边际试错成本归零**，一次产出逐字时间轴与嘴型帧 | 需要约 10.8 GB 统一内存峰值与约 25 秒首次模型加载时间 |

> **关键认知**：本地模型最大的价值不只是省钱，而是**“试错心理零负担”**——云端接口按次计费时很容易凑合认一个 70 分的 Take；本地跑通后，连抽 4 个 seed 盲听、反复调一句包袱的节奏、连改十几版脚本都不心疼。

---

## 2. 模型与工作台探索笔记

从早期草稿方案演进到当前主力流水线，核心判断来自几轮实测取舍：

- **Kokoro**：适合极低成本草稿试听，但中文情绪起伏与生产级对齐链路有限。
- **MiniMax `speech-2.8-hd`**：预设音色中文清晰度高，可通过 `pronunciation_dict` 纠正项目名发音，但同步接口只返回段级总时长，需要逐字字幕仍要额外对齐。
- **本地工作台与引擎核对**：调研 Xinference、MLX Audio Studio、VoiceStudio、Voicebox 等方案时的关键教训——**“支持 MLX ≠ 支持所有 MLX 模型，支持 Breeze ≠ 能直接复用本地 BF16 safetensors 权重”**。最终直接基于 `mlx-audio` 在独立 Python 环境中加载 `Breeze-TTS-2-bf16` 与 `Qwen3-ForcedAligner-0.6B-8bit`。

---

## 3. 音色定调范式：「先捏声线，再锁定参考音克隆」

为了避免克隆真人带来的授权与版权边界问题，同时保证跨多期视频声线稳定不飘，推荐采用三步定调法：

1. **先用文字描述“捏”出初始声线**：在无参考音频模式下，通过自然语言 `instruct` 导演指令与 `cfg_scale`（约 `3.8`）描述音色、年龄感与说话习惯，生成一段 5 秒左右的问候语。
2. **多 Seed 盲听抽卡**：同一句提示词用 `seed=42..45` 连续生成并盲听，选出收尾最自然、没有多余吞字或机械尾音的一条。
3. **锁定 Voice Anchor**：将选中的 5 秒音频设为固定的 `models.refAudio` / `models.refText`（或环境变量 `VOICEOVER_REF_AUDIO` / `VOICEOVER_REF_TEXT`），并建议开启 `models.requireRefAudio: true`。否则在无参考音模式下，每次切换分段或 `seed` 都会随机采样成另一个人的声音；锁死参考音后，再通过分句 `instruct` 导演指令切换“一本正经吐槽”和“轻松温暖安利”等情绪反差。

---

## 4. 解决“AI 语气不像真人”的 5 个核心调优

1. **拉高采样活力**：保守的 `temperature=0.62` 容易念得像提词器；默认采用 `cfgScale=3.8`、`temperature=0.78`、`topP=0.92`、`topK=40`，每句备 2–4 个候选 seed 择优。
2. **标定口语语速**：产品演示／安利段目标 **4.8–5.4 字/秒**，走心收尾段 **4.0–4.5 字/秒**；偏慢时用 FFmpeg `atempo=1.06` 微提速（上限不超过 `1.08`，避免音色畸变）。
3. **同一句「哈哈，好啦」，要不要加 `[笑]`？**
   - 先写一句说得出口的台词，用 `instruct` 提示语气。固定参考音和 seed，先试 `哈哈，好啦，没想到改了十六版脚本，最后还真跑通了！`，再只在句首加 `[笑] `。赶着接话时听哪版更利落，想留个笑场时听哪版留白更合适。最好连着上一句一起听。
   - 这次用同一参考音、`seed=45`、`cfgScale=3.8`、`temperature=0.78` 和同一条导演指令「开头自然轻笑，语气鲜活俏皮」。两遍开头都能听到笑声。两条原始音频中，第一个「哈」的强制对齐起点分别为 `0.00s` 和 `1.60s`。后者开头有发声，也有约 `0.93s` 的低电平停顿（FFmpeg `silencedetect`，阈值 `-42 dB`）。这两个时间点只描述这次试音的节奏，无法据此判断哪版更像真人。裁剪停顿后要再听一次。
   - [Breeze-TTS-2 的事件写法](https://huggingface.co/BreezeBlue/Breeze-TTS-2)包括中文 `[笑]`、`[叹气]`、`[咳嗽]`、`[清嗓子]` 和英文 `(laugh)`、`(sigh)`。本机分词器将 `[笑]` 拆成 `[`、`笑`、`]` 三个普通 token。模型仍能利用这段文本。查 `special_tokens_map.json` 能看到说话人槽位 `[S0]..[S9]` 和指令边界 `<ins_bos>`、`<ins_eos>` 等协议符号，不能用它判断模型支持哪些声音事件，也无需改动它。
   - Studio 在合成前用 `[TAG-CHECK]` 检查方括号标签。用模型单独试音后，在脚本里设置 `"gates": { "allowedTags": ["[笑]"] }` 即可放行这一项。合成时保留标签，对齐前会剥离 `[...]`，再把字位映射回原文。英文圆括号事件不经过这道检查，也不会被自动剥离，需留意对齐器可能把其中的英文当作台词。
4. **双轨文本彻底解耦（`ttsText` ≠ `captionPairs`）**：在 `ttsText` 中写便于模型读准的口语或拟音（如 `杰森规范`、`二点五D`、`哈哈，好啦，`），在 `captionPairs` 中映射回干净的屏幕字幕（如 `JSON 规范`、`2.5D`、`好啦，`）。
5. **破折号拆段 + 非对称裁静音**：试音时，对称裁剪削掉了破折号前一个字的尾音。可以试试在 `——` 处拆成独立 `segments` 并按 `0.26–0.36s` 拼接；句内停顿采用**非对称裁剪**（左侧保留 `0.18s` 护尾音、右侧压至 `0.08s` 保紧凑 + `20ms` 淡化）。

---

## 5. 给配音写“单元测试”：门禁、热更新与导出

1. **静态预检（`validate`）**：在花任何算力之前，检查 `forbiddenTerms` 违禁词、`captionPairs` 顺序子串匹配、以及未列入白名单的 `[...]` 行内标签（`[TAG-CHECK]`，默认仅放行 `[S0]..[S9]`，可通过 `gates.allowedTags` 显式放行实测稳定的中文事件）。
2. **强制对齐与自动门禁**：分段合成时先检查原音。拼接并经过 FFmpeg 处理（`85Hz` 高通、轻度 EQ、`-16 LUFS / -1.5 dBTP`）后，再根据逐字对齐结果检查尾部和句间停顿。
   - **`[SEG-TAIL-CHECK]`**：检查每个分段的原始尾音 RMS，默认阈值为 `0.025`。原始候选都超标时，尝试用 `……` 收尾或更换种子。重试仍超标就报错。
   - **`[TAIL-CHECK]`**：末尾余量必须 `>= 0.16s`（不足时自动补尾音静音）；
   - **`[INTER-CLAUSE-CHECK]`**：破折号间隔 `>= 0.16s`、句末标点间隔 `>= 0.12s`（不足时按缺口补入至少 `0.12s` 静音并重新对齐）。
3. **按片段热更新（`--only`）**。传入要重跑的 clip ID，其他已有片段沿用原音频和清单。需要单句重跑时，先把这句话单独拆成一个 clip。
4. **工程导出**：输出 `voice-manifest.json`（含逐字 `units`、`captionCues` 与 `30fps` 嘴型开合 `lipFrames`）及标准 `.srt` 字幕。前端动画通过词语锚点（如 `findPhraseStart`）绑定关键帧，改词后画面、字幕与口型自动同步更新。

---

## 6. 快速开始（`tools/voiceover`）

### 零 GPU / 无模型试跑（`--backend mock`）

任何环境都可以用内置 Mock 后端验证脚本格式、FFmpeg 滤镜、门禁流程与导出产物：

```bash
python3 tools/voiceover/run.py validate tools/voiceover/examples/demo/script.json
python3 tools/voiceover/run.py build tools/voiceover/examples/demo/script.json --backend mock --out-dir /tmp/voiceover-demo
python3 tools/voiceover/run.py check /tmp/voiceover-demo/voice-manifest.json
```

### Apple Silicon 本机 MLX 实跑

安装可选依赖并配置模型与参考音频环境变量（省略 `VOICEOVER_REF_*` 则使用纯文字描述捏声线模式）：

```bash
export VOICEOVER_TTS_MODEL=/path/to/Breeze-TTS-2-bf16
export VOICEOVER_ALIGN_MODEL=/path/to/Qwen3-ForcedAligner-0.6B-8bit
export VOICEOVER_REF_AUDIO=/path/to/reference.wav
export VOICEOVER_REF_TEXT="参考音频中实际说出的完整文字。"

pnpm voiceover:mlx -- validate path/to/script.json
pnpm voiceover:mlx -- build path/to/script.json
pnpm voiceover:mlx -- build path/to/script.json --only vo-02-pronounce
pnpm voiceover:mlx -- check path/to/build/voice-manifest.json
```

---

## 相关文档

- [真人提词录音流程](./recording-workflow.md)：适用长故事、vlog 与本人出镜原声的录制、本机轻降噪与原件归档约定。
- [视频制作 SOP](./video-production-playbook.md)：配音如何作为时基驱动分镜、动画与 `stillness` 体检。
