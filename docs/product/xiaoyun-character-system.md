# 小云角色与项目配饰系统

## 权威来源

小云的人物设定与可公开复用的基础素材由 [`YunYouJun/yun`](https://github.com/YunYouJun/yun) 维护。Studio 不复制这些二进制资源，只保存来源版本、资产标识和项目派生素材的引用。

- 角色设定：`/Users/yunyou/repos/github.com/YunYouJun/yun/set.md`
- 基础立绘：`/Users/yunyou/repos/github.com/YunYouJun/yun/images/yun-alpha.png`
- 无发卡参考：`/Users/yunyou/repos/github.com/YunYouJun/yun/images/yun-no-hairpin.png`
- 授权：CC BY-NC-SA 4.0；公开使用时遵循来源仓库的署名与非商业约束

## 扁平 Q 版动画资产与 Codex 调整

当前已认可的扁平 Q 版 V2 外观参考和 SVG 已归档至 `YunYouJun/yun/images/chibi/flat-v2`，与角色来源清单、局部 Rig 和试验动作 JSON 一起维护。Studio 的 [小云动作工具](../../packages/xiaoyun-motion/README.md) 读取这些素材，不在已跟踪目录复制角色二进制资源。

作者描述表演意图后，Codex 修改动作 JSON，执行 `pnpm xiaoyun:motion validate` 和 `pnpm xiaoyun:motion build`；`pnpm xiaoyun:motion preview` 提供静态／动态对照、定位和面部特写。微调面板默认折叠，可以保存或下载参数；预览与导出共用同一编译器。

静态外观认可、试验动作与正式成片采用分别保留各自范围。这些控制只覆盖眨眼、静音口型和轻晃跟随，尚无全身骨骼或配音口型对齐；素材归档不改变 Campaign 的采用、审片或发布状态。

## 稳定识别与可变插槽

```text
小云
├─ 稳定识别：银白发、双团子、呆毛、蓝色眼睛、云朵发饰、蓝白服装
├─ 栏目默认发卡：云朵 / 四角创意星星
└─ 项目发卡插槽
   ├─ ak-ui：项目几何标记
   ├─ 愿望补完器：许愿柳
   └─ 后续项目：每期一个最小主题轮廓
```

项目发卡是独立透明图层，不重绘角色主体。每个发卡至少保留：

1. `normal`：普通佩戴状态。
2. `active`：主题被触发时的短暂强调状态。
3. `damaged`：只有叙事需要时才制作的损坏状态。

所有状态使用同一画布、锚点、尺寸与佩戴角度；缩略图尺寸下仍应能认出轮廓。

## 许愿柳项目发卡

参考范围仅限《痴迷》官方 One Wish Willow 宣传物料所表达的通用语义：细长可折物、中央断裂点、许愿后不可逆。不得复制官方包装、文字标识、红黑米白视觉或影视道具的精确造型。

原创设计采用：

- 轮廓：向上微弯的短柳枝，长度接近现有侧边发卡。
- 节点：中央有一道容易在近景读取的浅色裂纹。
- 装饰：末端一片极简嫩叶，裂纹旁一枚四角愿望星。
- 配色：冰蓝金属夹底座、青绿色枝条、白蓝星芒；激活时裂纹短暂转为偏黄绿色。
- 动画：连续拒绝声结束后先静音，裂纹亮起，再出现轻微折断位移；不表现点火，不使用电影原声。

## 资产登记

项目生成的发卡与角色合成图进入项目媒体目录，并在 `.media/manifest.jsonl` 记录：

- 上游角色仓库 URL 与 Git revision
- 基础角色资产路径及哈希
- 发卡 `projectId`、状态和透明图层路径
- 生成或人工修改方式
- 审核状态与最终使用画面

跨项目复用时读取登记记录，不从旧成片或临时目录反向截图。

## 当前概念稿

- 许愿柳发卡三态概念：`.studio/assets/xiaoyun/concepts/wish-willow-hairclip-concept-v1.png`
- SHA-256：`26fd3edb103f63fe64c0f0fda8483f2192c71ac96e0c4128f3abf9a7cc19e1f6`
- 上游角色 revision：`YunYouJun/yun@81b359ca3bc49eb6a0c675d3f789bc727f65436b`
- 状态：仅供设计审核。图片为 RGB 且带烘焙棋盘格，不能作为透明动画图层；批准造型后需重新输出独立透明的 `normal / active / damaged` 资产并登记各自哈希。
