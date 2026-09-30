# 小云动作预览

Codex 修改动作 JSON，作者观看预览，需要时才微调。角色主素材与动作预设由 `YunYouJun/yun` 维护，工具留在 Studio；生成的工程在忽略目录 `.studio/xiaoyun-motion`。

## 使用

在 Studio 根目录执行（默认使用同级 `../yun` 仓库）：

```bash
pnpm xiaoyun:motion validate
pnpm xiaoyun:motion preview
pnpm xiaoyun:motion build
```

预览地址为 `http://127.0.0.1:3033`。Codex 改文件后，点击「重新载入文件」；页面的「微调动作」可以调整幅度、速度、曲线，保存回当前动作文件；「动作 JSON」可下载另存。保存会检测文件哈希冲突，避免覆盖打开页面后发生的改动。

预览界面使用 Vue 与 [YunLeFun/design](https://github.com/YunLeFun/design)：显式导入 `@yunlefun/vue@0.3.0` 的按钮、卡片、徽标、Reka UI 滑块／开关／选择器／折叠面板，加载 `@yunlefun/ui@0.0.4` 的设计 token。默认折叠微调和 JSON，文件重新载入、预览及保存保持直接可达。启动预览时在内存中构建当前 UI，不需要另启前端开发服务；`pnpm --filter @yunyoujun/studio-xiaoyun-motion build` 可单独检查界面构建。

滑块沿用 `YlfSlider` 的样式，局部组合 Reka parts 给滑块柄传入可访问名称；当前发布版尚无该属性接口。数字输入和 JSON 文本域使用原生控件与共享 token，设计库提供对应封装后可替换。

素材仓库或动作文件不在默认位置时，显式指定：

```bash
pnpm xiaoyun:motion preview --assets ../yun/images/chibi/flat-v2 --config ../yun/images/chibi/flat-v2/motions/face-v2.json --port 3033
pnpm xiaoyun:motion schema --output .studio/xiaoyun-motion.schema.json
```

所有相对路径均以 Studio 根目录为基准。`schema --output` 直接写入 JSON 文件，避免包管理器日志混入 Schema。

`build` 生成同一配置的 HyperFrames 工程，默认画布 1920×1080。播放的末尾停顿按配置时长保留；预览半速只影响观看，动作 `speed` 会改变导出时长。导出视频使用既有 HyperFrames 制作与检查流程。

## 给 Codex 的调整接口

例如：「晃动幅度减半，第二次眨眼晚一点，讲话中间多停顿」。修改 JSON 后依次执行 `validate`、`build`，重新载入预览；对改变的动作段和首尾状态作检查。

| 参数 | 用途 |
| --- | --- |
| `intent` | 记录这次表演意图，不作为自动执行的提示词 |
| `speed` | 整段动作速度，时间和末尾停顿一起缩放 |
| `sway.intensity`、`hair.intensity` | 晃动、头发跟随幅度 |
| 各通道 `enabled` | 启用或关闭对应动作 |
| 各通道 `ease` | 选择 Sine、Power 或 Expo 等支持的曲线 |
| `sway.poses`、`hair.stops` | 主动作与跟随的关键帧 |
| `blink.times`、`close/hold/open` | 眨眼时间与快合慢开的节奏 |
| `mouth.windows/stops/closed` | 说话段、口型变化与闭口停顿 |

时间单位为秒，位置使用原角色 1144×1375 的坐标。关键帧按起始时间排序，不得重叠或超出 `duration`；嘴部动作必须位于说话段内。JSON Schema 描述字段与范围，跨字段时序关系由 `validate` 检查。`asset.sha256` 固定当前已认可 SVG，不随动作调整改变。

保留 PNG 外观参考、SVG 主文件的哈希与绘制顺序。编译时给路径添加 ID，通过 `<use>` 复用眼睛和嘴巴，避免重复嵌入几何；未做精度舍入、重描或减面。Rig 描述局部面部控制与头发位移场，尚无全身骨骼。口型仍是静音节奏，`audioAlignment` 固定为 `false`。

网页预览与导出共用 `buildComposition`，交互控件不进入成片。服务器仅监听本机，保存目标固定为启动时指定的动作文件。当前素材按 `yun` 的 CC BY-NC-SA 4.0 说明复用；GSAP 3.14.2 来自工作区依赖，生成工程保留运行库头部声明及 README。
