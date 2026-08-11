# Voiceover provider adapter

This adapter generates reviewable AI voiceover outside the Studio web server. Provider audio is written only under the ignored `.studio` workspace, then uploaded through Drive/COS. Studio imports the resulting immutable Drive reference and generation receipt; it never stores a provider key or media bytes.

## Provider choice

- `minimax` is the default for Mandarin creator narration. The adapter uses `speech-2.8-hd` and returns exact duration for each supplied segment.
- `elevenlabs` is the high-fidelity option for an authorized cloned voice. Its timing endpoint returns character alignment, which the adapter converts to Chinese characters and Latin word tokens.
- Kokoro remains suitable for offline draft listening, but is not part of this production receipt because it does not provide the same hosted provider audit trail.

The first production pass should use a preset voice. Clone only your own voice, or a voice whose speaker has explicitly authorized this project. A cloned request must include a private `consentRef`; raw samples belong in Drive and must not enter this repository.

## Generate

Copy `example-request.json` into the ignored project workspace and replace the Campaign ID, revision and voice ID. Then set exactly the provider key needed for the request:

```bash
export MINIMAX_API_KEY=...
pnpm voiceover:generate \
  --request .studio/videos/xiaoyun-dream-workshop-01-ak-ui/voiceover-request.json \
  --out .studio/videos/xiaoyun-dream-workshop-01-ak-ui/audio/production/audio_meta.json
```

Use `--dry-run` to validate the request without a provider call. The normal command writes individual MP3 segments, one `narration.wav` timeline and `audio_meta.json`. `ffmpeg` is required only for assembling that timeline.

For ElevenLabs, set `ELEVENLABS_API_KEY` and use `provider: "elevenlabs"`. The provider-specific base URLs can be overridden with `MINIMAX_BASE_URL` or `ELEVENLABS_BASE_URL` for an approved first-party endpoint; do not point them at an untrusted proxy.

## Import after Drive upload

Upload `narration.wav` and `audio_meta.json` to the Campaign's private Drive/COS path. Use the stable Drive asset ID and authoritative SHA-256 to build the Studio payload:

```bash
node scripts/voiceover/build-receipt.mjs \
  --meta .studio/videos/xiaoyun-dream-workshop-01-ak-ui/audio/production/audio_meta.json \
  --asset-id drive_asset_id \
  --sha256 64_hex_characters \
  --label "小云梦工坊 #01 正式旁白" \
  --output .studio/videos/xiaoyun-dream-workshop-01-ak-ui/audio/production/studio-receipt.json
```

Send the JSON as `{ "expectedRevision": 3, "receipt": ... }` to:

```text
POST /api/campaigns/:campaignId/voiceovers/import
```

The import binds the audio asset, provider/model/voice/speed, timing data, provider receipt digest and optional consent receipt to the Campaign. It stops at human review and does not approve or render a video.
