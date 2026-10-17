# 真人录制 Take 工作流

这个目录提供 `process-recording-take` 的本地执行入口。它处理本地录音或录屏，保留不可变原件，生成派生文件、技术指标、处理回执和 Drive 上传交接清单；它不持有 COS 密钥、不代理媒体字节，也不发布内容。

## 在 Studio 开始录音

运行 `pnpm studio -- --recording`，或进入「创作 → 录音工作台」选稿。页面区分制作稿、本地草稿与飞书试读导出；先核对当前文字和角色，再点击「连接麦克风」选择设备。可以刷新设备、快捷选择已识别的 iPhone，以及「断开麦克风」释放输入。手机的连续互通开关仍需在 iPhone 设置里操作，网页只控制浏览器使用哪支麦克风。

默认「提词与录音联动」，倒计时后同时开始；暂停/继续联动，读完留 3 秒安静再点「结束录音」。录制期间锁定段落，每遍自动记录段名、遍数与开始时的稿件版本。先点「试录 20 秒」，自动结束后播放并确认声音清楚，再点「开始正式录音」逐段录两遍。试录独立标记与编号，不占正式遍数；正式录音没有 20 秒限制。录前检查只在本次会话有效，换稿件、角色或麦克风会重新要求试听确认；它是辅助提醒，不阻止直接录音，也不代表稿件审批。完整步骤和排错见[录音流程](../../docs/product/recording-workflow.md)。

录音中按片段持续缓存，结束后保存完整 Take；刷新时可恢复中断录音，但最后尚未保存的声音和不完整音频容器不能保证恢复，恢复片段须先试听。每遍仍应下载音频及来源记录。已配置 Drive 的正式 Campaign 提词页支持「归档到本期」，直接上传并核对录制时的来源版本；旧稿录音不会改绑为新稿。独立飞书试读与本地草稿仍先下载、核对采用版本后交接。

录制前，在 Campaign 卡片点「真人提词」，或打开 `/campaigns/<campaignId>?tab=recording-script`。页面从当前版本 `script.md` 中提取 `### 镜头名 / 作者` 的正文，支持调整字号、复制纯口播与展开完整发音备注；不复制维护第二份稿件，也不将预览视为审批。没有明确作者标记时显示提示，不擅自把整份脚本当作真人口播。

本地稿尚未同步到 Campaign 时，可在 `pnpm studio` 启动的本地工作台打开 `/recordings/<campaignId>`：只读预览所连接 Git 工作区中的 `script.md`，明确标记为本地草稿。该入口仅限已认证的本机开发模式，不创建控制记录、不提交 Git、不改变审批。修改文案后点击「重新读取本地文案」；正式制作前仍需对齐 Campaign 版本。此本地启动模式不提供生产 Drive 上传凭据，录音归档须回到已配置 Drive 的工作台。

## 使用 iPhone 语音备忘录

1. 用「语音备忘录」在安静房间录制。手机距嘴约 15–20 cm、略偏侧，首尾各留 3 秒安静，分两遍录。
2. 将录音命名为 `ak-ui-开场-take01` / `ak-ui-开场-take02`，分享 → AirDrop → Mac。保留原始 M4A，不通过聊天软件转成语音消息，不预先裁剪、降噪。
3. 打开 Studio → 本期 Campaign →「录制」→ 选择文件 → 本地试听 →「上传原件并关联本期」。当前单文件限制小于 128 MiB，浏览器必须能读取音频时长。
4. 导入后状态为 `captured`，不是技术就绪。上传走现有 Drive / COS 短期授权，校验 SHA-256；Campaign 只记录资产 ID 与哈希。若关联失败，留在当前页面重试，已上传的素材不会再次上传；离开页面前记下显示的素材 ID。
5. 在本期 Codex 工作区请求：`处理录音 <takeId>，保留原件，返回技术检查与处理回执；不要自动选用或发布`。处理端从 Drive 获取该原件、核验哈希，复用同一个 takeId 和 original assetId，按下文完成处理与回执导入。不要将同一个原件重复上传。
6. 回到「录制」对比原始 / 处理后声音；技术就绪后人工选用，再合成待审视频。

技术处理仍由本地 recipe / Codex 执行，文件上传本身不会自动启动处理或生成成片。真人录音的表现力由人工试听确认；技术就绪仅表示技术检查完成。

## 处理档位

| profile | 输入 | 输出与用途 |
| --- | --- | --- |
| `narration-clean` | 旁白音频 | 轻度高通与频谱降噪、两遍 EBU R128 标准化，输出 48 kHz 单声道 24-bit WAV |
| `camera-clean` | 带音轨的真人视频 | 同样处理声音，并生成 H.264/AAC 剪辑代理 |
| `screen-proxy` | 网站录屏 | 生成 H.264/AAC 剪辑代理，不擅自改变录屏声音 |
| `inspect-only` | 与角色匹配的音频或视频 | 只探测、测量和登记原件 |

默认响度目标是 `-16 LUFS / -1.5 dBTP`，适合作为旁白编辑素材；最终与音乐、音效合成后的投稿成片仍应再做一次平台级响度检查。`trim` 只接受明确的开始和结束时间，不自动删除静音，避免破坏真人停顿和语气。

## 1. 预检与处理

复制并修改 `example-request.json`。`input` 相对于请求文件解析。

```bash
pnpm recording:process -- \
  --request scripts/recordings/example-request.json \
  --dry-run

pnpm recording:process -- \
  --request scripts/recordings/example-request.json \
  --out-dir .studio/recordings/ak-ui-narration-01 \
  --meta .studio/recordings/ak-ui-narration-01/meta.json
```

处理器拒绝覆盖既有输出。原件始终保持原路径和原字节，派生件只写入 `--out-dir`。元数据中的 `uploadHandoff.items` 给出每个文件的绝对路径、MIME、大小和本地 SHA-256。

设置 `"transcribe": true` 会调用固定版本的 HyperFrames 和本地 Whisper `small` 模型，生成 SRT 并加入上传清单。ASR 结果必须人工核对专有名词、代码词、标点和时间轴。首次执行可能下载模型；没有转写需求时保持 `false`。

## 2. 通过 Drive 上传

按 `uploadHandoff.items` 逐一调用 Drive 的 `createUpload -> COS 直传 -> completeUpload`，并核对 Drive 返回的权威 SHA-256 与清单完全一致。Studio 浏览器入口已通过 `/api/drive/uploads` 和 `/api/drive/uploads/:uploadId/complete` 使用短期授权直传；本地处理脚本仍只生成交接清单，不读取或保存长期 COS 密钥。若原件已从录制页面导入，核验后复用其 assetId，只上传新派生件。

至少上传 `original`；存在 `processed` 或 `transcript` 时也必须分别上传。不要把短时签名 URL、Bucket 或 ObjectKey 写进 Campaign。

## 3. 生成 Studio 导入负载

```bash
pnpm recording:receipt -- \
  --meta .studio/recordings/ak-ui-narration-01/meta.json \
  --original-asset-id DRIVE_ORIGINAL_ASSET_ID \
  --processed-asset-id DRIVE_PROCESSED_ASSET_ID \
  --output .studio/recordings/ak-ui-narration-01/import.json
```

如果生成了字幕，再传入 `--transcript-ref DRIVE_TRANSCRIPT_REFERENCE`。输出文件已经是接口所需的 `{ expectedRevision, receipt }`：

```text
POST /api/campaigns/:campaignId/recordings/import
```

导入只登记候选 Take。用户仍需在 Studio 中试听、显式选中，再交给 HyperFrames/Remotion 与录屏、字幕、音乐合成；选中和导入都不会触发发布。
