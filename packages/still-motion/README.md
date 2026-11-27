# 2.5D/3D 静止系角色视频工作台（`@yunyoujun/studio-still-motion`）

与 [packages/xiaoyun-motion](../xiaoyun-motion/README.md) 保持一致的本地预览与工程编译边界：**同一套 WebGL2 真 3D 渲染引擎同时驱动原生 PSD 分层与 AI 双向拆层 `rig.json`**，支持穿帮极限姿态体检、实时镜头/光学调参、节拍同步以及 HyperFrames 同源出片。

## 常用命令

```bash
pnpm still:motion validate --rig .studio/videos/xiaoyun-still-motion-v1/assets/overdrive_v4/rig.json
pnpm still:motion preview --rig .studio/videos/xiaoyun-still-motion-v1/assets/overdrive_v4/rig.json --audio .studio/videos/xiaoyun-still-motion-v1/assets/audio/v4-overdrive-10s.wav --port 3034
pnpm still:motion build --rig .studio/videos/xiaoyun-still-motion-v1/assets/overdrive_v4/rig.json --out .studio/still-motion/xiaoyun-v4
pnpm still:motion schema --output .studio/still-motion/director.schema.json
```

## 工作台三大模块

1. **穿帮体检（Rig Inspection）**：在浏览器中实时开关任意图层、切换表情，并拖动 `±12°` 转头与武器角度滑块，出片前一眼确认不断枪、不露底、颈领遮挡正确。
2. **光学与分镜（Director & Optics）**：切换 `mozuya-overdrive`（百舌谷多机位）/ `kinetic-cut`（卡点推拉）/ `dreamy-atelier`（柔焦呼吸）预设，微调 5 深度带 CoC 光圈、Bloom、RGB 色散、桶形畸变、径向模糊、体积扫光、3D 光斑数、折射棱镜与夹心动态排版。
3. **节拍与 JSON（Beats & JSON）**：调整 7 段切镜时间戳并用 SHA-256 冲突检测写回 `director.json`，避免覆盖 Codex 的并行改动；点击 `导出 JSON` 可另存本地配置。
