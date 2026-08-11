# 真人录制 Take 工作流

这个目录提供 `process-recording-take` 的本地执行入口。它处理本地录音或录屏，保留不可变原件，生成派生文件、技术指标、处理回执和 Drive 上传交接清单；它不持有 COS 密钥、不代理媒体字节，也不发布内容。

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

按 `uploadHandoff.items` 逐一调用 Drive 的 `createUpload -> COS 直传 -> completeUpload`，并核对 Drive 返回的权威 SHA-256 与清单完全一致。当前 Studio 仓库不暴露可安全复用的生产直传接口，因此这里有意停在交接清单，不把长期 COS 密钥塞进 Studio。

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
