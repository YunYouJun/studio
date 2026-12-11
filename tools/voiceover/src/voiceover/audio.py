"""Audio DSP, asymmetric pause shaping, FFmpeg normalization, and lip-sync extraction."""

from __future__ import annotations

import math
from pathlib import Path
import re
import subprocess
from typing import Any

import numpy as np
import soundfile as sf

from .gates import strip_inline_tags_with_map
from .schema import AudioConfig


def count_spoken_units(text: str) -> int:
    """Estimate spoken Chinese character equivalents for pacing metrics."""
    clean, _ = strip_inline_tags_with_map(text)
    cjk = len(re.findall(r"[\u4e00-\u9fff]", clean))
    eng_words = len(re.findall(r"[A-Za-z0-9]+", clean))
    return cjk + round(eng_words * 1.5)


def trim_silence(
    audio: np.ndarray,
    sr: int,
    head_pad: float = 0.04,
    tail_pad: float = 0.22,
    rms_ratio: float = 0.015,
    min_thresh: float = 0.0015,
) -> np.ndarray:
    """Trim leading and trailing dead air while preserving soft vowel tails."""
    if len(audio) == 0:
        return audio
    rms_all = float(np.sqrt(np.mean(audio.astype(np.float64) ** 2)))
    win = max(1, int(0.02 * sr))
    n_frames = len(audio) // win
    if n_frames < 3:
        return audio
    frames = audio[: n_frames * win].reshape(n_frames, win)
    env = np.sqrt(np.mean(frames.astype(np.float64) ** 2, axis=1))
    thresh = max(min_thresh, rms_all * rms_ratio)
    active = np.where(env >= thresh)[0]
    if len(active) == 0:
        return audio
    start_sample = max(0, int(active[0] * win - head_pad * sr))
    end_sample = min(len(audio), int((active[-1] + 1) * win + tail_pad * sr))
    trimmed = audio[start_sample:end_sample].copy()
    fade_in = min(len(trimmed) // 4, int(0.01 * sr))
    fade_out = min(len(trimmed) // 4, int(0.035 * sr))
    if fade_in > 1:
        trimmed[:fade_in] *= np.linspace(0.0, 1.0, fade_in, dtype=np.float32)
    if fade_out > 1:
        taper = 0.5 * (1.0 + np.cos(np.linspace(0.0, np.pi, fade_out, dtype=np.float64)))
        trimmed[-fade_out:] *= taper.astype(np.float32)
    return trimmed


def find_silence_runs(
    audio: np.ndarray,
    sr: int,
    thresh: float = 0.0035,
    min_dur: float = 0.28,
) -> list[tuple[int, int]]:
    """Return (start_sample, end_sample) spans where 10ms frame peak stays below thresh."""
    win = max(1, int(0.01 * sr))
    hop = win
    n = len(audio) // hop
    if n == 0:
        return []
    frames = np.abs(audio[: n * hop].reshape(n, hop))
    peak = frames.max(axis=1)
    silent = peak < thresh
    runs: list[tuple[int, int]] = []
    in_run = False
    start_idx = 0
    for idx, is_sil in enumerate(silent):
        if is_sil and not in_run:
            in_run = True
            start_idx = idx
        elif not is_sil and in_run:
            in_run = False
            if (idx - start_idx) * 0.01 >= min_dur:
                runs.append((start_idx * hop, idx * hop))
    if in_run and (n - start_idx) * 0.01 >= min_dur:
        runs.append((start_idx * hop, n * hop))
    return runs


def cap_internal_pauses_asymmetric(
    audio: np.ndarray,
    sr: int,
    thresh: float = 0.0035,
    max_pause: float = 0.28,
    keep_left: float = 0.18,
    keep_right: float = 0.08,
    xfade_sec: float = 0.020,
) -> np.ndarray:
    """Cap long internal pauses asymmetrically so vowel tails on the left stay intact."""
    runs = find_silence_runs(audio, sr, thresh=thresh, min_dur=max_pause + 0.02)
    edge_guard = int(0.15 * sr)
    internal = [(s, e) for s, e in runs if s > edge_guard and e < len(audio) - edge_guard]
    if not internal:
        return audio

    kl = int(round(keep_left * sr))
    kr = int(round(keep_right * sr))
    xfade = max(1, int(round(xfade_sec * sr)))
    pieces: list[np.ndarray] = []
    cursor = 0
    for s, e in internal:
        cut_start = s + kl
        cut_end = e - kr
        if cut_end <= cut_start + xfade:
            continue
        left = audio[cursor:cut_start].copy()
        right_head = audio[cut_end : cut_end + xfade].copy()
        if len(left) >= xfade and len(right_head) == xfade:
            weights = np.linspace(0.0, 1.0, xfade, dtype=np.float32)
            left[-xfade:] = left[-xfade:] * (1.0 - weights) + right_head * weights
            pieces.append(left)
            cursor = cut_end + xfade
        else:
            pieces.append(left)
            cursor = cut_end
    pieces.append(audio[cursor:])
    return np.concatenate(pieces)


def stitch_segments(
    seg_audios: list[np.ndarray],
    sr: int,
    segment_gaps: list[float],
    tempo: float = 1.0,
    tail_pad_sec: float = 0.22,
) -> np.ndarray:
    """Stitch multiple segments with tempo-compensated silence gaps and trailing pad."""
    if not seg_audios:
        return np.array([], dtype=np.float32)
    parts: list[np.ndarray] = []
    for idx, seg_audio in enumerate(seg_audios):
        if idx > 0:
            gap_base = segment_gaps[idx - 1] if idx - 1 < len(segment_gaps) else 0.26
            gap_sec = max(0.0, gap_base * tempo)
            if gap_sec > 0:
                parts.append(np.zeros(int(round(gap_sec * sr)), dtype=np.float32))
        parts.append(seg_audio.astype(np.float32, copy=False))
    if tail_pad_sec > 0:
        parts.append(np.zeros(int(round(tail_pad_sec * tempo * sr)), dtype=np.float32))
    return np.concatenate(parts)


def build_ffmpeg_filter(audio_cfg: AudioConfig, tempo: float | None = None) -> str:
    """Build the FFmpeg audio conditioning, tempo, and EBU R128 loudness filtergraph."""
    effective_tempo = audio_cfg.tempo if tempo is None else tempo
    filters = [
        f"aresample={audio_cfg.sample_rate}",
        f"highpass=f={audio_cfg.highpass_hz}",
        f"equalizer=f={audio_cfg.eq_warm_freq}:t=q:w=1.2:g={audio_cfg.eq_warm_gain}",
        f"equalizer=f={audio_cfg.eq_deess_freq}:t=q:w=2.0:g={audio_cfg.eq_deess_gain}",
    ]
    if abs(effective_tempo - 1.0) > 1e-4:
        filters.append(f"atempo={effective_tempo:.3f}")
    filters.append(
        f"loudnorm=I={audio_cfg.target_lufs}:TP={audio_cfg.true_peak}:LRA={audio_cfg.lra}"
    )
    return ",".join(filters)


def normalize_and_tempo_ffmpeg(
    src: Path,
    dst: Path,
    audio_cfg: AudioConfig,
    tempo: float | None = None,
) -> tuple[float, int, float, float]:
    """Run FFmpeg normalization + tempo scaling and return (duration, sr, rms, peak)."""
    dst.parent.mkdir(parents=True, exist_ok=True)
    af = build_ffmpeg_filter(audio_cfg, tempo=tempo)
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-v",
            "error",
            "-i",
            str(src),
            "-af",
            af,
            "-c:a",
            "pcm_s16le",
            "-ar",
            str(audio_cfg.sample_rate),
            "-ac",
            "1",
            str(dst),
        ],
        check=True,
    )
    return measure_wav(dst)


def measure_wav(wav_path: Path) -> tuple[float, int, float, float]:
    """Read a WAV file and return (duration_sec, sample_rate, rms, peak)."""
    data, sr = sf.read(str(wav_path), dtype="float32")
    if data.ndim > 1:
        data = data.mean(axis=1)
    dur = round(len(data) / sr, 3) if sr > 0 else 0.0
    rms = round(float(np.sqrt(np.mean(data.astype(np.float64) ** 2))), 5) if len(data) > 0 else 0.0
    peak = round(float(np.abs(data).max()), 5) if len(data) > 0 else 0.0
    return dur, sr, rms, peak


def check_tail_clipping(
    audio: np.ndarray,
    sr: int,
    window_sec: float = 0.05,
    max_rms: float = 0.025,
) -> tuple[bool, float]:
    """Return (is_clipped, tail_rms) by checking energy in the final window."""
    n = min(len(audio), max(1, int(window_sec * sr)))
    if len(audio) == 0:
        return True, 0.0
    tail_rms = float(np.sqrt(np.mean(audio[-n:].astype(np.float64) ** 2)))
    return tail_rms > max_rms, tail_rms


def pad_tail_silence(
    wav_path: Path,
    target_tail_pad: float,
    units: list[dict[str, Any]],
    min_margin: float = 0.16,
) -> tuple[float, float, float]:
    """Pad trailing silence if aligned last unit ends too close to file EOF."""
    data, sr = sf.read(str(wav_path), dtype="float32")
    if data.ndim > 1:
        data = data.mean(axis=1)
    dur = len(data) / sr
    if units:
        last_end = float(units[-1]["endTime"])
        tail_margin = dur - last_end
        if tail_margin < min_margin:
            add_sec = max(0.0, target_tail_pad - tail_margin)
            add_samples = int(math.ceil(add_sec * sr))
            if add_samples > 0:
                fade = min(len(data) // 6, int(0.015 * sr))
                if fade > 1:
                    data[-fade:] *= np.linspace(1.0, 0.0, fade, dtype=np.float32)
                padded = np.concatenate([data, np.zeros(add_samples, dtype=np.float32)])
                sf.write(str(wav_path), padded, sr, subtype="PCM_16")
                data = padded
    norm_dur = round(len(data) / sr, 3)
    norm_rms = round(float(np.sqrt(np.mean(data.astype(np.float64) ** 2))), 5)
    norm_peak = round(float(np.abs(data).max()), 5)
    return norm_dur, norm_rms, norm_peak


def insert_clause_breath(
    wav_path: Path,
    violations: list[dict[str, Any]],
    pad_sec: float = 0.12,
) -> tuple[float, float, float]:
    """Splice clean short silence breath into squeezed clause boundaries."""
    data, sr = sf.read(str(wav_path), dtype="float32")
    if data.ndim > 1:
        data = data.mean(axis=1)
    mids = sorted(
        {
            round((float(v["prev"]["endTime"]) + float(v["next"]["startTime"])) / 2.0, 4)
            for v in violations
            if "prev" in v and "next" in v
        },
        reverse=True,
    )
    xfade = max(1, int(0.012 * sr))
    pad_samples = max(1, int(round(pad_sec * sr)))
    win = max(1, int(0.010 * sr))
    hop = max(1, win // 2)
    search_left = int(0.04 * sr)
    search_right = int(0.14 * sr)
    for t_mid in mids:
        raw_idx = int(round(t_mid * sr))
        lo = max(xfade, raw_idx - search_left)
        hi = min(len(data) - xfade, raw_idx + search_right)
        idx = max(xfade, min(len(data) - xfade, raw_idx))
        if hi - lo >= win:
            best_rms = float("inf")
            best_pos = idx
            pos = lo
            while pos + win <= hi:
                seg_rms = float(np.sqrt(np.mean(data[pos : pos + win].astype(np.float64) ** 2)))
                if seg_rms < best_rms:
                    best_rms = seg_rms
                    best_pos = pos + win // 2
                pos += hop
            idx = max(xfade, min(len(data) - xfade, best_pos))
        left = data[:idx].copy()
        right = data[idx:].copy()
        left[-xfade:] *= np.linspace(1.0, 0.0, xfade, dtype=np.float32)
        right[:xfade] *= np.linspace(0.0, 1.0, xfade, dtype=np.float32)
        data = np.concatenate([left, np.zeros(pad_samples, dtype=np.float32), right])
    sf.write(str(wav_path), data, sr, subtype="PCM_16")
    dur = round(len(data) / sr, 3)
    rms = round(float(np.sqrt(np.mean(data.astype(np.float64) ** 2))), 5)
    peak = round(float(np.abs(data).max()), 5)
    return dur, rms, peak


def compute_lip_frames(
    wav_path: Path,
    units: list[dict[str, Any]],
    fps: int = 30,
) -> list[int]:
    """Compute per-frame quantized mouth openness (0..3) gated by aligned speech units."""
    data, sr = sf.read(str(wav_path), dtype="float32")
    if data.ndim > 1:
        data = data.mean(axis=1)
    hop = max(1, sr // fps)
    n_frames = max(1, int(np.ceil(len(data) / hop)))
    windows = [
        (max(0.0, float(u["startTime"]) - 0.04), float(u["endTime"]) + 0.04)
        for u in units
    ]

    rms_vals = np.zeros(n_frames, dtype=np.float64)
    active_mask = np.zeros(n_frames, dtype=bool)
    for idx in range(n_frames):
        s = idx * hop
        e = min(len(data), s + hop)
        if e > s:
            seg = data[s:e].astype(np.float64)
            rms_vals[idx] = float(np.sqrt(np.mean(seg * seg)))
        t_mid = (idx + 0.5) / fps
        active_mask[idx] = any(ws <= t_mid <= we for ws, we in windows) if windows else True

    active_rms = rms_vals[active_mask & (rms_vals > 0.008)]
    p90 = float(np.percentile(active_rms, 90)) if len(active_rms) > 0 else 0.16
    p90 = max(p90, 0.04)

    raw_states: list[int] = []
    for idx in range(n_frames):
        if not active_mask[idx]:
            raw_states.append(0)
            continue
        norm = rms_vals[idx] / p90
        if norm < 0.14:
            raw_states.append(0)
        elif norm < 0.42:
            raw_states.append(1)
        elif norm < 0.78:
            raw_states.append(2)
        else:
            raw_states.append(3)

    smoothed = raw_states[:]
    for idx in range(1, n_frames - 1):
        if raw_states[idx - 1] == raw_states[idx + 1] and raw_states[idx] != raw_states[idx - 1]:
            smoothed[idx] = raw_states[idx - 1]
    return smoothed
