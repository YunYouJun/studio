---
name: studio-still-motion
description: Turn layered illustrator PSD/PNG character artwork into 2.5D still-motion ("静止系 / Live2D-lite / AE-style") videos with WebGL2 hair mesh physics, Z-depth parallax, beat-synced camera choreography, post-FX, optional Codex imagegen background plates, and 60fps HyperFrames MP4 rendering. Use when animating static 2D illustrations without distorting the original art; do not use for product UI promos (use studio-video-shotcraft) or Campaign finalization receipts (use studio-campaign-video).
---

# Studio Still Motion

Produce 2.5D still-motion character videos from layered illustrator assets while preserving original lineart, shading, and studio boundaries.

## References & Boundaries

1. Read [the still-motion asset spec](../../../docs/product/still-motion-asset-spec.md) for the required RGBA layer contract, bleed margins, eye/mouth variants, and AI fill rules.
2. Read [the presets & shader reference](./references/presets.md), [the shot-recipes reference deck](./references/shot-recipes.md), and share [the illustrator handoff guide](./references/illustrator-handoff-guide.md) when preparing artwork or tuning camera choreography.
3. When using XiaoYun assets, also read [the creator's video style](../../../DESIGN.md) and [the XiaoYun character system](../../../docs/product/xiaoyun-character-system.md); preserve `YunYouJun/yun` licensing (`CC BY-NC-SA 4.0`) and never modify the canonical PSD/PNGs in place.
4. Keep all working files, extracted PNGs, generated backgrounds, previews, and rendered MP4s inside the git-ignored `.studio/videos/<project-slug>/` or `.studio/still-motion/` directory. Never commit binary media or temporary render caches to Git.
5. **Final-only Google Drive archive & draft pruning**: When archiving renders to Google Drive (`YunYouJun-Videos/<project>/<YYYY-MM-campaign-slug>/04-renders/`), upload only verified final keepers alongside `renders/MANIFEST.json` (recording SHA-256 and `driveFileId`); prune superseded draft MP4s locally instead of syncing throwaway takes.
6. For Campaign-bound finalization or receipts, hand verified outputs back to `$studio-campaign-video`; do not approve or publish from this Skill.

## Workflow

### 1. Prepare Layered Character Assets

- **Illustrator-delivered PNGs (preferred)**: verify every PNG shares identical canvas dimensions and origin, has true alpha transparency (no baked checkerboard or solid background), and includes at least `hair_back`, `torso`, `head_base`, `eyes_sclera`, `eyes_pupils`, `eyes_lashes`, `eyes_closed`, `mouth_*`, and `hair_front_*`.
- **PSD source**: run the bundled extractor without modifying the source PSD:

```bash
uv run --with psd-tools --with pillow python3 .agents/skills/studio-still-motion/scripts/extract-psd.py \
  --psd /path/to/character.psd \
  --out .studio/videos/<project-slug> \
  --viewport 0,140,1792,2490 \
  --width 1200
```

- Always inspect `proof/reassembled_check.png` and `proof/blink_check.png` visually before proceeding to catch clipping-mask leaks, solid background leakage, or misaligned closed-eye creases.

### 2. Optional Codex `imagegen` Background or Occlusion Fill

- When only character layers exist, invoke Codex's built-in `imagegen` (`image_gen`) tool to generate matching portrait/landscape **atmosphere-only background plates** (`NO characters, NO people, NO text, NO watermark`, open center composition).
- Never repaint or replace the illustrator's approved character face or lineart with AI output. Visually inspect every generated plate before placing it in `assets/bg/`.

### 3. Build Hierarchical Rig (`rig.json`) & True 3D Optics

Never apply a global UV sine warp (`uWind`) across a single flat character image—that turns stiff props, collars, and jackets into jelly. Always enforce **rigid vs. soft separation** and **real 3D perspective**:

- **Bone tree decoupled from `renderOrder`**: Parent `hair_back` to `head` so back hair follows head rotation, while keeping its `renderOrder` behind `torso`.
- **Rigid parts (`torso`, `arm_*`, `staff_hand`, `head_base`)**: Pure affine pivot transforms only (`0%` mesh warp; straight weapons stay straight on every frame).
- **Soft parts only (`hair_back`, `hair_front_*`, `ahoge`, `ribbon`)**: Root-pinned damped spring chains integrated deterministically from `t = 0` (`dt = 1/60`).
- **True 3D PerspectiveCamera + 5-band CoC DoF**: Place `bg_far (-2000)`, `bg_mid (-900)`, `typo_3d (-360)`, `char (0)`, and `fg_glass (+360)` with rest-pose scale compensation `scale = (D - z_i) / D`, render in 5 premultiplied-alpha bands, apply thin-lens CoC Gaussian blur + rack focus, and overlay Mozuya-style foreground glass refraction prisms and alpha-offset rim lighting.
- **Full-AI Peeling + Rig QA Gate (when no PSD exists)**:
  - **Bidirectional completion**: Prefer forward layered generation (clean character + standalone full weapon), or use Codex `imagegen` to isolate BOTH `peel_no_staff` -> `torso_only` -> `hair_back` AND a single unbroken `peel_staff_complete` + isolated `peel_hand_only`. Never slice a crossing weapon into disconnected halves; place `staff_complete` behind `torso_neck_occluder`/`head` and parent both `staff_complete` and `hand_grip` to `staff`.
  - **Weapon-free head extraction**: Always extract `head_*` and `ahoge` strictly from `peel_no_staff` (never directly from the raw armed illustration) so zero weapon fragments stick behind the ears.
  - **Automated Rig QA Gate (mandatory before rendering)**: Run the reusable validator on any PSD or AI rig before rendering 60fps MP4s:

```bash
uv run --with pillow --with numpy --with scipy python3 .agents/skills/studio-still-motion/scripts/qa-rig.py \
  --rig /path/to/rig.json \
  --out .studio/still-motion/qa-proof \
  --prop-layer staff_complete \
  --single-cc hand_grip \
  --head-layers head_cool,head_overdrive
```

    Inspect `<out>/layers_grid.png`, `<out>/reassembled.png`, and `<out>/extreme_pose.png` visually to confirm zero broken weapons, zero hair fragments around gripping hands, and clean neck/ear occlusion.
- **Workbench Tuning & Build (`@yunyoujun/studio-still-motion`)**: Validate assets, open the local WebGL2 workbench (`http://127.0.0.1:3034` with live ±12° joint stress test and CoC/director sliders), and compile the HyperFrames composition via:

```bash
pnpm still:motion validate --rig /path/to/rig.json
pnpm still:motion preview --rig /path/to/rig.json --audio /path/to/audio.wav
pnpm still:motion build --rig /path/to/rig.json --out .studio/still-motion/<project-slug>
```
- **v4 Multi-Shot Director Choreography (`engine-v4.js`)**: Break monotony across a 10s PV using beat-locked multi-shot framing (eye macro -> Dutch-angle prop reveal -> pre-drop pullback + 4-frame manga impact flash -> Drop overshoot slam + sandwich typography -> true 3D orbit -> Vertigo Dolly Zoom -> hero settle), `snapOvershoot` speed-graph curves, 3D flying sparks/bokeh, whip transition wipe bars, radial zoom blur, barrel pulses, and volumetric light sweeps.
- **Audio & Render**: Provide or generate stereo BGM/SFX matching structural drop cues, mux with `ffmpeg` (`-c:v copy -c:a aac -b:a 192k -ar 48000 -ac 2`), and render at 60fps via HyperFrames (`{ alpha: false, preserveDrawingBuffer: true, premultipliedAlpha: true }`).

### 4. Mandatory Verification Before Handoff

1. Probe stream metadata (`ffprobe`: resolution, `60/1` fps, duration, `h264`/`yuv420p`, audio `aac`/`48000 Hz`/`stereo` when included).
2. Full decode check: `ffmpeg -v error -i <mp4> -f null -`.
3. Run `pnpm video:stillness --video <mp4> --out <proof-dir>` to confirm zero frozen stretches or unintended single-frame cuts.
4. Extract representative frames across wide, transition, close-up/expression, and blink timestamps and inspect them visually to confirm highlight preservation (no blown-out whites), edge coverage, and clean alpha edges.
