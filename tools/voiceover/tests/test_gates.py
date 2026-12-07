from pathlib import Path
import tempfile
import unittest

from voiceover.gates import (
    check_inter_clause,
    check_rate_bounds,
    check_segment_tails,
    check_tail_margin,
    check_unsupported_tags,
)


class QualityGatesTests(unittest.TestCase):
    def test_tail_margin_pass_and_fail(self) -> None:
        units = [{"token": "好", "start": 0, "end": 1, "startTime": 0.1, "endTime": 0.80}]
        self.assertEqual(check_tail_margin("vo-1", units, duration=1.00, min_margin=0.16), [])
        fails = check_tail_margin("vo-1", units, duration=0.90, min_margin=0.16)
        self.assertEqual(len(fails), 1)
        self.assertEqual(fails[0].gate, "TAIL-CHECK")

    def test_inter_clause_emdash_and_punctuation(self) -> None:
        text = "甲乙——丙。丁"
        units_bad = [
            {"token": "乙", "start": 1, "end": 2, "startTime": 0.2, "endTime": 0.40},
            {"token": "丙", "start": 4, "end": 5, "startTime": 0.48, "endTime": 0.65},
            {"token": "丁", "start": 6, "end": 7, "startTime": 0.72, "endTime": 0.90},
        ]
        fails = check_inter_clause("vo-1", text, units_bad, min_emdash_gap=0.16, min_punct_gap=0.12)
        self.assertEqual(len(fails), 2)

        units_ok = [
            {"token": "乙", "start": 1, "end": 2, "startTime": 0.2, "endTime": 0.40},
            {"token": "丙", "start": 4, "end": 5, "startTime": 0.58, "endTime": 0.75},
            {"token": "丁", "start": 6, "end": 7, "startTime": 0.90, "endTime": 1.10},
        ]
        self.assertEqual(check_inter_clause("vo-1", text, units_ok), [])

    def test_rate_bounds(self) -> None:
        self.assertEqual(check_rate_bounds("vo-1", 4.9, min_cps=4.5, max_cps=5.5), [])
        self.assertEqual(len(check_rate_bounds("vo-1", 3.9, min_cps=4.5, max_cps=5.5)), 1)

    def test_unsupported_tags_with_special_tokens_map(self) -> None:
        self.assertEqual(check_unsupported_tags("vo-1", "[S0]你好"), [])
        self.assertEqual(len(check_unsupported_tags("vo-1", "[laugh] 你好")), 1)
        with tempfile.TemporaryDirectory() as tmp:
            tok_file = Path(tmp) / "special_tokens_map.json"
            tok_file.write_text('{"additional_special_tokens": ["[S0]", "[custom]"]}', encoding="utf-8")
            self.assertEqual(check_unsupported_tags("vo-1", "[custom]你好", tok_file), [])

    def test_segment_tails_pass_and_fail(self) -> None:
        self.assertEqual(check_segment_tails("vo-1", []), [])
        ok = [{"index": 0, "seed": 45, "rawTailRms": 0.008, "clipped": False}]
        self.assertEqual(check_segment_tails("vo-1", ok, max_tail_rms=0.025), [])

        bad = [
            {"index": 0, "seed": 45, "rawTailRms": 0.004, "clipped": False},
            {"index": 1, "seed": 45, "rawTailRms": 0.088, "clipped": True},
        ]
        fails = check_segment_tails("vo-1", bad, max_tail_rms=0.025)
        self.assertEqual(len(fails), 1)
        self.assertEqual(fails[0].gate, "SEG-TAIL-CHECK")
        self.assertIn("segment[1]", fails[0].message)


if __name__ == "__main__":
    unittest.main()
