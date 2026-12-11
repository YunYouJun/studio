from pathlib import Path
import tempfile
import unittest

import numpy as np
import soundfile as sf

from voiceover.audio import (
    cap_internal_pauses_asymmetric,
    check_tail_clipping,
    compute_lip_frames,
    count_spoken_units,
    insert_clause_breath,
    pad_tail_silence,
    stitch_segments,
    trim_silence,
)


class AudioDSPTests(unittest.TestCase):
    def test_count_spoken_units(self) -> None:
        self.assertEqual(count_spoken_units("你好世界"), 4)
        self.assertEqual(count_spoken_units("[S0]你好 JSON"), 2 + round(1 * 1.5))
        self.assertEqual(count_spoken_units("hello[笑]world"), count_spoken_units("hello world"))

    def test_trim_silence_preserves_soft_vowel_tails(self) -> None:
        sr = 24000
        lead = np.zeros(int(0.30 * sr), dtype=np.float32)
        t_loud = np.arange(int(0.40 * sr), dtype=np.float32) / sr
        loud = (0.30 * np.sin(2.0 * np.pi * 220.0 * t_loud)).astype(np.float32)
        # Soft decaying vowel tail (~0.02 RMS) that must not be chopped
        t_soft = np.arange(int(0.16 * sr), dtype=np.float32) / sr
        soft = (0.028 * np.sin(2.0 * np.pi * 220.0 * t_soft) * np.linspace(1.0, 0.25, len(t_soft))).astype(np.float32)
        trail = np.zeros(int(0.50 * sr), dtype=np.float32)
        trimmed = trim_silence(np.concatenate([lead, loud, soft, trail]), sr, head_pad=0.04, tail_pad=0.20)
        # Expect preserved duration: 0.04 + 0.40 + 0.16 + 0.20 = ~0.80s (definitely >= 0.72s)
        self.assertGreaterEqual(len(trimmed) / sr, 0.72)

    def test_trim_silence_removes_excess_edges(self) -> None:
        sr = 24000
        lead = np.zeros(int(0.50 * sr), dtype=np.float32)
        t = np.arange(int(0.40 * sr), dtype=np.float32) / sr
        tone = (0.25 * np.sin(2.0 * np.pi * 220.0 * t)).astype(np.float32)
        trail = np.zeros(int(0.60 * sr), dtype=np.float32)
        trimmed = trim_silence(np.concatenate([lead, tone, trail]), sr, head_pad=0.04, tail_pad=0.16)
        self.assertLess(len(trimmed) / sr, 0.70)
        self.assertGreater(len(trimmed) / sr, 0.50)

    def test_cap_internal_pauses_asymmetric_preserves_left_margin(self) -> None:
        sr = 24000
        t = np.arange(int(0.30 * sr), dtype=np.float32) / sr
        tone = (0.25 * np.sin(2.0 * np.pi * 220.0 * t)).astype(np.float32)
        long_silence = np.zeros(int(0.60 * sr), dtype=np.float32)
        audio = np.concatenate([tone, long_silence, tone])
        capped = cap_internal_pauses_asymmetric(
            audio,
            sr,
            thresh=0.0035,
            max_pause=0.28,
            keep_left=0.18,
            keep_right=0.08,
            xfade_sec=0.020,
        )
        # Original duration: 0.30 + 0.60 + 0.30 = 1.20s
        # New silence should be ~0.18 + 0.08 - 0.02 = 0.24s => total ~0.84s
        capped_dur = len(capped) / sr
        self.assertAlmostEqual(capped_dur, 0.84, delta=0.05)

        # Verify left margin of ~0.18s after first tone (at 0.30s) remains quiet, not cut at 0.08s
        left_slice = capped[int(0.32 * sr) : int(0.46 * sr)]
        self.assertLess(float(np.abs(left_slice).max()), 0.01)

    def test_stitch_segments_scales_gaps_by_tempo(self) -> None:
        sr = 24000
        seg = np.ones(int(0.20 * sr), dtype=np.float32) * 0.1
        stitched = stitch_segments([seg, seg], sr, [0.30], tempo=1.10, tail_pad_sec=0.20)
        expected_sec = 0.20 + 0.30 * 1.10 + 0.20 + 0.20 * 1.10
        self.assertAlmostEqual(len(stitched) / sr, expected_sec, delta=0.002)

    def test_check_tail_clipping_and_pad_tail_silence(self) -> None:
        sr = 24000
        tone = np.ones(int(0.30 * sr), dtype=np.float32) * 0.2
        clipped, rms = check_tail_clipping(tone, sr)
        self.assertTrue(clipped)
        self.assertGreater(rms, 0.035)

        with tempfile.TemporaryDirectory() as tmp:
            wav = Path(tmp) / "clip.wav"
            sf.write(str(wav), tone, sr, subtype="PCM_16")
            dur, _, _ = pad_tail_silence(
                wav,
                target_tail_pad=0.22,
                units=[{"token": "测", "start": 0, "end": 1, "startTime": 0.02, "endTime": 0.28}],
                min_margin=0.16,
            )
            self.assertGreaterEqual(dur - 0.28, 0.16)

    def test_insert_clause_breath_widens_gap(self) -> None:
        sr = 24000
        tone = np.ones(int(0.50 * sr), dtype=np.float32) * 0.15
        with tempfile.TemporaryDirectory() as tmp:
            wav = Path(tmp) / "clause.wav"
            sf.write(str(wav), tone, sr, subtype="PCM_16")
            violations = [
                {
                    "prev": {"token": "a", "endTime": 0.24},
                    "next": {"token": "b", "startTime": 0.28},
                }
            ]
            dur, _, _ = insert_clause_breath(wav, violations, pad_sec=0.12)
            self.assertAlmostEqual(dur, 0.62, delta=0.01)

    def test_compute_lip_frames_quantized_and_smoothed(self) -> None:
        sr = 48000
        t = np.arange(int(0.60 * sr), dtype=np.float32) / sr
        speech = (0.25 * np.sin(2.0 * np.pi * 220.0 * t)).astype(np.float32)
        silence = np.zeros(int(0.40 * sr), dtype=np.float32)
        with tempfile.TemporaryDirectory() as tmp:
            wav = Path(tmp) / "lip.wav"
            sf.write(str(wav), np.concatenate([speech, silence]), sr, subtype="PCM_16")
            units = [{"token": "好", "start": 0, "end": 1, "startTime": 0.0, "endTime": 0.55}]
            frames = compute_lip_frames(wav, units, fps=30)
            self.assertGreater(len(frames), 25)
            self.assertTrue(all(f in (0, 1, 2, 3) for f in frames))
            self.assertGreater(max(frames[:15]), 0)
            self.assertEqual(frames[-1], 0)


if __name__ == "__main__":
    unittest.main()
