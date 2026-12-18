# studio-voiceover

A self-contained, zero-API-cost local voiceover pipeline for creator videos (HyperFrames, Remotion, or any NLE).

Write a declarative `script.json`, and let the pipeline handle **offline Apple Silicon MLX synthesis**, **asymmetric pause shaping**, **broadcast loudness (`-16 LUFS`)**, **word-level forced alignment**, **automated quality gates ("unit tests for voiceover")**, and **subtitle / lip-sync export**.

## Why this exists

Most TTS pipelines for video fail on three subtle details:

1. **Aggressive silence trimming eats Chinese vowel tails**: symmetric pause capping slices off the trailing `0.08s` before an em-dash (`——`) or sentence pivot.
2. **Pronunciation text != on-screen captions**: you want the voice model to read `"杰森规范"` or `"哈哈，好啦"` while displaying `"JSON 规范"` or `"好啦"` on screen.
3. **Editing one line breaks the whole timeline**: hardcoded timestamps rot as soon as a sentence is rewritten.

`studio-voiceover` turns those hard-won lessons into a single reproducible CLI:

- **Dual-track copy**: keep `ttsText` (how it sounds) decoupled from `captionPairs` (what viewers read).
- **Asymmetric pause capping**: preserve `0.18s` on the left of an internal silence for vowel decay while trimming the right side down to `0.08s`, plus `20ms` crossfades.
- **Automated quality gates**:
  - `[TAG-CHECK]`: blocks unallowlisted `[...]` inline tags before spending GPU time (allows speaker slots `[S0]..[S9]` plus any project-vetted tags in `gates.allowedTags`).
  - `[SEG-TAIL-CHECK]`: checks the raw tail RMS of each segment. If every original take exceeds the threshold (default `0.025`), it retries with a trailing `……` when applicable and can try more seeds. The build fails if no take passes.
  - `[TAIL-CHECK]`: guarantees trailing silence margin `>= 0.16s` (auto-heals if short).
  - `[INTER-CLAUSE-CHECK]`: verifies `>= 0.16s` breathing room across `——` and `>= 0.12s` across major punctuation (auto-heals with clean crossfaded breath if squeezed).
- **Single-clip hot reload (`--only`)**: pass a clip ID to rebuild its entire WAV and reuse the other clips. For line-by-line rebuilds, put each line in its own clip.
- **Timeline-ready outputs**: exports `voice-manifest.json` (`units`, `captionCues`, `30fps` `lipFrames`, `sha256`) and standard `.srt` subtitles.

## Requirements

- **Python** `>= 3.11` with `numpy` and `soundfile`
- **FFmpeg** on `PATH` (with `loudnorm` and `atempo` filters)
- *(Optional, for real Apple Silicon synthesis & alignment)* `mlx` and `mlx-audio` with local `Breeze-TTS-2-bf16` and `Qwen3-ForcedAligner-0.6B-8bit` checkpoints

## Quickstart

### 1. Instant dry-run (no GPU or models required)

Use `--backend mock` to verify your script, FFmpeg filter chain, quality gates, manifest JSON, and `.srt` export on any machine:

```bash
python3 tools/voiceover/run.py validate tools/voiceover/examples/demo/script.json
python3 tools/voiceover/run.py build tools/voiceover/examples/demo/script.json --backend mock --out-dir /tmp/voiceover-demo
python3 tools/voiceover/run.py check /tmp/voiceover-demo/voice-manifest.json
```

### 2. Real Apple Silicon MLX synthesis

Install into a Python virtualenv with MLX support:

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -e "tools/voiceover[mlx]"
```

Configure model paths via environment variables (or inside `models` in `script.json`):

```bash
export VOICEOVER_TTS_MODEL=/path/to/Breeze-TTS-2-bf16
export VOICEOVER_ALIGN_MODEL=/path/to/Qwen3-ForcedAligner-0.6B-8bit
# Optional voice cloning reference (omit for reference-free voice design):
export VOICEOVER_REF_AUDIO=/path/to/reference.wav
export VOICEOVER_REF_TEXT="Exact transcript of your reference audio."
```

Run the full build or hot-reload a single clip:

```bash
voiceover build examples/demo/script.json
voiceover build examples/demo/script.json --only vo-02-pronounce
voiceover check examples/demo/build/voice-manifest.json
```

From the Studio repository root, you can also invoke:

```bash
pnpm voiceover:mlx -- build tools/voiceover/examples/demo/script.json
```

## Spec Format (`script.json`)

See [`examples/demo/script.json`](./examples/demo/script.json) for a complete working example. Key fields:

| Field | Purpose |
| --- | --- |
| `voiceAnchor` / `presets` | Shared persona + per-section acting cues (passed to the TTS `instruct` prompt). |
| `forbiddenTerms` | Banned words asserted during `validate` before any TTS runs. |
| `clips[].segments` | Split long em-dash (`——`) turns into clean segments with explicit `segmentGaps`. |
| `clips[].ttsText` | Source text for synthesis and forced alignment (phonetic spellings like `"杰森"` / `"二点五D"`; `[...]` inline tags are stripped before alignment). |
| `clips[].captionPairs` | `[alignSubstring, displayText]` pairs mapping spoken segments to clean captions. |
| `clips[].seeds` | Candidate seeds; picks the shortest clean take below `maxTokens`. |

## Using `voice-manifest.json` in Remotion / HyperFrames

Each clip entry contains word-level `units`, `captionCues`, and `30fps` mouth openness values (`0..3`) in `lipFrames`, so animations anchor directly to spoken words instead of magic numbers:

```ts
function findPhraseStart(units: Array<{ token: string, startTime: number }>, phrase: string) {
  let acc = ''
  let startTime: number | null = null
  for (const unit of units) {
    if (acc.length === 0)
      startTime = unit.startTime
    acc += unit.token
    if (acc.includes(phrase))
      return startTime ?? unit.startTime
    if (!phrase.startsWith(acc)) {
      acc = phrase.startsWith(unit.token) ? unit.token : ''
      startTime = acc ? unit.startTime : null
    }
  }
  return 0
}
```

## Design Notes: Models, Voice Selection & Sounding Human

These practical defaults come directly from multi-episode creator production:

- **When to use human recording vs cloud API vs local MLX**: keep long, deeply personal narrative videos on a real microphone; use cloud APIs (`MiniMax` / `ElevenLabs`) when you need hosted audit trails or multi-voice presets without Apple Silicon hardware; use local MLX (`Breeze-TTS-2-bf16` + `Qwen3-ForcedAligner`) when scripts change frequently and every rewrite must re-sync captions and animations at zero API cost.
- **Zero marginal cost changes how you polish**: with metered cloud APIs, rolling 4 candidate seeds per line or revising 16 script iterations feels like watching a taxi meter tick—so you settle early. Local offline synthesis removes that friction (the only cost is local unified memory and initial model load), letting you audition freely until the comedic timing actually lands.
- **Voice anchoring ("Design first, then lock a reference clip")**: instead of cloning a real person, design an original character voice with text instructions (`cfg_scale` ~`3.8`), audition 3–4 seeds on a short greeting (`seed=42..45`), and lock the single best clip as `VOICEOVER_REF_AUDIO` + `VOICEOVER_REF_TEXT`. Combined with per-clip `instruct` presets, every episode keeps a consistent voice identity without sounding monotone.
- **Why AI sounds robotic (and how the defaults fix it)**:
  - Conservative sampling (`temperature=0.62`) sounds like reading a teleprompter; `cfgScale=3.8, temperature=0.78, topP=0.92, topK=40` restores natural inflection.
  - Target **4.8–5.4 chars/sec** for energetic segments (`4.0–4.5` for warm endings); step `atempo` no higher than `1.08` (default `1.06`) to avoid metallic timbre drift.
  - **Audition a pause in context.** Keep the reference, seed, and `instruct` fixed. Compare `哈哈，好啦，没想到改了十六版脚本，最后还真跑通了！` with the same line prefixed by `[笑] `. Both takes opened with laughter. The aligner placed the first 哈 at 0.00 s in A and 1.60 s in B. The latter includes a pause of about 0.93 s after the laugh. Listen again after trimming before deciding which take fits the cut.
  - **Separate model syntax from project validation.** [Breeze-TTS-2](https://huggingface.co/BreezeBlue/Breeze-TTS-2) uses Chinese `[笑]` or `[叹气]` and English `(laugh)` or `(sigh)`. These events use ordinary text tokens. The tokenizer’s `special_tokens_map.json` lists protocol tokens such as `[S0]` and `<ins_bos>`. Leave it unchanged. To allow an auditioned event in Studio, set `"gates": { "allowedTags": ["[笑]"] }`. Studio checks square brackets before synthesis and strips those tags for alignment only. Parenthesized English events bypass both steps and may be aligned as spoken words.

For Chinese narrative voiceovers, see [逐句导演与剪辑](directing-zh.md) for acting cues, contextual auditions, and shot timing.

## Running Tests

```bash
PYTHONPATH=tools/voiceover/src python3 -m unittest discover -s tools/voiceover/tests -v
```

## License

[MIT](./LICENSE) © YunYouJun
