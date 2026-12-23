---
name: studio-voiceover
description: Studio default voiceover workflow for Xiaoyun narration and creator voiceovers. Use when writing TTS scripts, authoring voice-script.json, generating or auditioning voiceover audio, configuring Xiaoyun's locked Breeze-MLX reference voice, running voiceover quality gates, hot-reloading single clips, or syncing video timelines/captions/lip-sync to voice-manifest.json.
---

# Studio Voiceover · 小云配音工作流与门禁规范

所有涉及旁白配音、角色口播、有声预演或字幕/口型时间轴对齐的 Studio 视频任务，优先遵循本 Skill 与 [逐句导演与剪辑](../../../tools/voiceover/directing-zh.md)。

---

## 一、默认路由与红线

- **AI 旁白 / 有声预演 / 成片配音**：默认走本地离线 MLX 流水线 `pnpm voiceover:mlx`（`tools/voiceover/run.py`，`--backend breeze-mlx`）。
- **本人走心长故事 / 个人出镜**：走真人提词录音工作流（`docs/product/recording-workflow.md`），经降噪、响度校正与转写后导入。
- **严禁使用系统 `say`**：绝不调用 macOS `say`（如 `Reed` / `Tingting`）充当可听审预演或成片音轨。无 GPU / 无模型环境仅可使用 `--backend mock` 验证脚本格式、门禁与导出流程，并明确标为无听感意义的干跑产物。
- **角色声线纪律**：高频周更与快节奏演示默认采用**全片统一小云单人配音**（`requireRefAudio: true`）。若脚本保留「作者」角色台词，作者段必须留给本人真人录音，严禁用机械男声 TTS 替作者念稿。

---

## 二、小云默认声线锚点与标准参数

`tools/voiceover/run.py` 会自动选择 `~/.local/share/breeze-tts/.venv/bin/python`，默认模型路径位于 `~/.local/share/breeze-tts/models/Breeze-TTS-2-bf16` 与 `Qwen3-ForcedAligner-0.6B-8bit`。新项目 `voice-script.json` 默认锁定以下参数（也可通过环境变量 `VOICEOVER_REF_AUDIO` / `VOICEOVER_REF_TEXT` 覆盖）：

```json
{
  "version": 1,
  "output": {
    "outDir": "build/audio",
    "rawDir": "build/raw",
    "manifest": "build/voice-manifest.json",
    "srt": "build/voiceover.srt"
  },
  "models": {
    "refAudio": "~/.local/share/breeze-tts/output/advjs-xiaoyun-default-og5ranw5/xiaoyun-default.wav",
    "refText": "哈喽，我是小云！今天的冒险，你想从哪儿开始呀？",
    "requireRefAudio": true,
    "offline": true,
    "language": "Chinese"
  },
  "ttsParams": {
    "cfgScale": 3.8,
    "temperature": 0.78,
    "topP": 0.92,
    "topK": 40,
    "baseSeed": 45,
    "maxTokens": 700
  },
  "pause": {
    "thresh": 0.0035,
    "maxPause": 0.28,
    "keepLeft": 0.18,
    "keepRight": 0.08,
    "xfadeSec": 0.02,
    "defaultSegmentGap": 0.26,
    "tailPadSec": 0.22
  },
  "audio": {
    "tempo": 1.06,
    "sampleRate": 48000,
    "highpassHz": 85,
    "eqWarmFreq": 280,
    "eqWarmGain": 1.2,
    "eqDeessFreq": 4800,
    "eqDeessGain": -1.5,
    "targetLufs": -16,
    "truePeak": -1.5,
    "lra": 8,
    "lipSyncFps": 30
  },
  "gates": {
    "minTailMargin": 0.16,
    "minEmdashGap": 0.16,
    "minPunctGap": 0.12,
    "maxTailRms": 0.025
  },
  "voiceAnchor": "年轻清甜有活力的少女普通话，严格保持参考音频声线与音高，吐字清晰干脆。"
}
```

- **语速边界**：快节奏/吐槽段 `tempo: 1.06`（极快梗段最高不超过 `1.08`，严禁更高以免音色金属化）；温暖收尾段 `tempo: 1.0–1.02`。

---

## 三、写稿与导演最佳实践

详细导演方法见 [tools/voiceover/directing-zh.md](../../../tools/voiceover/directing-zh.md)。编写 `voice-script.json` 时遵循四条原则：

1. **双轨文本解耦（`ttsText` ≠ `captionPairs`）**：年份、数字、缩写与拟音在 `ttsText` 中写给模型听（如 `二〇二七年`、`十一点五十九分`、`一百个`），在 `captionPairs` 中按顺序子串映射回干净字幕（如 `2027 年`、`23:59`、`100 个`），单条屏幕字幕尽量控制在 `<= 22` 字。
2. **破折号拆分**：长 `——` 转折优先拆成独立 `segments` 并显式配置 `segmentGaps`（`0.24–0.36s`），配合非对称静音裁剪护住元音尾音。
3. **动作驱动的 `instruct`**：每句写清「说话人正在做什么、对谁说、什么触发了转折」，不要堆叠空洞情绪形容词。
4. **控制单 clip 粒度**：按单个镜头节拍拆 clip（稳妥低于 `maxTokens: 700`），便于局部改词或抽卡时使用 `--only <clip-id>` 热更新。

使用行内事件标签（如 `[笑]`、`[叹气]`）前必须先单句试音，并在 `gates.allowedTags` 中显式放行，否则 `[TAG-CHECK]` 会拦截构建。

---

## 四、构建、门禁、试听与驱动时间轴闭环

1. **静态预检**：
   ```bash
   pnpm voiceover:mlx -- validate path/to/voice-script.json
   ```
2. **本机 MLX 合成与强制对齐**（保留 `raw` 方便抽听候选 seed）：
   ```bash
   pnpm voiceover:mlx -- build path/to/voice-script.json --backend breeze-mlx --keep-raw
   ```
3. **自动门禁核验**（尾音 RMS、句尾余量、句间停顿、WAV 哈希与字幕对齐）：
   ```bash
   pnpm voiceover:mlx -- check path/to/build/voice-manifest.json --spec path/to/voice-script.json
   ```
4. **带上下文人工/原生试听**：直接试听关键片段与相邻衔接（重点检查专有名词发音、尾音衰减、快读可懂度、情绪转折和音高一致性）。若某句读歪、吞尾或抢拍，仅修改该句 `ttsText` / `instruct` / `seeds` 后热更新并重跑 `check`：
   ```bash
   pnpm voiceover:mlx -- build path/to/voice-script.json --backend breeze-mlx --keep-raw --only <clip-id>
   ```
5. **时间轴唯一权威源**：视频时长、字幕 `captionCues`、画面关键动作锚点（从 `units` 查词起始时间）与 `30fps` 口型 `lipFrames` 一律读取 `voice-manifest.json`，禁止写死秒数或凭字数估算字幕。
