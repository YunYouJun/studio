"""Manifest and SRT subtitle exporters compatible with HyperFrames / Remotion / NLEs."""

from __future__ import annotations

import json
from pathlib import Path
import time
from typing import Any


def build_manifest(
    *,
    clips: list[dict[str, Any]],
    version: int,
    tempo: float,
    aligner_model: str,
    lip_sync_fps: int,
    ref_audio: str = "",
    backend: str = "breeze-mlx",
) -> dict[str, Any]:
    """Assemble the canonical voice-manifest.json payload."""
    total_voice = round(sum(float(c["duration"]) for c in clips), 3)
    avg_rate = (
        round(
            sum(float(c.get("charPerSec", 4.8)) * float(c["duration"]) for c in clips) / max(1.0, total_voice),
            2,
        )
        if clips
        else 0.0
    )
    return {
        "generatedAt": time.strftime("%Y-%m-%dT%H:%M:%S%z"),
        "version": version,
        "backend": backend,
        "tempo": tempo,
        "alignerModel": aligner_model,
        "lipSyncFps": lip_sync_fps,
        "refAudio": ref_audio,
        "totalVoiceDuration": total_voice,
        "avgCharsPerSec": avg_rate,
        "clips": clips,
    }


def write_manifest(manifest: dict[str, Any], manifest_path: Path) -> Path:
    manifest_path.parent.mkdir(parents=True, exist_ok=True)
    manifest_path.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    return manifest_path


def format_srt_timestamp(seconds: float) -> str:
    """Format non-negative seconds as HH:MM:SS,mmm for SubRip (.srt)."""
    total_ms = max(0, int(round(seconds * 1000)))
    ms = total_ms % 1000
    total_sec = total_ms // 1000
    sec = total_sec % 60
    total_min = total_sec // 60
    minutes = total_min % 60
    hours = total_min // 60
    return f"{hours:02d}:{minutes:02d}:{sec:02d},{ms:03d}"


def export_srt(
    clips: list[dict[str, Any]],
    srt_path: Path,
    clip_gap: float = 0.0,
) -> Path:
    """Export sequential SRT subtitles across all clips."""
    srt_path.parent.mkdir(parents=True, exist_ok=True)
    lines: list[str] = []
    cue_idx = 1
    offset = 0.0

    for clip in clips:
        cues = clip.get("captionCues") or []
        for cue in cues:
            st = offset + float(cue["startOffset"])
            et = offset + float(cue["endOffset"])
            text = str(cue["text"]).strip()
            if not text:
                continue
            lines.append(str(cue_idx))
            lines.append(f"{format_srt_timestamp(st)} --> {format_srt_timestamp(et)}")
            lines.append(text)
            lines.append("")
            cue_idx += 1
        offset += float(clip.get("duration", 0.0)) + clip_gap

    srt_path.write_text("\n".join(lines), encoding="utf-8")
    return srt_path
