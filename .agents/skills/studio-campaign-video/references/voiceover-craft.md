# Voiceover Craft & Local Breeze-TTS-2 Tuning Guide

Guidance for scripting conversational promo narration, directing local MLX `Breeze-TTS-2-bf16` + `Qwen3-ForcedAligner-0.6B-8bit` synthesis, and keeping audio/visual pacing lively and human.

---

## 1. Conversational Pacing Targets

Avoid slow "teleprompter reading" delivery in product promos:
- **Standard feature / hook segments**: target **4.8–5.4 字/秒** (crisp, bright, conversational friend-sharing energy).
- **Reflective / story climax segments**: target **4.0–4.5 字/秒** (warm pause and emotional landing, e.g., essay quote or finale takeaway).
- **Internal silence tightening**: never rely on symmetric `cap_internal_pauses(thresh=0.008, max_pause=0.22)` across em-dashes (`——`) or dramatic turns—symmetric trimming chops outgoing vowel tails (`~0.08s` crunch). Instead use asymmetric pause capping (`thresh=0.0035`, `max_pause=0.28`, `keep_left=0.18`, `keep_right=0.08`) and keep `segmentGaps` intentional (`0.26–0.36s` on narrative turns, `0.16–0.22s` on fast punchy pairs).
- **Tail trim**: pad `end_sample` with `0.18–0.24s` (applied smoothly when tempo adjustment follows) so clip transitions stay responsive while `[TAIL-CHECK]` preserves every trailing syllable (`margin >= 0.16s`).
- **Pitch-preserving tempo floor**: if a normal promo clip renders slower than `4.5 字/秒` after candidate selection, apply gentle `atempo=1.06` (`1.04–1.07` ceiling) in `normalize_ffmpeg`—never push `atempo` above `1.08` to avoid voice timbre artifacts.

---

## 2. Human Presence Without Hallucinated Control Tags

Always inspect `<model_dir>/special_tokens_map.json` before embedding inline tags:
- **`Breeze-TTS-2-bf16` supports `[S0]..[S9]` and `<instruction>...</instruction>`**, and does **not** define `[laugh]`, `[sigh]`, or `[cough]` control tokens. Putting unsupported bracketed tags in `text` causes the model or forced aligner to pronounce or fail on literal characters.
- Instead, create genuine conversational warmth and breath through **spoken micro-connectors + `<instruction>` acting cues**:
  - Spoken hooks & natural transitions directly in text: `诶，先别划走——`, `咳，先打个招呼，我是小云！`, `说真的，`, `哎你看，`, `对了，`, `其实啊，`.
  - Per-clip `instruct` cues specifying breathing & cadence: e.g., `轻快自然、句间略作轻松换气`, `开头轻轻清嗓带出笑意，像老朋友突然凑过来安利`, `带着发现小彩蛋的兴奋感，语速明快不拖沓`, `温暖克制、尾句放缓半拍留出余韵`.

### Proven Lively Conversational Recipe (`B-Cut v2/v3` Baseline)
- **Voice Anchor**: `轻盈灵动的年轻少女普通话，严格保持参考音频的同一声线与音高，语速明快自然，句间轻松换气不拖音，语气有抑扬起伏与真实口语呼吸感，像好朋友凑到面前兴致勃勃地安利一个温暖宝藏。`
- **Expressive sampling baseline** (`TTS_PARAMS`):
  - `cfg_scale: 3.8`, `temperature: 0.78`, `top_p: 0.92`, `top_k: 40` (substantially livelier inflection than flat `0.62`; pick the best of 2–4 seeds passing `tok <= 700`, `[SEG-TAIL-CHECK]`, `[TAIL-CHECK]`, and `[INTER-CLAUSE-CHECK]`).
- **Fast iteration tip**: cache per-segment `.seg{idx}.s{seed}.wav` files in `raw-*/` before cleanup and support `--reuse-raw` + `--only <clip-id>` so tweaking pause margins or regenerating 1–2 lines finishes in seconds instead of reloading all segments.

---

## 3. Mandatory Alignment & Quality Gates

1. **Banned-copy assertion**: check every script line against platform/factual exclusions before spending GPU TTS cycles.
2. **Per-segment & stitched `[TAIL-CHECK]`**: confirm trailing character exists inside aligned `units` with clean end margin (`>= 0.14s` per segment, `>= 0.16s` stitched final) so final words never clip (and remember `atempo` shrinks pre-padded trailing silence!).
3. **`[INTER-CLAUSE-CHECK]` across turns**: see Section 4 below—never ship a fast splice where `——` or pivot punctuation leaves `< 0.16s` gap.
4. **Token-driven visual sync**: export `units` (`{ token, start, end, startTime, endTime }`), `captionCues`, and `30fps` `lipFrames` into `voice-manifest-*.json`, and anchor animation keyframes dynamically via `findPhraseStart` / `findPhraseEnd` instead of hardcoded timestamps.
5. **Broadcast loudness**: normalize voice clips with `highpass=f=85`, light warmth/de-ess EQ, `loudnorm=I=-16:TP=-1.5:LRA=8`, then verify final muxed MP4 with `ebur128=peak=true` (~ `-16.5` to `-17.2 LUFS`, `True Peak <= -2.0 dBFS`).

---

## 4. Em-Dash & Pivot Clause Tail Protection (`[INTER-CLAUSE-CHECK]`)

Long conversational sentences containing an em-dash or topic pivot (e.g., `……本就该发枚奖牌——后来他干脆做了……`) frequently suffer from **tail-swallowing**: the speaker hits a full final vowel (`牌`) followed by an immediate turn (`后`), and aggressive or symmetric pause capping squeezes the boundary down to `~0.08s`, making the next clause sound like it stepped on the previous word.

**Standard fix (`segment-at-pivot` + asymmetric silence + clause gate):**
1. **Split on every dramatic pivot / `——`**: make each side its own `segment` (`seg1`: end cleanly on period `……本就该发枚奖牌。` for TTS prosody so the model completes the vowel decay naturally, while preserving the display text/em-dash in `clip["text"]` and `captions`; `seg2`: `后来他干脆做了……`) and stitch with `segmentGaps: [..., 0.30]` (`0.26–0.36s`).
2. **Split matching subtitle lines at the em-dash**: pair `……本就该发枚奖牌——` and `后来他干脆做了……` as two consecutive caption entries so `captions-b*.html` never swaps mid-syllable during the spoken breath.
3. **Asymmetric `cap_internal_pauses`**: keep more headroom on the left of any internal pause (`keep_left=0.18s`, `keep_right=0.08s`, `thresh=0.0035`, `max_pause=0.28s`) with a smooth `20ms` crossfade so quiet breath/vowel tails are never treated as dead silence.
4. **Enforce `[INTER-CLAUSE-CHECK]`**: after `Qwen3-ForcedAligner` aligns the normalized WAV, inspect every pair of consecutive `units` separated by `——`, `。`, `！`, `？`, or `；`:
   - Require `next.startTime - prev.endTime >= 0.16s` at `——` and multi-segment boundaries (`0.12s` floor at inline commas/exclamations), failing fast if violated so zero tail-crunching reaches render.
