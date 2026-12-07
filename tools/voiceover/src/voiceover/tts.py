"""TTS synthesis backends (Breeze-TTS-2 MLX + deterministic mock backend)."""

from __future__ import annotations

from dataclasses import dataclass
import gc
import os
from pathlib import Path
import re
from typing import Protocol

import numpy as np

from .schema import ModelsConfig, TTSParams


@dataclass
class TTSResult:
    audio: np.ndarray
    sample_rate: int
    token_count: int
    seed: int


class TTSBackend(Protocol):
    def synthesize_segment(
        self,
        text: str,
        instruct: str,
        seed: int,
        tts_params: TTSParams,
    ) -> TTSResult:
        ...

    def close(self) -> None:
        ...


class BreezeMLXBackend:
    """Offline Apple Silicon MLX backend for Breeze-TTS-2-bf16."""

    def __init__(self, models: ModelsConfig) -> None:
        self.models = models
        if models.offline:
            os.environ["HF_HUB_OFFLINE"] = "1"
            os.environ["TRANSFORMERS_OFFLINE"] = "1"

        model_dir = Path(models.tts_model)
        if not model_dir.exists():
            raise FileNotFoundError(
                f"Breeze-TTS-2 model directory not found: {model_dir}. "
                "Set models.ttsModel in your script spec or VOICEOVER_TTS_MODEL env var."
            )
        if bool(models.ref_audio) != bool(models.ref_text):
            raise ValueError("models.refAudio and models.refText must be supplied together.")
        if models.require_ref_audio and not models.ref_audio:
            raise ValueError(
                "models.requireRefAudio is true, but models.refAudio / VOICEOVER_REF_AUDIO is empty; "
                "set refAudio and refText to lock speaker timbre."
            )
        if models.ref_audio:
            ref_path = Path(models.ref_audio)
            if not ref_path.exists():
                raise FileNotFoundError(f"Reference audio file not found: {models.ref_audio}")
            print(f"[VOICE-ANCHOR] locked refAudio={ref_path.name}", flush=True)
        else:
            print(
                "[VOICE-ANCHOR WARN] running without refAudio (timbre may vary across segments/seeds)",
                flush=True,
            )

        import mlx.core as mx  # type: ignore[import-not-found]
        from mlx_audio.tts.utils import load as load_tts  # type: ignore[import-not-found]

        self._mx = mx
        self._model = load_tts(model_dir, strict=True)

    def synthesize_segment(
        self,
        text: str,
        instruct: str,
        seed: int,
        tts_params: TTSParams,
    ) -> TTSResult:
        if self._model is None:
            raise RuntimeError("BreezeMLXBackend has already been closed.")

        chunks: list[np.ndarray] = []
        token_count = 0
        sample_rate = 24000
        ref_audio = self.models.ref_audio or None
        ref_text = self.models.ref_text or None

        for result in self._model.generate(
            text=text,
            instruct=instruct,
            ref_audio=ref_audio,
            ref_text=ref_text,
            cfg_scale=tts_params.cfg_scale,
            seed=seed,
            temperature=tts_params.temperature,
            top_p=tts_params.top_p,
            top_k=tts_params.top_k,
            max_tokens=tts_params.max_tokens,
            stream=False,
        ):
            self._mx.eval(result.audio)
            chunks.append(np.asarray(result.audio, dtype=np.float32).reshape(-1))
            token_count += int(result.token_count)
            sample_rate = int(result.sample_rate)

        audio = np.concatenate(chunks) if chunks else np.array([], dtype=np.float32)
        if len(audio) == 0 or not np.isfinite(audio).all():
            raise RuntimeError(f"TTS model produced empty or invalid audio for text: {text!r}")

        return TTSResult(
            audio=audio,
            sample_rate=sample_rate,
            token_count=token_count,
            seed=seed,
        )

    def close(self) -> None:
        if self._model is not None:
            del self._model
            self._model = None
        gc.collect()
        try:
            self._mx.clear_cache()
        except Exception:
            pass


_SPLIT_CLAUSE_RE = re.compile(r"(——|[。！？；，、：])")


class MockTTSBackend:
    """Deterministic zero-GPU synthetic speech backend for CI, unit tests, and dry runs."""

    def __init__(self, sample_rate: int = 24000, chars_per_sec: float = 4.9) -> None:
        self.sample_rate = sample_rate
        self.chars_per_sec = chars_per_sec

    def _synth_voiced(self, n_samples: int, seed: int, phase_offset: float) -> np.ndarray:
        t = np.arange(n_samples, dtype=np.float64) / self.sample_rate
        f0 = 210.0 + (seed % 7) * 6.0
        wave = 0.22 * np.sin(2.0 * np.pi * f0 * t + phase_offset)
        wave += 0.11 * np.sin(2.0 * np.pi * (2.0 * f0) * t)
        wave += 0.05 * np.sin(2.0 * np.pi * (3.0 * f0) * t)
        mod = 0.72 + 0.28 * np.sin(2.0 * np.pi * 5.2 * t)
        out = (wave * mod).astype(np.float32)
        fade = min(len(out) // 4, int(0.015 * self.sample_rate))
        if fade > 1:
            out[:fade] *= np.linspace(0.0, 1.0, fade, dtype=np.float32)
            out[-fade:] *= np.linspace(1.0, 0.0, fade, dtype=np.float32)
        return out

    def synthesize_segment(
        self,
        text: str,
        instruct: str,  # noqa: ARG002
        seed: int,
        tts_params: TTSParams,  # noqa: ARG002
    ) -> TTSResult:
        tokens = _SPLIT_CLAUSE_RE.split(re.sub(r"\[[^\]]+\]", "", text))
        parts: list[np.ndarray] = [np.zeros(int(0.03 * self.sample_rate), dtype=np.float32)]
        spoken_chars = 0
        phase = 0.0

        for idx, part in enumerate(tokens):
            if not part:
                continue
            if _SPLIT_CLAUSE_RE.fullmatch(part):
                if part in ("——", "。", "！", "？", "；"):
                    # Long enough (>0.30s) to exercise asymmetric internal pause capping.
                    parts.append(np.zeros(int(0.36 * self.sample_rate), dtype=np.float32))
                else:
                    parts.append(np.zeros(int(0.08 * self.sample_rate), dtype=np.float32))
                continue

            cjk = len(re.findall(r"[\u4e00-\u9fff]", part))
            eng = len(re.findall(r"[A-Za-z0-9]+", part))
            units_est = max(1, cjk + round(eng * 1.5))
            spoken_chars += units_est
            dur_sec = max(0.18, units_est / self.chars_per_sec)
            n_samples = int(round(dur_sec * self.sample_rate))
            parts.append(self._synth_voiced(n_samples, seed + idx, phase))
            phase += 0.4

        parts.append(np.zeros(int(0.05 * self.sample_rate), dtype=np.float32))
        audio = np.concatenate(parts)
        return TTSResult(
            audio=audio,
            sample_rate=self.sample_rate,
            token_count=max(20, spoken_chars * 8),
            seed=seed,
        )

    def close(self) -> None:
        return None
