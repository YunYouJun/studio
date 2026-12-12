from contextlib import redirect_stdout
from io import StringIO
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from voiceover.cli import main
from voiceover.pipeline import build_project, check_manifest
from voiceover.tts import MockTTSBackend, TTSResult


DEMO_SPEC = Path(__file__).resolve().parents[1] / "examples" / "demo" / "script.json"


class PipelineEndToEndTests(unittest.TestCase):
    def test_json_check_respects_the_project_thresholds(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            spec = json.loads(DEMO_SPEC.read_text(encoding="utf-8"))
            spec["gates"]["minTailMargin"] = 5
            script = root / "script.json"
            script.write_text(json.dumps(spec), encoding="utf-8")
            (root / "line.wav").write_bytes(b"audio")
            manifest = root / "voice-manifest.json"
            manifest.write_text(json.dumps({"clips": [{
                "id": "line", "path": "line.wav", "duration": 2,
                "units": [{"endTime": 1}],
            }]}), encoding="utf-8")
            stdout = StringIO()
            with redirect_stdout(stdout):
                status = main(["check", str(manifest), "--spec", str(script), "--json"])
            self.assertEqual(status, 1)
            violation, = json.loads(stdout.getvalue())["violations"]
            self.assertEqual(violation["gate"], "TAIL-CHECK")
            self.assertEqual(violation["clipId"], "line")

    def test_full_build_check_and_only_hot_reload(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            out_dir = Path(tmp) / "out"
            manifest = build_project(
                DEMO_SPEC,
                backend="mock",
                output_override=out_dir,
            )

            self.assertEqual(len(manifest["clips"]), 3)
            self.assertGreater(manifest["totalVoiceDuration"], 5.0)

            manifest_path = out_dir / "voice-manifest.json"
            srt_path = out_dir / "voiceover.srt"
            self.assertTrue(manifest_path.exists())
            self.assertTrue(srt_path.exists())
            self.assertIn("JSON 规范", srt_path.read_text(encoding="utf-8"))

            for clip in manifest["clips"]:
                wav = out_dir / clip["path"]
                self.assertTrue(wav.exists(), f"missing WAV: {wav}")
                self.assertGreater(len(clip["units"]), 0)
                self.assertGreater(len(clip["captionCues"]), 0)
                self.assertGreater(len(clip["lipFrames"]), 10)
                self.assertTrue(all(v in (0, 1, 2, 3) for v in clip["lipFrames"]))

            violations = check_manifest(manifest_path)
            self.assertEqual(violations, [])

            # Single-clip --only hot reload keeps untouched clips identical
            before_hashes = {c["id"]: c["sha256"] for c in manifest["clips"]}
            raw_spec = json.loads(DEMO_SPEC.read_text(encoding="utf-8"))
            raw_spec["clips"][1]["segments"] = [
                "今天正式开源通用配音杰森规范。",
                "改了一句台词，一秒热更新所有字幕和口型。",
            ]
            raw_spec["clips"][1]["ttsText"] = (
                "今天正式开源通用配音杰森规范——改了一句台词，一秒热更新所有字幕和口型。"
            )
            raw_spec["clips"][1]["captionPairs"] = [
                ["今天正式开源通用配音杰森规范——", "今天开源通用配音 JSON 规范——"],
                ["改了一句台词，一秒热更新所有字幕和口型。", "改一句台词，热更新所有字幕和口型。"],
            ]
            custom_spec = Path(tmp) / "script.json"
            custom_spec.write_text(json.dumps(raw_spec, ensure_ascii=False), encoding="utf-8")

            updated = build_project(
                custom_spec,
                only_ids={"vo-02-pronounce"},
                backend="mock",
                output_override=out_dir,
            )
            after_hashes = {c["id"]: c["sha256"] for c in updated["clips"]}
            self.assertEqual(after_hashes["vo-01-hook"], before_hashes["vo-01-hook"])
            self.assertEqual(after_hashes["vo-03-closing"], before_hashes["vo-03-closing"])
            self.assertNotEqual(after_hashes["vo-02-pronounce"], before_hashes["vo-02-pronounce"])
            self.assertEqual(check_manifest(manifest_path), [])

    def test_segment_selection_rejects_shorter_tail_clipped_candidate(self) -> None:
        mock = MockTTSBackend()

        class ClippedSeedFakeBackend:
            def synthesize_segment(self, *, text, instruct, seed, tts_params):
                res = mock.synthesize_segment(text, instruct, seed, tts_params)
                if seed == 45:
                    # Simulate shorter EOS-truncated clip that ends abruptly loud
                    cut = max(int(0.4 * res.sample_rate), len(res.audio) - int(0.4 * res.sample_rate))
                    clipped = res.audio[:cut].copy()
                    clipped[-int(0.08 * res.sample_rate) :] = 0.25
                    return TTSResult(audio=clipped, sample_rate=res.sample_rate, token_count=res.token_count, seed=seed)
                return res

            def close(self) -> None:
                return None

        with tempfile.TemporaryDirectory() as tmp:
            out_dir = Path(tmp) / "out"
            with patch("voiceover.pipeline._create_tts_backend", return_value=ClippedSeedFakeBackend()):
                manifest = build_project(
                    DEMO_SPEC,
                    backend="mock",
                    output_override=out_dir,
                )
            clip1 = [c for c in manifest["clips"] if c["id"] == "vo-01-hook"][0]
            self.assertNotEqual(clip1["seed"], 45)

    def test_segment_tail_cushion_auto_heals_period_eos_cutoff(self) -> None:
        mock = MockTTSBackend()

        class PeriodCutoffBackend:
            def synthesize_segment(self, *, text, instruct, seed, tts_params):
                res = mock.synthesize_segment(text, instruct, seed, tts_params)
                if text.rstrip().endswith("。"):
                    clipped = res.audio.copy()
                    clipped[-int(0.08 * res.sample_rate) :] = 0.25
                    return TTSResult(
                        audio=clipped,
                        sample_rate=res.sample_rate,
                        token_count=res.token_count,
                        seed=seed,
                    )
                return res

            def close(self) -> None:
                return None

        with tempfile.TemporaryDirectory() as tmp:
            out_dir = Path(tmp) / "out"
            with patch("voiceover.pipeline._create_tts_backend", return_value=PeriodCutoffBackend()):
                manifest = build_project(
                    DEMO_SPEC,
                    backend="mock",
                    output_override=out_dir,
                )
            clip1 = [c for c in manifest["clips"] if c["id"] == "vo-01-hook"][0]
            self.assertTrue(clip1["segmentTails"])
            self.assertTrue(all(not s["clipped"] for s in clip1["segmentTails"]))
            self.assertTrue(any(s["cushionApplied"] for s in clip1["segmentTails"]))
            self.assertEqual(check_manifest(out_dir / "voice-manifest.json"), [])

    def test_segment_tail_check_blocks_unrecoverable_clip(self) -> None:
        mock = MockTTSBackend()

        class AlwaysClippedBackend:
            def synthesize_segment(self, *, text, instruct, seed, tts_params):
                res = mock.synthesize_segment(text, instruct, seed, tts_params)
                clipped = res.audio.copy()
                clipped[-int(0.08 * res.sample_rate) :] = 0.25
                return TTSResult(
                    audio=clipped,
                    sample_rate=res.sample_rate,
                    token_count=res.token_count,
                    seed=seed,
                )

            def close(self) -> None:
                return None

        with tempfile.TemporaryDirectory() as tmp:
            out_dir = Path(tmp) / "out"
            with patch("voiceover.pipeline._create_tts_backend", return_value=AlwaysClippedBackend()):
                with self.assertRaisesRegex(RuntimeError, "SEG-TAIL-CHECK"):
                    build_project(
                        DEMO_SPEC,
                        backend="mock",
                        output_override=out_dir,
                    )

    def test_allowlisted_inline_tag_preserves_alignment_and_cues(self) -> None:
        raw = json.loads(DEMO_SPEC.read_text(encoding="utf-8"))
        raw["gates"]["allowedTags"] = ["[笑]"]
        raw["clips"] = [
            {
                "id": "vo-01-tag",
                "scene": "s01-tag",
                "preset": "warm",
                "segments": ["[笑] 先别划走", "[笑] 我们现在开始。"],
                "segmentGaps": [0.28],
                "ttsText": "[笑] 先别划走——[笑] 我们现在开始。",
                "captionPairs": [
                    ["先别划走——", "先别划走——"],
                    ["我们现在开始。", "我们现在开始。"],
                ],
                "seed": 45,
            }
        ]
        with tempfile.TemporaryDirectory() as tmp:
            spec_path = Path(tmp) / "script.json"
            out_dir = Path(tmp) / "out"
            spec_path.write_text(json.dumps(raw, ensure_ascii=False), encoding="utf-8")
            manifest = build_project(
                spec_path,
                backend="mock",
                output_override=out_dir,
            )
            self.assertEqual(check_manifest(out_dir / "voice-manifest.json"), [])
            clip = manifest["clips"][0]
            self.assertEqual([u["token"] for u in clip["units"]], list("先别划走我们现在开始"))
            for unit in clip["units"]:
                self.assertEqual(
                    clip["ttsText"][unit["start"] : unit["end"]],
                    unit["token"],
                )
            cues = clip["captionCues"]
            self.assertEqual(len(cues), 2)
            self.assertEqual(cues[0]["text"], "先别划走——")
            self.assertEqual(cues[1]["text"], "我们现在开始。")
            self.assertLessEqual(cues[0]["startOffset"], cues[0]["endOffset"])
            self.assertLessEqual(cues[0]["endOffset"], cues[1]["startOffset"])
            self.assertLessEqual(cues[1]["startOffset"], cues[1]["endOffset"])
            self.assertGreater(cues[1]["startOffset"], float(clip["units"][3]["endTime"]))


if __name__ == "__main__":
    unittest.main()
