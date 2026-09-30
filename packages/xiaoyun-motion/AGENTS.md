# 小云动作工具

- 作者主要通过 Codex 调整动作。优先改动作 JSON，随后校验、生成并预览；微调 UI 保持折叠。
- UI 优先显式导入 `@yunlefun/vue/components/*.vue`，使用 `@yunlefun/ui/css` 的 token；现有封装不足时再组合 Reka UI。布局归业务组件，不复制组件皮肤或另造一套基础控件。
- 基础 PNG、认可的 SVG、Rig 和跨项目动作预设位于 `YunYouJun/yun/images/chibi/flat-v2`。Studio 不另存一份已跟踪的角色二进制素材。
- 保持 SVG 外观与原路径几何。调整动作不修改 `asset.sha256`；新画风或新角色版本使用独立资产版本。
- 预览与导出共用编译器；交互时钟只用于预览页，不进入 HyperFrames composition。
- Codex 修改后运行 `pnpm xiaoyun:motion validate` 和 `pnpm xiaoyun:motion build`，预览页面重新载入文件。改变时序时检查眨眼／闭口边界与末尾停顿。
- 不把静音口型描述为音频同步；不把局部面部控制描述为全身骨骼。素材归档和技术检查不改变 Campaign 采用或发布状态。
