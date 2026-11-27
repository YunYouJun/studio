# Still-Motion Presets, Rig Contract & WebGL2 Shader Reference

## 1. Director Presets (`director.json` + `still-motion-rig/v2`)

The unified `engine.ts` (`@yunyoujun/studio-still-motion`) drives both **native PSD multi-layer rigs** and **bidirectional AI peeled rigs** from a single `rig.json` + `director.json` pair.

| Parameter | `mozuya-overdrive`（百舌谷光学多机位流） | `kinetic-cut`（强卡点推拉 · 聒噪风） | `dreamy-atelier`（柔焦呼吸 · 新建图层风） | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `bpm` | `136` | `128` | `112` | Syncs kick recoil & cut timestamps |
| `aperture` | `11.5` | `9.8` | `12.6` | Thin-lens CoC blur radius across the 5 depth bands |
| `bloom` | `0.17` | `0.15` | `0.13` | Highlight-safe bloom (`smoothstep(0.72, 0.97, luma)`) |
| `chromatic` | `0.0016` | `0.0022` | `0.0009` | Radial RGB split baseline (spikes on transition snaps) |
| `barrelGain` | `1.0` | `0.85` | `0.15` | Lens barrel/pincushion warp on drop impacts |
| `radialBlurGain` | `1.0` | `0.80` | `0.0` | 8-tap radial zoom blur on whip transitions & drops |
| `lightSweepGain` | `0.68` | `0.40` | `0.15` | Diagonal volumetric stage sweep + rim lighting |
| `impactEnabled` | `true` | `true` | `false` | 4-frame manga B&W/accent impact cue before drops |
| `sparkCount` | `44` | `28` | `18` | Deterministic 3D Z-flying glow/bokeh particles (`-1100..+460`) |

## 2. True 3D 5-Band Depth Layout & Scale Compensation

Instead of pseudo-2D zoom (`1 + z * k`), place layers in a true `mat4` `PerspectiveCamera` stage (`BASE_FOV = 36°`, `D0 = (H / 2) / tan(fov / 2)` ≈ `2216.3` at `1080×1440`) and compensate each band so its rest pose keeps exact 1:1 framing:

$$\text{scale}_i = \frac{D_0 - z_i}{D_0}$$

| Band | Z Depth (`z_i`) | Contents | CoC Behaviour |
| :--- | :--- | :--- | :--- |
| Band 0 | `-2000` | `bg_far` (opaque horizon / sky, oversized `>= 1.32×` cover) | Soft cinematic bokeh when focused on character |
| Band 1 | `-900` | `bg_mid` (transparent foreground/mid architectural frame) + far 3D sparks (`-1100..-450`) | Tears dramatically away during 3D orbit & Dolly Zoom |
| Band 2 | `-380` | `typoBack` kinetic hero display text (`OVERDRIVE` / `NEW LAYER`) | Sharp on Shot 1/intro rack-focus, soft when focused on face |
| Band 3 | `0` (`zOffset` per part) | Hierarchical character rig (`hair_back -> torso -> staff_complete -> torso_neck_occluder -> head -> hand_grip -> ahoge`) + Alpha-Offset Dual Rim Light | Razor-sharp focus target during main shots |
| Band 4 | `+195 .. +460` | `typoFront` HUD bar (`+195`), foreground bokeh embers (`+120..+460`), 5-frame whip wipe bar (`+340`), `fg_shards` (`+360`), and 3D glass refraction prisms refracting `compRT` | Lush shallow-DoF foreground bokeh + chromatic prism refraction |

## 3. Rigid-vs-Soft Separation & Crossing-Prop Occlusion

- **Rigid (`0%` mesh warp)**: `torso_jacket`, `torso_neck_occluder`, `arm_*`, `staff_complete`, `hand_grip`, `head_*`, `eyes_*`, `mouth_*` use pure `mat4` affine pivot transforms only. Straight weapons remain mathematically straight on every frame.
- **Soft (`softChain` root-pinned springs)**: Only `hair_back`, `hair_front_*`, `ribbon_tie`, and `ahoge` deform via deterministic fixed-`dt` (`1/60s`) damped spring chains integrated from `t = 0`.
- **Decoupled Tree vs `renderOrder`**:
  - `hair_back`: `parent: "head"`, `renderOrder: 10` (follows head yaw/tilt with lag, renders behind torso).
  - `staff_complete`: `parent: "staff"`, `renderOrder: 25` (passes in front of `torso_jacket` lower sleeve cuff).
  - `torso_neck_occluder`: `parent: "torso"`, `renderOrder: 28` (holds stationary neck/collar in front of `staff_complete`).
  - `hand_grip`: `parent: "staff"`, `renderOrder: 35`, matching `kParallax: 0.35` with `staff_complete` so fingers never drift off the shaft.

## 4. WebGL2 & Motion Pitfalls to Avoid

1. **WebGL Feedback Loops (`GL_INVALID_OPERATION`)**: Always unbind all active texture units (`unbindTextureUnits()`) before binding a new framebuffer or drawing post passes that read from an earlier render target.
2. **Dark/Bright Halos on CoC Blur**: Upload RGBA PNGs with `UNPACK_PREMULTIPLY_ALPHA_WEBGL = true`, draw with `gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)`, and run separable 9-tap Gaussian CoC passes in **premultiplied RGBA space**.
3. **White Blowout on Anime Skin/Hair**: Gate bloom above `luma > 0.72` and apply highlight rolloff: `base + bloom * (1.0 - base * 0.82)`.
4. **1-Frame Flash Rejection (`pnpm video:stillness`)**: Ramp impact flashes (`uImpact`) and whip wipe bars across **4–5 frames (`~0.065s–0.13s`)** with smooth `sin(p * PI)` envelopes so dramatic punches pass `一帧换场 0 处`.

## 5. After Effects `.jsx` Handoff Mapping

When handing off a verified `rig.json` to After Effects:
- Build a 3D Composition (`layer.threeDLayer = true`) and mirror `rig.layers` sorted by `renderOrder`, placing `bg_far` (`z = +2000` in AE's negated camera axis), `bg_mid` (`+900`), `typoBack` (`+380`), character (`0`), and `fg_glass` (`-360`) with matching `[100 * (D0 - z)/D0, ...]` scale compensation.
- Parent AE Nulls by `layer.parent` (`torso -> staff -> head`), set `[pivotX * width, pivotY * height]` anchor points from `rig.pivots`, and apply Puppet Pin / `CC Bend It` ONLY on layers with `softChain`.
