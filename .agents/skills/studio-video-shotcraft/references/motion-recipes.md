# Studio Video Motion & 3D Recipes (Living Playbook)

A curated, battle-tested library of camera, Three.js WebGL, UI sync, and HyperFrames `0.9.x` patterns distilled from shipped campaigns. Append new proven recipes to the **Evolution Log** after every production cycle.

---

## Recipe 1 — Macro Back-to-Front Flip → Z-Axis Multi-Item Wall Pullback

- **When to use**: Product launch hooks needing an immediate tactile object macro followed by scale/breadth reveal (e.g., 1 hero badge expanding into a 43-badge wall).
- **WebGL Architecture**:
  - Keep **one `WebGLRenderer`** (`preserveDrawingBuffer: true`) and **one `PMREMGenerator` `RoomEnvironment`** across the entire wall to stay well inside browser WebGL context limits.
  - Share `ExtrudeGeometry` and `ShapeGeometry` instances per silhouette (`round`, `shield`, etc.) and share rim `MeshPhysicalMaterial`s by metal tone.
  - Apply LOD textures: `1024px` front + back textures on the hero + 5 immediate focal items; `320px` front-only thumbnail textures on outer wall items.
- **Dark-Studio Jewelry Lighting (Anti-Washout Standard)**:
  - Default bright `toneMappingExposure >= 1.1` + high `environmentIntensity` causes specular glare over gold/amber engraved text at macro distance and washes out pastel enamels at distance.
  - Proven baseline for engraved metal + saturated enamel on a dark navy backdrop (`#070B18`–`#1E293B`):
    - `renderer.toneMappingExposure`: `0.86–0.92` (`0.94` for isolated hero cards)
    - `scene.environmentIntensity`: `0.68–0.78` (`0.84` for isolated hero cards)
    - Raking `DirectionalLight` key: `position(-4.2, 4.6, 2.8)`, `intensity: 1.32` (grazing bevel chamfers instead of blasting flat face normals)
    - `HemisphereLight` fill: `(0xCBD5E1, 0x0F172A, 0.36)`
    - Hero face `envMapIntensity: 0.68`; outer matte enamel `roughness: 0.56–0.58`, `metalness: 0.16–0.18`, `envMapIntensity: 0.62`.
  - Pair opening `camZ = 1.85–1.92` so the full circular bevel clears 1080p edges cleanly before pulling back to `camZ ≈ 10.6–10.8`.

---

## Recipe 2 — Screen-Synced Ambient Lighting Crossfade + Audio Breath Window

- **When to use**: Demonstrating real-time appearance/atmosphere toggles (`晴昼 / 黄昏 / 夜色`, dark/light mode, weather particles) inside an iPhone recording without feeling flat.
- **Execution Pattern**:
  1. Capture screen recordings in **Dark Mode** (`xcrun simctl ui <udid> appearance dark`) whenever backdrop glow or emissive 3D lights carry the mood; Light Mode backgrounds easily wash out subtle HDR lighting shifts.
  2. Probe exact UI tap timestamps via `ffmpeg` contact sheets and drive full-frame CSS ambient sky layers + glowing segmented pill indicators in 1:1 lockstep with both VO alignment units (`findPhraseStart`) and phone taps.
  3. After the trigger phrase (e.g., `轻轻一晃`), open a **1.8s audio breath window** (`bgm` ducked smoothly to `0.045`), fire a physical phone shake impulse (`MK.shake`), accelerate foreground vector snowflakes (`1.5×`), and switch Xiaoyun expression cleanly to `surprised`.

---

## Recipe 3 — Foreground-Recede Multi-Beat Reframing (Anti-Stillness Choreography)

- **When to use**: Multi-point explanations or duo cards lasting `> 5s` where `stillness.mjs` coarse `32×18` grid flags settled layouts (`compShare > 20%` or consecutive holds `> 2s`).
- **Execution Pattern**:
  - Avoid letting all right-hand cards finish animating in the first 3s and sit idle while VO finishes.
  - Stagger beat reveals to actual audio landmarks; when promoting Beat N+1, **recede** completed Beat N cards (`y: -36px`, `scale: 0.90–0.94`, `opacity: 0.66–0.78`) while translating/scaling the new focal card forward (`scale: 1.04`, generous margin from the phone bezel).
  - Combine with continuous camera push/pan (`scale: 1.00 → 1.08`, subtle `translate3d` X-pan) and smooth iPhone `rotateY` sweep (`-9° → +5°`).

---

## Recipe 4 — Synchronized 3D Flip Companion Card

- **When to use**: Showcasing tiny UI elements inside a phone recording (e.g., 3D badge back-face engravings, shared memorial cards, wait-day stamps) that become unreadable at mobile viewing scale.
- **Execution Pattern**:
  - Keep the real iPhone recording on the left as product truth, and mount an isolated `createSeekableBadge` canvas inside the right-hand hero card.
  - Lock its `Math.PI` 180° flip strictly to the spoken anchor (`翻过来`), paired with a synchronized `0 → N` counter tick.

---

## Recipe 5 — Dual-BGM Emotional Crossfade & Zero-Drift `data-hold` Endcard

- **When to use**: Closing an energetic feature walkthrough with brand origin resonance and a clean CTA endcard.
- **Execution Pattern**:
  - Crossfade from upbeat BGM (`fade out 1.0s`) into a warm acoustic/piano BGM (`fade in 1.1s`) on entry to the final trust/reflection act.
  - Animate CTA clouds/cards smoothly during `[ctaStart .. ctaHoldStart]`, then **clamp every dynamic clock** (`effectiveT = Math.min(t, ctaHoldStart)`, zero mouth/bob updates, frozen WebGL & LiquidGlass) so `[ctaHoldStart .. TOTAL_DURATION]` (`~2.3s`) stays 100% static inside `stillness.mjs --reading`.

### 6. Overlapping Scene Transitions & Spatial Anchors (`0.45–0.65s`)
- **Use for**: eliminating jarring 1-frame hard cuts (`stillness.mjs` single-frame cut warnings) between full-screen scenes—especially light-to-dark or energetic-to-warm shifts.
- **How**:
  - Place consecutive scenes on **alternating graphics tracks** (`data-track-index="0"` for odd scenes, `"1"` for even scenes) with ascending `z-index` (`1..N`) so the incoming scene composites cleanly atop the outgoing scene. Keep captions on `data-track-index="2"` (`z-index: 30`).
  - Overlap `data-start` by `ov = 0.50–0.60s` (`sNext = sPrev + prevDur - ov`), and delay incoming voiceover/caption start past the overlap (`voStart >= ov + 0.12s`) so speech never collides across scenes.
  - Wrap `#b0N-cam` inside an outer `#b0N-enter.layer` container (separate from `camEl.style.transform` so GSAP never fights `onUpdate` camera drifts):
    - **Anchored-phone iris bloom** (light/colored feature → dark studio showcase): `clipPath: "circle(0% at <phoneCenterX>px <phoneCenterY>px)" -> "circle(155% at ...)"` + `opacity: 0->1` (`0.55s`, `power2.inOut`) so the new atmosphere blooms from the locked-position device.
    - **Gentle push/glide dissolve**: incoming `#b0N-enter` eases from `opacity: 0, x: 32, scale: 1.03` to `opacity: 1, x: 0, scale: 1` (`0.55s`, `power2.inOut`) while outgoing foreground subtly yields (`x: -24` or reduced flake alpha), synced with BGM crossfade.
  - Ensure trimmed `<video>` sources in outgoing & incoming scenes cover `[0 .. sceneDur]` including overlap tails.

---

## HyperFrames `0.9.x` Engineering Guardrails

1. **No external symlinks inside project root**: HyperFrames' HTTP static server rejects symlinks escaping the composition root during render with HTTP 404 (`sub_timeline_script_failure`). Always copy/materialize real files inside `assets/`.
2. **StaticGuard compliance for custom bundles**: Three.js bundles emit `Math.random()` (`generateUUID`) and `requestAnimationFrame` (`WebGLAnimation`), which fail `0.9.104` `StaticGuard`. Patch bundled scripts deterministically (`mulberry32` PRNG + `rAF` no-op when driven manually by GSAP `onUpdate`).
3. **Hide superseded full-bleed layers**: When cross-dissolving full-screen beats within a single subcomp, pair `opacity: 0` with `visibility: "hidden"` once faded out; leaving hidden opaque cards visible at `opacity: 0` triggers `content_overlap` / `text_occluded` Layout errors.
4. **Type floor & reading pacing**: Keep all reading copy `>= 28–30px` (1080p short side `>= 2.6%`) and concise (`<= 30` words per beat) to clear Craft `text_below_floor` and `line_unread` checks cleanly; tag purely decorative chrome/snowflakes with `data-layout-ignore`.
5. **Exact `<video>` span coverage**: Verify every trimmed `<video>` file duration exceeds its `[data-start .. cut]` window; use pitchless local `setpts` adjustments if VO expands beyond the clip.
6. **Easter Egg Restraint**: Never annotate intentional Easter eggs with explicit spoiler pills/tags (e.g. `"找找彩蛋"`, spotlight popups, or cover hint badges)—pointing directly at an Easter egg ruins the viewer's joy of discovering it themselves.

---

## Evolution Log

| Version / Campaign | Key Additions |
| --- | --- |
| `2026-11-30 · life-ios-beta-2026-11-28 (B-Cut v1 → v2)` | Added initial 5 recipes: Dark-Studio Jewelry Lighting (`toneMappingExposure 0.86`, raking key, matte outer enamel) solving washed-out 3D badges; Dark-Mode screen-synced snowglobe sky crossfades; Foreground-Recede multi-beat reframing for `stillness.mjs`; HyperFrames `0.9.104` StaticGuard + materialized-asset guardrails. |
| `2026-12-01 · life-ios-beta-2026-11-28 (B-Cut v3)` | Added Recipe 6 (overlapping alternating-track crossfades & anchored-phone iris bloom) eliminating hard 1-frame cuts, plus Easter Egg Restraint guardrail (removing spoiler callout pills from video & covers). |
