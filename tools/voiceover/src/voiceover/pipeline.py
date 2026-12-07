"""End-to-end voiceover build, partial hot-reload, auto-heal, and verification pipeline."""

from __future__ import annotations

import hashlib
import json
from pathlib import Path
import shutil
from typing import Any

import soundfile as sf

from .align import AlignerBackend, MockAlignerBackend, Qwen3ForcedAlignerBackend, compute_caption_cues
from .audio import (
    cap_internal_pauses_asymmetric,
    check_tail_clipping,
    compute_lip_frames,
    count_spoken_units,
    insert_clause_breath,
    measure_wav,
    normalize_and_tempo_ffmpeg,
    pad_tail_silence,
    stitch_segments,
    trim_silence,
)
from .export import build_manifest, export_srt, write_manifest
from .gates import (
    GateViolation,
    check_inter_clause,
    check_rate_bounds,
    check_segment_tails,
    check_tail_margin,
)
from .schema import ClipSpec, ProjectSpec, load_project_spec, validate_spec
from .tts import BreezeMLXBackend, MockTTSBackend, TTSBackend


def validate_project(spec_path: Path) -> list[str]:
    """Load and statically validate a script spec, returning formatted error strings."""
    spec = load_project_spec(spec_path)
    errors = validate_spec(spec)
    return [str(e) for e in errors]


def _create_tts_backend(backend: str, spec: ProjectSpec) -> TTSBackend:
    if backend == "mock":
        return MockTTSBackend()
    if backend == "breeze-mlx":
        return BreezeMLXBackend(spec.models)
    raise ValueError(f"Unsupported TTS backend: {backend!r}")


def _create_aligner_backend(backend: str, spec: ProjectSpec) -> AlignerBackend:
    if backend == "mock":
        return MockAlignerBackend()
    if backend == "breeze-mlx":
        return Qwen3ForcedAlignerBackend(spec.models)
    raise ValueError(f"Unsupported aligner backend: {backend!r}")


def _candidate_rank(cand: dict[str, Any], max_tokens: int) -> tuple[int, int, float, float]:
    """Rank candidates so non-clipped, non-truncated, healthy-RMS audio always wins."""
    clean_tail = 1 if not cand["clipped"] else 0
    healthy = 1 if cand["tok"] < max_tokens and cand["rms"] >= 0.03 else 0
    return (clean_tail, healthy, -float(cand["tail_rms"]), -abs(float(cand["dur"])))


def _make_tail_cushion_text(seg_text: str) -> str | None:
    """Replace sentence-final period/clause punctuation with …… to prevent early EOS cutoff."""
    stripped = seg_text.rstrip()
    if not stripped or stripped.endswith("……") or stripped.endswith("..."):
        return None
    if stripped[-1] in ("。", "；", "，", "、", "："):
        return f"{stripped[:-1]}……"
    return f"{stripped}……"


def _synthesize_segment_clean(
    tts_backend: TTSBackend,
    clip_id: str,
    seg_idx: int,
    seg_text: str,
    seg_instruct: str,
    seg_seeds: list[int],
    spec: ProjectSpec,
    raw_dir: Path,
) -> tuple[dict[str, Any], int]:
    """Synthesize a single segment across seeds, applying tail-cushion retry if raw audio cuts off loud."""
    max_raw_tail_rms = min(spec.gates.max_tail_rms, 0.025)
    retry_seeds = [max(seg_seeds) + 6 * k for k in range(1, 5)]
    best_cand: dict[str, Any] | None = None
    sample_rate = 24000

    def _run_attempt(
        text_input: str,
        cand_seed: int,
        *,
        cushion_applied: bool,
        tag_suffix: str,
    ) -> dict[str, Any]:
        nonlocal sample_rate, best_cand
        res = tts_backend.synthesize_segment(
            text=text_input,
            instruct=seg_instruct,
            seed=cand_seed,
            tts_params=spec.tts_params,
        )
        sample_rate = res.sample_rate
        raw_clipped, raw_tail_rms = check_tail_clipping(
            res.audio,
            res.sample_rate,
            window_sec=0.05,
            max_rms=max_raw_tail_rms,
        )
        seg_trimmed = trim_silence(res.audio, res.sample_rate)
        seg_tightened = cap_internal_pauses_asymmetric(
            seg_trimmed,
            res.sample_rate,
            thresh=spec.pause.thresh,
            max_pause=spec.pause.max_pause,
            keep_left=spec.pause.keep_left,
            keep_right=spec.pause.keep_right,
            xfade_sec=spec.pause.xfade_sec,
        )
        raw_name = f"{clip_id}.seg{seg_idx}.s{cand_seed}{tag_suffix}.wav"
        seg_raw_path = raw_dir / raw_name
        sf.write(str(seg_raw_path), seg_tightened, res.sample_rate, subtype="PCM_16")
        seg_rms = float((seg_tightened.astype("float64") ** 2).mean() ** 0.5) if len(seg_tightened) else 0.0
        seg_dur = len(seg_tightened) / max(1, res.sample_rate)
        cand = {
            "audio": seg_tightened,
            "tok": res.token_count,
            "seed": cand_seed,
            "rms": seg_rms,
            "dur": seg_dur,
            "clipped": raw_clipped,
            "tail_rms": raw_tail_rms,
            "cushion_applied": cushion_applied,
        }
        if best_cand is None or _candidate_rank(cand, spec.gates.max_tokens) > _candidate_rank(
            best_cand, spec.gates.max_tokens
        ):
            best_cand = cand
        return cand

    # Stage 1: Evaluate initial seeds on original segment text.
    for cand_seed in seg_seeds:
        _run_attempt(seg_text, cand_seed, cushion_applied=False, tag_suffix="")

    # Stage 2: If every initial seed clipped at the tail, retry with `……` tail cushion.
    cushion_text = _make_tail_cushion_text(seg_text)
    if best_cand is not None and best_cand["clipped"] and cushion_text is not None:
        for cand_seed in seg_seeds:
            cand = _run_attempt(
                cushion_text,
                cand_seed,
                cushion_applied=True,
                tag_suffix=".cushion",
            )
            print(
                f"  [SEG-TAIL-CUSHION] {clip_id}.seg{seg_idx} seed={cand_seed} "
                f"tail_rms={cand['tail_rms']:.4f} clipped={cand['clipped']}",
                flush=True,
            )
            if not cand["clipped"]:
                break

    # Stage 3: If still clipped, widen seed search with the cushioned text when available.
    if best_cand is not None and best_cand["clipped"]:
        retry_text = cushion_text or seg_text
        retry_cushion = cushion_text is not None
        retry_suffix = ".cushion" if retry_cushion else ""
        for cand_seed in retry_seeds:
            cand = _run_attempt(
                retry_text,
                cand_seed,
                cushion_applied=retry_cushion,
                tag_suffix=retry_suffix,
            )
            print(
                f"  [SEG-TAIL-RETRY] {clip_id}.seg{seg_idx} seed={cand_seed} "
                f"tail_rms={cand['tail_rms']:.4f} clipped={cand['clipped']}",
                flush=True,
            )
            if not cand["clipped"]:
                break

    assert best_cand is not None
    return best_cand, sample_rate


def _synthesize_clip(
    tts_backend: TTSBackend,
    clip: ClipSpec,
    spec: ProjectSpec,
    *,
    out_dir: Path,
    raw_dir: Path,
    manifest_dir: Path,
) -> dict[str, Any]:
    base_tempo = clip.tempo if clip.tempo is not None else spec.audio.tempo
    out_path = out_dir / f"{clip.id}.wav"

    seg_audios = []
    segment_tails: list[dict[str, Any]] = []
    total_tok = 0
    sample_rate = 24000
    chosen_seed = clip.seeds[0]

    for seg_idx, seg in enumerate(clip.segments):
        seg_seeds = list(seg.seeds) if seg.seeds else list(clip.seeds)
        seg_instruct = seg.instruct if seg.instruct is not None else clip.instruct
        best_cand, sample_rate = _synthesize_segment_clean(
            tts_backend,
            clip.id,
            seg_idx,
            seg.tts_text,
            seg_instruct,
            seg_seeds,
            spec,
            raw_dir,
        )
        seg_audios.append(best_cand["audio"])
        segment_tails.append(
            {
                "index": seg_idx,
                "seed": int(best_cand["seed"]),
                "rawTailRms": round(float(best_cand["tail_rms"]), 5),
                "clipped": bool(best_cand["clipped"]),
                "cushionApplied": bool(best_cand.get("cushion_applied", False)),
            }
        )
        total_tok += int(best_cand["tok"])
        chosen_seed = int(best_cand["seed"])

    tempo = base_tempo
    tempo_ceiling = max(1.08, base_tempo)
    norm_dur = 0.0
    norm_sr = spec.audio.sample_rate
    norm_rms = 0.0
    norm_peak = 0.0
    while True:
        stitched = stitch_segments(
            seg_audios,
            sample_rate,
            clip.segment_gaps,
            tempo=tempo,
            tail_pad_sec=spec.pause.tail_pad_sec,
        )
        stitched_raw = raw_dir / f"{clip.id}_stitched.wav"
        sf.write(str(stitched_raw), stitched, sample_rate, subtype="PCM_16")
        norm_dur, norm_sr, norm_rms, norm_peak = normalize_and_tempo_ffmpeg(
            stitched_raw,
            out_path,
            spec.audio,
            tempo=tempo,
        )
        if clip.max_dur is None or norm_dur <= clip.max_dur or tempo + 0.02 > tempo_ceiling + 1e-6:
            break
        tempo = round(tempo + 0.02, 3)

    chosen_tok = total_tok
    chosen_tempo = tempo

    units_cnt = count_spoken_units(clip.tts_text)
    cps = round(units_cnt / max(0.2, norm_dur - 0.18), 2)
    rel_path = _relative_manifest_path(out_path, manifest_dir, spec.base_dir)
    return {
        "id": clip.id,
        "scene": clip.scene,
        "ttsText": clip.tts_text,
        "text": clip.display_text,
        "captions": [pair[1] for pair in clip.caption_pairs],
        "captionPairs": [list(pair) for pair in clip.caption_pairs],
        "seed": chosen_seed,
        "token_count": chosen_tok,
        "tempo": chosen_tempo,
        "duration": round(norm_dur, 3),
        "charPerSec": cps,
        "sample_rate": norm_sr,
        "rms": norm_rms,
        "peak": norm_peak,
        "path": rel_path,
        "sha256": hashlib.sha256(out_path.read_bytes()).hexdigest(),
        "segmentTails": segment_tails,
    }


def _relative_manifest_path(target: Path, manifest_dir: Path, base_dir: Path) -> str:
    if target.is_relative_to(manifest_dir):
        return target.relative_to(manifest_dir).as_posix()
    if target.is_relative_to(base_dir):
        return target.relative_to(base_dir).as_posix()
    return target.name


def _build_entry_from_existing_wav(
    clip: ClipSpec,
    spec: ProjectSpec,
    *,
    out_dir: Path,
    manifest_dir: Path,
) -> dict[str, Any] | None:
    wav_path = out_dir / f"{clip.id}.wav"
    if not wav_path.exists():
        return None
    norm_dur, norm_sr, norm_rms, norm_peak = measure_wav(wav_path)
    units_cnt = count_spoken_units(clip.tts_text)
    cps = round(units_cnt / max(0.2, norm_dur - 0.18), 2)
    return {
        "id": clip.id,
        "scene": clip.scene,
        "ttsText": clip.tts_text,
        "text": clip.display_text,
        "captions": [pair[1] for pair in clip.caption_pairs],
        "captionPairs": [list(pair) for pair in clip.caption_pairs],
        "seed": clip.seeds[0],
        "token_count": 0,
        "tempo": clip.tempo if clip.tempo is not None else spec.audio.tempo,
        "duration": round(norm_dur, 3),
        "charPerSec": cps,
        "sample_rate": norm_sr,
        "rms": norm_rms,
        "peak": norm_peak,
        "path": _relative_manifest_path(wav_path, manifest_dir, spec.base_dir),
        "sha256": hashlib.sha256(wav_path.read_bytes()).hexdigest(),
    }


def _resolve_clip_wav(raw_path: str, manifest_dir: Path, base_dir: Path) -> Path:
    p = Path(raw_path)
    if p.is_absolute():
        return p
    cand1 = (manifest_dir / p).resolve()
    if cand1.exists():
        return cand1
    cand2 = (base_dir / p).resolve()
    if cand2.exists():
        return cand2
    return cand1


def build_project(
    spec_path: Path,
    *,
    only_ids: set[str] | None = None,
    reuse_wav: bool = False,
    auto_heal: bool = True,
    keep_raw: bool = False,
    backend: str = "breeze-mlx",
    export_srt_flag: bool = True,
    output_override: Path | None = None,
) -> dict[str, Any]:
    """Run validation, TTS synthesis, FFmpeg conditioning, alignment, quality gates, and export."""
    spec = load_project_spec(spec_path)
    errors = validate_spec(spec)
    if errors:
        joined = "\n  - ".join(str(e) for e in errors)
        raise ValueError(f"Spec validation failed:\n  - {joined}")

    if output_override is not None:
        base_out = output_override.resolve()
        out_dir = base_out / "audio"
        raw_dir = base_out / "raw"
        manifest_path = base_out / "voice-manifest.json"
        srt_path = base_out / "voiceover.srt"
    else:
        out_dir = spec.out_dir
        raw_dir = spec.raw_dir
        manifest_path = spec.manifest_path
        srt_path = spec.srt_path

    out_dir.mkdir(parents=True, exist_ok=True)
    raw_dir.mkdir(parents=True, exist_ok=True)
    manifest_dir = manifest_path.parent

    existing_map: dict[str, dict[str, Any]] = {}
    if manifest_path.exists():
        old = json.loads(manifest_path.read_text(encoding="utf-8"))
        for item in old.get("clips", []):
            existing_map[item["id"]] = item

    if only_ids:
        spec_ids = {c.id for c in spec.clips}
        unknown = sorted(only_ids - spec_ids)
        if unknown:
            raise ValueError(f"Unknown clip id(s) passed to --only: {unknown}")

    need_tts = any(
        not (reuse_wav and (out_dir / f"{c.id}.wav").exists())
        and not (only_ids and c.id not in only_ids and c.id in existing_map)
        for c in spec.clips
    )

    tts_backend = _create_tts_backend(backend, spec) if need_tts else None
    synthesized: list[dict[str, Any]] = []
    try:
        for clip in spec.clips:
            if only_ids and clip.id not in only_ids and clip.id in existing_map:
                synthesized.append(existing_map[clip.id])
                continue
            if reuse_wav:
                reused = _build_entry_from_existing_wav(
                    clip,
                    spec,
                    out_dir=out_dir,
                    manifest_dir=manifest_dir,
                )
                if reused is not None:
                    synthesized.append(reused)
                    continue
            assert tts_backend is not None
            info = _synthesize_clip(
                tts_backend,
                clip,
                spec,
                out_dir=out_dir,
                raw_dir=raw_dir,
                manifest_dir=manifest_dir,
            )
            print(
                f"[TTS] {info['id']}: dur={info['duration']}s rate={info['charPerSec']}字/s",
                flush=True,
            )
            synthesized.append(info)
    finally:
        if tts_backend is not None:
            tts_backend.close()

    need_align = any(
        not (
            only_ids
            and info["id"] not in only_ids
            and "units" in info
            and "captionCues" in info
            and "lipFrames" in info
        )
        for info in synthesized
    )

    aligner = _create_aligner_backend(backend, spec) if need_align else None
    clip_lookup = {c.id: c for c in spec.clips}
    final_clips: list[dict[str, Any]] = []
    gate_errors: list[GateViolation] = []

    try:
        for info in synthesized:
            cid = info["id"]
            if (
                only_ids
                and cid not in only_ids
                and "units" in info
                and "captionCues" in info
                and "lipFrames" in info
            ):
                final_clips.append(info)
                continue

            assert aligner is not None
            clip_spec = clip_lookup[cid]
            wav_path = _resolve_clip_wav(info["path"], manifest_dir, spec.base_dir)
            units = aligner.align(wav_path, info["ttsText"], language=spec.models.language)
            if not units:
                gate_errors.append(
                    GateViolation(
                        gate="ALIGN-CHECK",
                        clip_id=cid,
                        severity="error",
                        message="forced alignment produced zero units",
                    )
                )
                final_clips.append(info)
                continue

            clause_violations = check_inter_clause(
                cid,
                info["ttsText"],
                units,
                min_emdash_gap=spec.gates.min_emdash_gap,
                min_punct_gap=spec.gates.min_punct_gap,
            )
            if clause_violations and auto_heal:
                needed_pad = max(
                    float(v.details.get("threshold", 0.12)) - float(v.details.get("gap", 0.0)) + 0.08
                    for v in clause_violations
                )
                heal_pad_sec = max(0.12, round(needed_pad, 3))
                print(
                    f"[CLAUSE-BREATH] {cid}: inserting {heal_pad_sec:.3f}s pause at {len(clause_violations)} squeezed boundary(s)",
                    flush=True,
                )
                dur, rms, peak = insert_clause_breath(
                    wav_path,
                    [v.details for v in clause_violations],
                    pad_sec=heal_pad_sec,
                )
                info["duration"] = dur
                info["rms"] = rms
                info["peak"] = peak
                units = aligner.align(wav_path, info["ttsText"], language=spec.models.language)
                clause_violations = check_inter_clause(
                    cid,
                    info["ttsText"],
                    units,
                    min_emdash_gap=spec.gates.min_emdash_gap,
                    min_punct_gap=spec.gates.min_punct_gap,
                )

            tail_violations = check_tail_margin(
                cid,
                units,
                float(info["duration"]),
                min_margin=spec.gates.min_tail_margin,
            )
            if tail_violations and auto_heal:
                dur, rms, peak = pad_tail_silence(
                    wav_path,
                    spec.pause.tail_pad_sec,
                    units,
                    min_margin=spec.gates.min_tail_margin,
                )
                info["duration"] = dur
                info["rms"] = rms
                info["peak"] = peak
                tail_violations = check_tail_margin(
                    cid,
                    units,
                    float(info["duration"]),
                    min_margin=spec.gates.min_tail_margin,
                )

            rate_warnings = check_rate_bounds(
                cid,
                float(info["charPerSec"]),
                min_cps=spec.gates.min_cps,
                max_cps=spec.gates.max_cps,
            )
            for warn in rate_warnings:
                print(warn.format_line(), flush=True)

            seg_tail_violations = check_segment_tails(
                cid,
                info.get("segmentTails") or [],
                max_tail_rms=min(spec.gates.max_tail_rms, 0.025),
            )
            gate_errors.extend(seg_tail_violations)
            gate_errors.extend(clause_violations)
            gate_errors.extend(tail_violations)

            cues = compute_caption_cues(
                info["ttsText"],
                clip_spec.caption_pairs,
                units,
                float(info["duration"]),
            )
            lip_frames = compute_lip_frames(
                wav_path,
                units,
                fps=spec.audio.lip_sync_fps,
            )
            info["units"] = units
            info["captionCues"] = cues
            info["lipFrames"] = lip_frames
            info["sha256"] = hashlib.sha256(wav_path.read_bytes()).hexdigest()
            print(
                f"[ALIGN OK] {cid}: {len(cues)} cues, dur={info['duration']}s, rate={info['charPerSec']}字/s",
                flush=True,
            )
            final_clips.append(info)
    finally:
        if aligner is not None:
            aligner.close()

    if gate_errors:
        msg = "\n  - ".join(v.format_line() for v in gate_errors)
        raise RuntimeError(f"Quality gate(s) failed:\n  - {msg}")

    if not keep_raw and raw_dir.exists():
        shutil.rmtree(raw_dir)

    aligner_label = (
        "MockAligner"
        if backend == "mock"
        else Path(spec.models.align_model).name or "Qwen3-ForcedAligner"
    )
    manifest = build_manifest(
        clips=final_clips,
        version=spec.version,
        tempo=spec.audio.tempo,
        aligner_model=aligner_label,
        lip_sync_fps=spec.audio.lip_sync_fps,
        ref_audio=spec.models.ref_audio,
        backend=backend,
    )
    write_manifest(manifest, manifest_path)
    if export_srt_flag:
        export_srt(final_clips, srt_path)

    print(
        f"Saved manifest: {manifest_path} "
        f"(clips={len(final_clips)}, total={manifest['totalVoiceDuration']}s, avg={manifest['avgCharsPerSec']}字/s)",
        flush=True,
    )
    return manifest


def check_manifest(
    manifest_path: Path,
    *,
    base_dir: Path | None = None,
    min_tail_margin: float = 0.16,
    min_emdash_gap: float = 0.16,
    min_punct_gap: float = 0.12,
    max_tail_rms: float = 0.025,
) -> list[GateViolation]:
    """Verify an existing voice-manifest.json and its referenced WAV artifacts."""
    resolved_manifest = manifest_path.resolve()
    manifest_dir = resolved_manifest.parent
    fallback_dir = base_dir.resolve() if base_dir is not None else manifest_dir.parent
    data = json.loads(resolved_manifest.read_text(encoding="utf-8"))
    clips = data.get("clips") or []
    violations: list[GateViolation] = []

    for clip in clips:
        cid = str(clip.get("id") or "<unknown>")
        raw_path = str(clip.get("path") or "")
        wav_path = _resolve_clip_wav(raw_path, manifest_dir, fallback_dir)
        if not wav_path.exists():
            violations.append(
                GateViolation(
                    gate="FILE-CHECK",
                    clip_id=cid,
                    severity="error",
                    message=f"audio file missing: {wav_path}",
                )
            )
            continue

        expected_sha = clip.get("sha256")
        if expected_sha:
            actual_sha = hashlib.sha256(wav_path.read_bytes()).hexdigest()
            if actual_sha != expected_sha:
                violations.append(
                    GateViolation(
                        gate="HASH-CHECK",
                        clip_id=cid,
                        severity="error",
                        message=f"sha256 mismatch (expected {expected_sha[:12]}, got {actual_sha[:12]})",
                    )
                )

        units = clip.get("units") or []
        align_text = str(clip.get("ttsText") or clip.get("alignText") or "")
        dur = float(clip.get("duration") or 0.0)
        violations.extend(check_tail_margin(cid, units, dur, min_margin=min_tail_margin))
        violations.extend(
            check_segment_tails(
                cid,
                clip.get("segmentTails") or [],
                max_tail_rms=max_tail_rms,
            )
        )
        violations.extend(
            check_inter_clause(
                cid,
                align_text,
                units,
                min_emdash_gap=min_emdash_gap,
                min_punct_gap=min_punct_gap,
            )
        )

        cues = clip.get("captionCues") or clip.get("cues") or []
        for idx, cue in enumerate(cues):
            st = float(cue.get("startOffset", 0.0))
            et = float(cue.get("endOffset", 0.0))
            if et < st:
                violations.append(
                    GateViolation(
                        gate="CUE-CHECK",
                        clip_id=cid,
                        severity="error",
                        message=f"captionCues[{idx}] endOffset ({et}) < startOffset ({st})",
                    )
                )

    return violations
