from pathlib import Path
import tempfile
from types import SimpleNamespace
import unittest

from voiceover.align import MockAlignerBackend, Qwen3ForcedAlignerBackend, compute_caption_cues
from voiceover.export import export_srt, format_srt_timestamp


class ExportTests(unittest.TestCase):
    def test_compute_caption_cues_maps_dual_track(self) -> None:
        align_text = "今天开源杰森规范——欢迎试用。"
        pairs = [
            ("今天开源杰森规范——", "今天开源 JSON 规范——"),
            ("欢迎试用。", "欢迎试用！"),
        ]
        units = [
            {"token": "今", "start": 0, "end": 1, "startTime": 0.10, "endTime": 0.25},
            {"token": "范", "start": 7, "end": 8, "startTime": 0.85, "endTime": 1.00},
            {"token": "欢", "start": 10, "end": 11, "startTime": 1.25, "endTime": 1.40},
            {"token": "用", "start": 13, "end": 14, "startTime": 1.60, "endTime": 1.75},
        ]
        cues = compute_caption_cues(align_text, pairs, units, duration=2.0)
        self.assertEqual(len(cues), 2)
        self.assertEqual(cues[0]["text"], "今天开源 JSON 规范——")
        self.assertEqual(cues[1]["text"], "欢迎试用！")
        self.assertLessEqual(cues[0]["endOffset"], cues[1]["startOffset"])
        self.assertLessEqual(cues[1]["endOffset"], 2.0)

    def test_qwen_wrapper_and_cues_preserve_latin_word_boundaries_across_tags(self) -> None:
        class FakeQwenModel:
            def __init__(self) -> None:
                self.seen_texts: list[str] = []

            def generate(self, audio: str, text: str, language: str = "Chinese"):  # noqa: ARG002
                self.seen_texts.append(text)
                return [
                    SimpleNamespace(text="hello", start_time=0.10, end_time=0.45),
                    SimpleNamespace(text="world", start_time=0.55, end_time=0.95),
                ]

        fake_model = FakeQwenModel()
        aligner = Qwen3ForcedAlignerBackend.__new__(Qwen3ForcedAlignerBackend)
        aligner._model = fake_model

        for tts_text in ("hello[笑] world", "hello[笑]world", "hello [笑] world"):
            units = aligner.align(Path("dummy.wav"), tts_text, language="English")
            self.assertEqual([u["token"] for u in units], ["hello", "world"])
            for u in units:
                self.assertEqual(tts_text[u["start"] : u["end"]], u["token"])
            cues = compute_caption_cues(
                tts_text,
                [("hello", "Hello"), ("world", "World")],
                units,
                duration=1.2,
            )
            self.assertEqual(cues[0]["startOffset"], 0.06)
            self.assertEqual(cues[0]["endOffset"], 0.52)
            self.assertEqual(cues[1]["startOffset"], 0.55)
            self.assertEqual(cues[1]["endOffset"], 1.07)

        self.assertEqual(fake_model.seen_texts, ["hello world", "hello world", "hello world"])

        cues_spanning = compute_caption_cues(
            "hello [笑] world",
            [("hello world", "Hello World")],
            aligner.align(Path("dummy.wav"), "hello [笑] world", language="English"),
            duration=1.2,
        )
        self.assertEqual(cues_spanning[0]["startOffset"], 0.06)
        self.assertEqual(cues_spanning[0]["endOffset"], 1.07)

        class FakeAccentedModel:
            def __init__(self) -> None:
                self.seen_texts: list[str] = []

            def generate(self, audio: str, text: str, language: str = "English"):  # noqa: ARG002
                self.seen_texts.append(text)
                return [
                    SimpleNamespace(text="café", start_time=0.10, end_time=0.45),
                    SimpleNamespace(text="noir", start_time=0.55, end_time=0.95),
                ]

        accented_model = FakeAccentedModel()
        accented_aligner = Qwen3ForcedAlignerBackend.__new__(Qwen3ForcedAlignerBackend)
        accented_aligner._model = accented_model
        accented_units = accented_aligner.align(Path("dummy.wav"), "café[笑]noir", language="English")
        self.assertEqual(accented_model.seen_texts, ["café noir"])
        self.assertEqual([u["token"] for u in accented_units], ["café", "noir"])
        for u in accented_units:
            self.assertEqual("café[笑]noir"[u["start"] : u["end"]], u["token"])

        mock_aligner = MockAlignerBackend()
        with tempfile.TemporaryDirectory() as tmp:
            import numpy as np
            import soundfile as sf

            wav = Path(tmp) / "latin.wav"
            sf.write(str(wav), np.zeros(24000, dtype=np.float32), 24000)
            units = mock_aligner.align(wav, "hello[笑]world", language="English")
            self.assertEqual([u["token"] for u in units], ["hello", "world"])
            for u in units:
                self.assertEqual("hello[笑]world"[u["start"] : u["end"]], u["token"])

    def test_caption_matching_skips_tag_body_with_same_character(self) -> None:
        tts_text = "[笑]笑吧"
        units = [
            {"token": "笑", "start": 3, "end": 4, "startTime": 0.40, "endTime": 0.65},
            {"token": "吧", "start": 4, "end": 5, "startTime": 0.65, "endTime": 0.85},
        ]
        cues = compute_caption_cues(
            tts_text,
            [("笑", "笑"), ("吧", "吧")],
            units,
            duration=2.0,
        )
        self.assertEqual(cues[0]["startOffset"], 0.36)
        self.assertEqual(cues[0]["endOffset"], 0.65)
        self.assertEqual(cues[1]["startOffset"], 0.65)
        self.assertEqual(cues[1]["endOffset"], 1.05)

    def test_format_srt_timestamp_and_export(self) -> None:
        self.assertEqual(format_srt_timestamp(0.0), "00:00:00,000")
        self.assertEqual(format_srt_timestamp(65.432), "00:01:05,432")

        clips = [
            {
                "id": "vo-1",
                "duration": 2.5,
                "captionCues": [{"text": "第一句", "startOffset": 0.1, "endOffset": 1.8}],
            },
            {
                "id": "vo-2",
                "duration": 2.0,
                "captionCues": [{"text": "第二句", "startOffset": 0.2, "endOffset": 1.5}],
            },
        ]
        with tempfile.TemporaryDirectory() as tmp:
            srt = export_srt(clips, Path(tmp) / "out.srt")
            content = srt.read_text(encoding="utf-8")
            self.assertIn("00:00:00,100 --> 00:00:01,800", content)
            self.assertIn("00:00:02,700 --> 00:00:04,000", content)
            self.assertIn("第二句", content)


if __name__ == "__main__":
    unittest.main()
