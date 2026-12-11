"""Forced alignment backends and caption cue mapping."""

from __future__ import annotations

import gc
from pathlib import Path
import re
from typing import Any, Protocol

import numpy as np
import soundfile as sf

from .gates import find_tag_aware_substring, strip_inline_tags_with_map
from .schema import ModelsConfig

_PUNCT_OR_SPACE_RE = re.compile(r"[\s——。！？；，、：,.!?;:\"'“”‘’（）()《》【】\[\]…·*]+")
_SPAN_TOKEN_RE = re.compile(r"[A-Za-z0-9]+|[\u4e00-\u9fff]")


class AlignerBackend(Protocol):
    def align(self, wav_path: Path, text: str, language: str = "Chinese") -> list[dict[str, Any]]:
        ...

    def close(self) -> None:
        ...


class Qwen3ForcedAlignerBackend:
    """Offline MLX Qwen3-ForcedAligner backend."""

    def __init__(self, models: ModelsConfig) -> None:
        model_dir = Path(models.align_model)
        if not model_dir.exists():
            raise FileNotFoundError(
                f"Qwen3-ForcedAligner model directory not found: {model_dir}. "
                "Set models.alignModel in your script spec or VOICEOVER_ALIGN_MODEL env var."
            )
        from mlx_audio.stt import load as load_stt  # type: ignore[import-not-found]

        self._model = load_stt(str(model_dir))

    def align(self, wav_path: Path, text: str, language: str = "Chinese") -> list[dict[str, Any]]:
        if self._model is None:
            raise RuntimeError("Qwen3ForcedAlignerBackend has already been closed.")
        clean_text, index_map = strip_inline_tags_with_map(text)
        if not clean_text:
            return []
        result = self._model.generate(audio=str(wav_path), text=clean_text, language=language)
        units: list[dict[str, Any]] = []
        cursor = 0
        for item in result:
            if not item.text:
                continue
            pos = clean_text.find(item.text, cursor)
            if pos < 0:
                pos = clean_text.find(item.text)
                if pos < 0:
                    continue
            end = pos + len(item.text)
            cursor = max(cursor, end)
            if item.end_time == item.start_time:
                continue
            units.append(
                {
                    "token": item.text,
                    "start": index_map[pos],
                    "end": index_map[end - 1] + 1,
                    "startTime": round(float(item.start_time), 3),
                    "endTime": round(float(item.end_time), 3),
                }
            )
        return units

    def close(self) -> None:
        if self._model is not None:
            del self._model
            self._model = None
        gc.collect()
        try:
            import mlx.core as mx  # type: ignore[import-not-found]

            mx.clear_cache()
        except Exception:
            pass


def _detect_active_spans(wav_path: Path, thresh: float = 0.01, min_gap_sec: float = 0.06) -> list[tuple[float, float]]:
    data, sr = sf.read(str(wav_path), dtype="float32")
    if data.ndim > 1:
        data = data.mean(axis=1)
    hop = max(1, int(0.01 * sr))
    n = len(data) // hop
    if n == 0:
        return []
    frames = np.abs(data[: n * hop].reshape(n, hop))
    active = frames.max(axis=1) >= thresh

    spans: list[tuple[float, float]] = []
    in_span = False
    s_idx = 0
    for idx, flag in enumerate(active):
        if flag and not in_span:
            in_span = True
            s_idx = idx
        elif not flag and in_span:
            in_span = False
            spans.append((s_idx * 0.01, idx * 0.01))
    if in_span:
        spans.append((s_idx * 0.01, len(data) / sr))

    merged: list[tuple[float, float]] = []
    for st, et in spans:
        if merged and st - merged[-1][1] < min_gap_sec:
            merged[-1] = (merged[-1][0], et)
        elif et - st >= 0.03:
            merged.append((st, et))
    return merged


class MockAlignerBackend:
    """Energy-aware forced alignment mock that tracks actual WAV active speech spans."""

    def align(self, wav_path: Path, text: str, language: str = "Chinese") -> list[dict[str, Any]]:  # noqa: ARG002
        clean_text, index_map = strip_inline_tags_with_map(text)
        tokens = [
            (m.group(0), m.start(), m.end())
            for m in _SPAN_TOKEN_RE.finditer(clean_text)
        ]
        if not tokens:
            return []

        spans = _detect_active_spans(wav_path)
        if not spans:
            info = sf.info(str(wav_path))
            dur = max(0.2, info.frames / max(1, info.samplerate))
            spans = [(0.02, max(0.06, dur - 0.18))]

        # Partition tokens across major clauses if span count matches, else distribute proportionally across all active spans.
        clauses = [
            c for c in re.split(r"(?:——|[。！？；])+", clean_text) if _SPAN_TOKEN_RE.search(c)
        ]
        if len(clauses) == len(spans) and len(spans) > 1:
            units: list[dict[str, Any]] = []
            tok_idx = 0
            for clause, (st, et) in zip(clauses, spans, strict=True):
                clause_tokens = list(_SPAN_TOKEN_RE.finditer(clause))
                count = len(clause_tokens)
                span_dur = max(0.02, et - st)
                for local_i in range(count):
                    tok_text, pos, end = tokens[tok_idx]
                    tok_idx += 1
                    u_st = st + (local_i / count) * span_dur
                    u_et = st + ((local_i + 1) / count) * span_dur
                    units.append(
                        {
                            "token": tok_text,
                            "start": index_map[pos],
                            "end": index_map[end - 1] + 1,
                            "startTime": round(u_st, 3),
                            "endTime": round(u_et, 3),
                        }
                    )
            return units

        total_active = sum(et - st for st, et in spans)
        units = []
        n_tok = len(tokens)
        for idx, (tok_text, pos, end) in enumerate(tokens):
            t0_rel = (idx / n_tok) * total_active
            t1_rel = ((idx + 1) / n_tok) * total_active
            units.append(
                {
                    "token": tok_text,
                    "start": index_map[pos],
                    "end": index_map[end - 1] + 1,
                    "startTime": round(_map_active_time(spans, t0_rel), 3),
                    "endTime": round(_map_active_time(spans, t1_rel), 3),
                }
            )
        return units

    def close(self) -> None:
        return None


def _map_active_time(spans: list[tuple[float, float]], active_offset: float) -> float:
    acc = 0.0
    for st, et in spans:
        seg_len = et - st
        if active_offset <= acc + seg_len + 1e-9:
            return st + max(0.0, min(seg_len, active_offset - acc))
        acc += seg_len
    return spans[-1][1]


def compute_caption_cues(
    align_text: str,
    caption_pairs: list[tuple[str, str]],
    units: list[dict[str, Any]],
    duration: float,
) -> list[dict[str, Any]]:
    """Map aligned word/character units onto dual-track display caption cues."""
    cues: list[dict[str, Any]] = []
    cursor = 0
    for idx, (align_sub, display_sub) in enumerate(caption_pairs):
        span = find_tag_aware_substring(align_text, align_sub, cursor)
        if span is None:
            span = find_tag_aware_substring(align_text, align_sub, 0)
        if span is None:
            raise ValueError(f"Caption align substring not found: {align_sub!r} in {align_text!r}")
        pos, end_pos = span
        cursor = end_pos
        matched = [u for u in units if int(u["end"]) > pos and int(u["start"]) < end_pos]
        if matched:
            st = float(matched[0]["startTime"])
            et = float(matched[-1]["endTime"])
        else:
            st = round(duration * (idx / max(1, len(caption_pairs))), 3)
            et = round(duration * ((idx + 1) / max(1, len(caption_pairs))), 3)
        cues.append({"text": display_sub, "startOffset": st, "endOffset": et})

    for i in range(len(cues)):
        if i == 0:
            cues[i]["startOffset"] = round(max(0.0, cues[i]["startOffset"] - 0.04), 3)
        if i < len(cues) - 1:
            next_start = cues[i + 1]["startOffset"]
            mid = round((cues[i]["endOffset"] + next_start) / 2, 3)
            if cues[i]["endOffset"] > next_start:
                cues[i]["endOffset"] = mid
                cues[i + 1]["startOffset"] = mid
            else:
                cues[i]["endOffset"] = round(min(next_start, cues[i]["endOffset"] + 0.07), 3)
        else:
            cues[i]["endOffset"] = round(
                min(duration, max(cues[i]["endOffset"] + 0.12, cues[i]["startOffset"] + 0.4)),
                3,
            )
    return cues
