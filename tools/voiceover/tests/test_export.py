from pathlib import Path
import tempfile
import unittest

from voiceover.align import compute_caption_cues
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
