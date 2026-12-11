"""Declarative voiceover script schema, loader, and static validation."""

from __future__ import annotations

from dataclasses import dataclass, field
import json
import os
from pathlib import Path
import re
from typing import Any

from .gates import check_unsupported_tags, find_tag_aware_substring, has_spoken_narration

_ENV_VAR_RE = re.compile(r"\$\{([A-Za-z_][A-Za-z0-9_]*)\}")


@dataclass
class ValidationError:
    clip_id: str | None
    field: str
    message: str

    def __str__(self) -> str:
        prefix = f"{self.clip_id}." if self.clip_id else ""
        return f"{prefix}{self.field}: {self.message}"


@dataclass
class ModelsConfig:
    tts_model: str = ""
    align_model: str = ""
    ref_audio: str = ""
    ref_text: str = ""
    require_ref_audio: bool = False
    offline: bool = True
    language: str = "Chinese"


@dataclass
class PauseConfig:
    thresh: float = 0.0035
    max_pause: float = 0.28
    keep_left: float = 0.18
    keep_right: float = 0.08
    xfade_sec: float = 0.020
    default_segment_gap: float = 0.26
    tail_pad_sec: float = 0.22


@dataclass
class AudioConfig:
    tempo: float = 1.06
    sample_rate: int = 48000
    highpass_hz: int = 85
    eq_warm_freq: int = 280
    eq_warm_gain: float = 1.2
    eq_deess_freq: int = 4800
    eq_deess_gain: float = -1.5
    target_lufs: float = -16.0
    true_peak: float = -1.5
    lra: float = 8.0
    lip_sync_fps: int = 30


@dataclass
class GateConfig:
    min_tail_margin: float = 0.16
    min_emdash_gap: float = 0.16
    min_punct_gap: float = 0.12
    max_tail_rms: float = 0.025
    max_tokens: int = 700
    min_cps: float | None = None
    max_cps: float | None = None
    allowed_tags: list[str] = field(default_factory=list)


@dataclass
class TTSParams:
    cfg_scale: float = 3.8
    temperature: float = 0.78
    top_p: float = 0.92
    top_k: int = 40
    base_seed: int = 45
    max_tokens: int = 700


@dataclass
class SegmentSpec:
    tts_text: str
    instruct: str | None = None
    seeds: list[int] | None = None


@dataclass
class ClipSpec:
    id: str
    scene: str
    tts_text: str
    display_text: str
    segments: list[SegmentSpec]
    segment_gaps: list[float]
    has_explicit_segment_gaps: bool
    caption_pairs: list[tuple[str, str]]
    preset: str | None
    instruct: str
    seeds: list[int]
    tempo: float | None = None
    min_dur: float | None = None
    max_dur: float | None = None


@dataclass
class ProjectSpec:
    version: int
    base_dir: Path
    out_dir: Path
    raw_dir: Path
    manifest_path: Path
    srt_path: Path
    models: ModelsConfig
    tts_params: TTSParams
    pause: PauseConfig
    audio: AudioConfig
    gates: GateConfig
    voice_anchor: str
    presets: dict[str, str] = field(default_factory=dict)
    forbidden_terms: list[str] = field(default_factory=list)
    clips: list[ClipSpec] = field(default_factory=list)


def _expand_env(value: str) -> str:
    return _ENV_VAR_RE.sub(lambda m: os.environ.get(m.group(1), ""), value)


def _resolve_path_or_env(
    raw_value: Any,
    env_key: str,
    base_dir: Path,
    default_path: Path | None = None,
) -> str:
    val = str(raw_value or "").strip()
    if val:
        val = _expand_env(val).strip()
    if not val:
        val = os.environ.get(env_key, "").strip()
    if not val and default_path is not None:
        return str(default_path)
    if not val:
        return ""
    expanded = os.path.expanduser(val)
    p = Path(expanded)
    if not p.is_absolute():
        candidate = (base_dir / p).resolve()
        if candidate.exists():
            return str(candidate)
    return str(p)


def _resolve_text_or_env(raw_value: Any, env_key: str, default_value: str = "") -> str:
    val = str(raw_value or "").strip()
    if val:
        val = _expand_env(val).strip()
    if not val:
        val = os.environ.get(env_key, "").strip()
    return val or default_value


def _load_raw_mapping(spec_path: Path) -> dict[str, Any]:
    text = spec_path.read_text(encoding="utf-8")
    suffix = spec_path.suffix.lower()
    if suffix in (".yaml", ".yml"):
        try:
            import yaml  # type: ignore[import-not-found]
        except ImportError as exc:
            raise RuntimeError(
                "Reading YAML specs requires PyYAML (`pip install pyyaml` or `studio-voiceover[yaml]`), "
                "or use a .json spec file."
            ) from exc
        data = yaml.safe_load(text)
    else:
        data = json.loads(text)
    if not isinstance(data, dict):
        raise ValueError(f"Spec root must be a JSON/YAML object: {spec_path}")
    return data


def _resolve_instruct(
    voice_anchor: str,
    presets: dict[str, str],
    preset_name: str | None,
    clip_instruct: str,
) -> str:
    parts: list[str] = []
    if voice_anchor:
        parts.append(voice_anchor.strip())
    if preset_name and preset_name in presets:
        parts.append(presets[preset_name].strip())
    if clip_instruct:
        parts.append(clip_instruct.strip())
    return "".join(parts)


def load_project_spec(spec_path: Path) -> ProjectSpec:
    """Load and normalize a declarative voiceover project spec."""
    resolved_spec = spec_path.resolve()
    base_dir = resolved_spec.parent
    raw = _load_raw_mapping(resolved_spec)

    breeze_home = Path.home() / ".local" / "share" / "breeze-tts"
    models_raw = raw.get("models") or {}
    models = ModelsConfig(
        tts_model=_resolve_path_or_env(
            models_raw.get("ttsModel"),
            "VOICEOVER_TTS_MODEL",
            base_dir,
            breeze_home / "models" / "Breeze-TTS-2-bf16",
        ),
        align_model=_resolve_path_or_env(
            models_raw.get("alignModel"),
            "VOICEOVER_ALIGN_MODEL",
            base_dir,
            breeze_home / "models" / "Qwen3-ForcedAligner-0.6B-8bit",
        ),
        ref_audio=_resolve_path_or_env(
            models_raw.get("refAudio"),
            "VOICEOVER_REF_AUDIO",
            base_dir,
        ),
        ref_text=_resolve_text_or_env(
            models_raw.get("refText"),
            "VOICEOVER_REF_TEXT",
        ),
        require_ref_audio=bool(models_raw.get("requireRefAudio", False)),
        offline=bool(models_raw.get("offline", True)),
        language=str(models_raw.get("language", "Chinese")),
    )

    tts_raw = raw.get("ttsParams") or {}
    base_seed = int(tts_raw.get("baseSeed", 45))
    max_tokens = int(tts_raw.get("maxTokens", 700))
    tts_params = TTSParams(
        cfg_scale=float(tts_raw.get("cfgScale", 3.8)),
        temperature=float(tts_raw.get("temperature", 0.78)),
        top_p=float(tts_raw.get("topP", 0.92)),
        top_k=int(tts_raw.get("topK", 40)),
        base_seed=base_seed,
        max_tokens=max_tokens,
    )

    pause_raw = raw.get("pause") or {}
    pause = PauseConfig(
        thresh=float(pause_raw.get("thresh", 0.0035)),
        max_pause=float(pause_raw.get("maxPause", 0.28)),
        keep_left=float(pause_raw.get("keepLeft", 0.18)),
        keep_right=float(pause_raw.get("keepRight", 0.08)),
        xfade_sec=float(pause_raw.get("xfadeSec", 0.020)),
        default_segment_gap=float(pause_raw.get("defaultSegmentGap", 0.26)),
        tail_pad_sec=float(pause_raw.get("tailPadSec", 0.22)),
    )

    audio_raw = raw.get("audio") or {}
    audio = AudioConfig(
        tempo=float(audio_raw.get("tempo", 1.06)),
        sample_rate=int(audio_raw.get("sampleRate", 48000)),
        highpass_hz=int(audio_raw.get("highpassHz", 85)),
        eq_warm_freq=int(audio_raw.get("eqWarmFreq", 280)),
        eq_warm_gain=float(audio_raw.get("eqWarmGain", 1.2)),
        eq_deess_freq=int(audio_raw.get("eqDeessFreq", 4800)),
        eq_deess_gain=float(audio_raw.get("eqDeessGain", -1.5)),
        target_lufs=float(audio_raw.get("targetLufs", -16.0)),
        true_peak=float(audio_raw.get("truePeak", -1.5)),
        lra=float(audio_raw.get("lra", 8.0)),
        lip_sync_fps=int(audio_raw.get("lipSyncFps", 30)),
    )

    gates_raw = raw.get("gates") or {}
    raw_allowed_tags = gates_raw.get("allowedTags")
    if raw_allowed_tags is None:
        allowed_tags: list[str] = []
    elif not isinstance(raw_allowed_tags, list) or any(
        not isinstance(item, str) for item in raw_allowed_tags
    ):
        raise ValueError("gates.allowedTags must be a list of strings")
    else:
        allowed_tags = [item.strip() for item in raw_allowed_tags if item.strip()]

    gates = GateConfig(
        min_tail_margin=float(gates_raw.get("minTailMargin", 0.16)),
        min_emdash_gap=float(gates_raw.get("minEmdashGap", 0.16)),
        min_punct_gap=float(gates_raw.get("minPunctGap", 0.12)),
        max_tail_rms=float(gates_raw.get("maxTailRms", 0.025)),
        max_tokens=int(gates_raw.get("maxTokens", max_tokens)),
        min_cps=float(gates_raw["minCps"]) if gates_raw.get("minCps") is not None else None,
        max_cps=float(gates_raw["maxCps"]) if gates_raw.get("maxCps") is not None else None,
        allowed_tags=allowed_tags,
    )

    output_raw = raw.get("output") or {}
    out_dir = (base_dir / str(output_raw.get("outDir", "build/audio"))).resolve()
    raw_dir = (base_dir / str(output_raw.get("rawDir", "build/raw"))).resolve()
    manifest_path = (base_dir / str(output_raw.get("manifest", "build/voice-manifest.json"))).resolve()
    srt_path = (base_dir / str(output_raw.get("srt", "build/voiceover.srt"))).resolve()

    voice_anchor = str(raw.get("voiceAnchor") or "")
    presets = {str(k): str(v) for k, v in (raw.get("presets") or {}).items()}
    forbidden_terms = [str(t) for t in (raw.get("forbiddenTerms") or []) if str(t)]

    clips: list[ClipSpec] = []
    for item in raw.get("clips") or []:
        cid = str(item.get("id") or "").strip()
        scene = str(item.get("scene") or cid)
        preset_name = str(item["preset"]) if item.get("preset") is not None else None
        raw_instruct = str(item.get("instruct") or "")
        resolved_instruct = _resolve_instruct(voice_anchor, presets, preset_name, raw_instruct)

        raw_segments = item.get("segments")
        segments: list[SegmentSpec] = []
        if raw_segments:
            for seg in raw_segments:
                if isinstance(seg, str):
                    segments.append(SegmentSpec(tts_text=seg))
                elif isinstance(seg, dict):
                    seg_instruct = seg.get("instruct")
                    resolved_seg_instruct = (
                        _resolve_instruct(voice_anchor, presets, preset_name, str(seg_instruct))
                        if seg_instruct is not None
                        else None
                    )
                    seg_seeds = [int(s) for s in seg["seeds"]] if seg.get("seeds") else None
                    segments.append(
                        SegmentSpec(
                            tts_text=str(seg.get("ttsText") or seg.get("text") or ""),
                            instruct=resolved_seg_instruct,
                            seeds=seg_seeds,
                        )
                    )

        tts_text = str(item.get("ttsText") or item.get("alignText") or "").strip()
        if not tts_text and segments:
            tts_text = "——".join(s.tts_text for s in segments)
        if not segments and tts_text:
            segments = [SegmentSpec(tts_text=tts_text)]

        display_text = str(item.get("displayText") or item.get("text") or tts_text)

        has_explicit_gaps = "segmentGaps" in item and item["segmentGaps"] is not None
        if has_explicit_gaps:
            segment_gaps = [float(g) for g in item["segmentGaps"]]
        else:
            segment_gaps = [pause.default_segment_gap] * max(0, len(segments) - 1)

        raw_pairs = item.get("captionPairs")
        if raw_pairs:
            caption_pairs = [(str(pair[0]), str(pair[1])) for pair in raw_pairs]
        else:
            caption_pairs = [(tts_text, display_text)]

        if item.get("seeds"):
            seeds = [int(s) for s in item["seeds"]]
        elif item.get("seed") is not None:
            seeds = [int(item["seed"])]
        else:
            seeds = [base_seed]

        clips.append(
            ClipSpec(
                id=cid,
                scene=scene,
                tts_text=tts_text,
                display_text=display_text,
                segments=segments,
                segment_gaps=segment_gaps,
                has_explicit_segment_gaps=has_explicit_gaps,
                caption_pairs=caption_pairs,
                preset=preset_name,
                instruct=resolved_instruct,
                seeds=seeds,
                tempo=float(item["tempo"]) if item.get("tempo") is not None else None,
                min_dur=float(item["minDur"]) if item.get("minDur") is not None else None,
                max_dur=float(item["maxDur"]) if item.get("maxDur") is not None else None,
            )
        )

    return ProjectSpec(
        version=int(raw.get("version", 1)),
        base_dir=base_dir,
        out_dir=out_dir,
        raw_dir=raw_dir,
        manifest_path=manifest_path,
        srt_path=srt_path,
        models=models,
        tts_params=tts_params,
        pause=pause,
        audio=audio,
        gates=gates,
        voice_anchor=voice_anchor,
        presets=presets,
        forbidden_terms=forbidden_terms,
        clips=clips,
    )


def validate_spec(spec: ProjectSpec) -> list[ValidationError]:
    """Run static validation checks before spending synthesis cycles."""
    errors: list[ValidationError] = []
    if not spec.clips:
        errors.append(ValidationError(clip_id=None, field="clips", message="must contain at least one clip"))
        return errors

    seen_ids: set[str] = set()
    for idx, clip in enumerate(spec.clips):
        if not clip.id:
            errors.append(ValidationError(clip_id=f"clips[{idx}]", field="id", message="clip id must not be empty"))
            continue
        if clip.id in seen_ids:
            errors.append(ValidationError(clip_id=clip.id, field="id", message="duplicate clip id"))
        seen_ids.add(clip.id)

        if not clip.tts_text:
            errors.append(ValidationError(clip_id=clip.id, field="ttsText", message="ttsText must not be empty"))
        elif not has_spoken_narration(clip.tts_text):
            errors.append(
                ValidationError(
                    clip_id=clip.id,
                    field="ttsText",
                    message="ttsText must contain spoken narration beyond inline [...] tags",
                )
            )

        for s_idx, seg in enumerate(clip.segments):
            if not seg.tts_text:
                errors.append(
                    ValidationError(
                        clip_id=clip.id,
                        field=f"segments[{s_idx}]",
                        message="segment ttsText must not be empty",
                    )
                )
            elif not has_spoken_narration(seg.tts_text):
                errors.append(
                    ValidationError(
                        clip_id=clip.id,
                        field=f"segments[{s_idx}]",
                        message="segment must contain spoken narration beyond inline [...] tags",
                    )
                )

        if clip.preset and clip.preset not in spec.presets:
            errors.append(
                ValidationError(
                    clip_id=clip.id,
                    field="preset",
                    message=f"unknown preset {clip.preset!r}",
                )
            )

        expected_gaps = max(0, len(clip.segments) - 1)
        if clip.has_explicit_segment_gaps and len(clip.segment_gaps) != expected_gaps:
            errors.append(
                ValidationError(
                    clip_id=clip.id,
                    field="segmentGaps",
                    message=f"expected {expected_gaps} gaps for {len(clip.segments)} segments, got {len(clip.segment_gaps)}",
                )
            )

        # Banned-copy checks
        for term in spec.forbidden_terms:
            if term in clip.tts_text:
                errors.append(
                    ValidationError(clip_id=clip.id, field="ttsText", message=f"contains forbidden term {term!r}")
                )
            if term in clip.display_text:
                errors.append(
                    ValidationError(clip_id=clip.id, field="displayText", message=f"contains forbidden term {term!r}")
                )
            for s_idx, seg in enumerate(clip.segments):
                if term in seg.tts_text:
                    errors.append(
                        ValidationError(
                            clip_id=clip.id,
                            field=f"segments[{s_idx}]",
                            message=f"contains forbidden term {term!r}",
                        )
                    )
            for c_idx, (_, display_sub) in enumerate(clip.caption_pairs):
                if term in display_sub:
                    errors.append(
                        ValidationError(
                            clip_id=clip.id,
                            field=f"captionPairs[{c_idx}]",
                            message=f"contains forbidden term {term!r}",
                        )
                    )

        # Sequential captionPairs alignment substring check (tag-aware so cues never anchor inside [...])
        cursor = 0
        for c_idx, (align_sub, display_sub) in enumerate(clip.caption_pairs):
            if display_sub.strip() and not has_spoken_narration(align_sub):
                errors.append(
                    ValidationError(
                        clip_id=clip.id,
                        field=f"captionPairs[{c_idx}]",
                        message=(
                            f"align substring {align_sub!r} for visible caption must include "
                            "spoken narration beyond [...] tags"
                        ),
                    )
                )
            span = find_tag_aware_substring(clip.tts_text, align_sub, cursor)
            if span is None:
                errors.append(
                    ValidationError(
                        clip_id=clip.id,
                        field=f"captionPairs[{c_idx}]",
                        message=f"align substring {align_sub!r} not found sequentially in ttsText",
                    )
                )
            else:
                cursor = span[1]

        # Inline control tag check across ttsText and each segment
        texts_to_check = [("ttsText", clip.tts_text)] + [
            (f"segments[{s_idx}]", seg.tts_text) for s_idx, seg in enumerate(clip.segments)
        ]
        for field_name, txt in texts_to_check:
            for violation in check_unsupported_tags(
                clip.id,
                txt,
                allowed_tags=spec.gates.allowed_tags,
            ):
                errors.append(ValidationError(clip_id=clip.id, field=field_name, message=violation.message))

    return errors
