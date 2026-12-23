# 云龙 · 应愿

在独立的工作目录中解压 gaze-windows-084.zip（SHA-256 为 `9c73cd74a45dbce8ef9b6b81b2ece7ca29e58d6a9d3bb41921f7ef48e63e2f59`）。压缩包已带续渲脚本及 0001–0084 帧，Git 只包含源代码。使用 Blender 5.3.0，保持 Gaze.blend、Silk.vdb、music.m4a、grade.txt、frames 和脚本在同级。请在工作目录执行下列操作。

1. Windows 双击 check.cmd 检查设备，test.cmd 试渲末尾缺失的一帧，windows.cmd 从后向前补齐。可设置 BLENDER 环境变量指定 blender.exe。命令行直接运行 `blender -b Gaze.blend --python-exit-code 1 -P resume.py -- check`，末尾参数可改为 test、resume 或 verify。优先选择 OptiX。不要同时写入同一文件夹。
2. 若 Mac 同时正序渲染，在两台机器之间仅复制已完成且目标缺失的四位数字 PNG。保证工程版本一致。每次恢复会检查 PNG 尺寸、块校验和及文件结尾。用 verify 模式检查全部 216 帧。
3. Windows 双击 verify.cmd 检查并合成，或检查后运行 `node encode.mjs`。需要 Node.js 22、FFmpeg（libx264）和 ffprobe。保留现有同名成片。目标为 1920×1080、24 fps、9 秒、AAC。合成后按 Studio 视频规则验收，不自动发布。

## 重建动画

续渲不需要重建。若修改表演，在单独副本中准备上一版 Crest.blend 和 Silk.vdb，运行 `blender -b Crest.blend --python-exit-code 1 -P gaze.py` 生成 Gaze.blend，再运行 `blender -b Gaze.blend --python-exit-code 1 -P check.py` 输出 collision.json。新工程须用新的帧目录。碰撞检查覆盖整帧的尾部与前胸、四肢和头面，以及非相邻龙身环的自交，未覆盖子帧或羽片之间的接触。
