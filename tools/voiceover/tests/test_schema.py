import json
from pathlib import Path
import tempfile
import unittest

from voiceover.schema import ModelsConfig, load_project_spec, validate_spec
from voiceover.tts import BreezeMLXBackend


DEMO_SPEC = Path(__file__).resolve().parents[1] / "examples" / "demo" / "script.json"


class SchemaValidationTests(unittest.TestCase):
    def test_demo_spec_loads_and_passes_validation(self) -> None:
        spec = load_project_spec(DEMO_SPEC)
        self.assertEqual(len(spec.clips), 3)
        errors = validate_spec(spec)
        self.assertEqual(errors, [])

    def test_forbidden_term_detected(self) -> None:
        raw = json.loads(DEMO_SPEC.read_text(encoding="utf-8"))
        raw["clips"][0]["captionPairs"][0][1] = "全网首发单元测试"
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp) / "script.json"
            p.write_text(json.dumps(raw, ensure_ascii=False), encoding="utf-8")
            spec = load_project_spec(p)
            errors = validate_spec(spec)
            self.assertTrue(any("forbidden term" in str(e) for e in errors))

    def test_broken_caption_pair_detected(self) -> None:
        raw = json.loads(DEMO_SPEC.read_text(encoding="utf-8"))
        raw["clips"][0]["captionPairs"][0][0] = "不存在的片段"
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp) / "script.json"
            p.write_text(json.dumps(raw, ensure_ascii=False), encoding="utf-8")
            spec = load_project_spec(p)
            errors = validate_spec(spec)
            self.assertTrue(any("not found sequentially" in str(e) for e in errors))

    def test_hallucinated_control_tag_detected(self) -> None:
        raw = json.loads(DEMO_SPEC.read_text(encoding="utf-8"))
        raw["clips"][2]["ttsText"] = "[laugh] 哈哈，好啦，欢迎随时来试一试！"
        raw["clips"][2]["captionPairs"] = [[raw["clips"][2]["ttsText"], "好啦"]]
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp) / "script.json"
            p.write_text(json.dumps(raw, ensure_ascii=False), encoding="utf-8")
            spec = load_project_spec(p)
            errors = validate_spec(spec)
            self.assertTrue(any("disallowed inline bracket tag" in str(e) for e in errors))

    def test_gates_allowed_tags_loaded_and_validated(self) -> None:
        raw = json.loads(DEMO_SPEC.read_text(encoding="utf-8"))
        raw["gates"]["allowedTags"] = ["[笑]"]
        raw["clips"][2]["segments"] = ["[笑] 哈哈，好啦，欢迎随时来试一试！"]
        raw["clips"][2]["ttsText"] = "[笑] 哈哈，好啦，欢迎随时来试一试！"
        raw["clips"][2]["captionPairs"] = [["哈哈，好啦，欢迎随时来试一试！", "好啦"]]
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp) / "script.json"
            p.write_text(json.dumps(raw, ensure_ascii=False), encoding="utf-8")
            spec = load_project_spec(p)
            self.assertEqual(spec.gates.allowed_tags, ["[笑]"])
            self.assertEqual(validate_spec(spec), [])

        raw["clips"][2]["ttsText"] = "[laugh] 哈哈，好啦，欢迎随时来试一试！"
        raw["clips"][2]["captionPairs"] = [[raw["clips"][2]["ttsText"], "好啦"]]
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp) / "script.json"
            p.write_text(json.dumps(raw, ensure_ascii=False), encoding="utf-8")
            spec = load_project_spec(p)
            errors = validate_spec(spec)
            self.assertTrue(any("disallowed inline bracket tag" in str(e) for e in errors))

        raw_bad = json.loads(DEMO_SPEC.read_text(encoding="utf-8"))
        raw_bad["gates"]["allowedTags"] = "[笑]"
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp) / "script.json"
            p.write_text(json.dumps(raw_bad, ensure_ascii=False), encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "gates.allowedTags"):
                load_project_spec(p)

    def test_tag_only_clip_and_tag_body_caption_rejected_in_preflight(self) -> None:
        raw = json.loads(DEMO_SPEC.read_text(encoding="utf-8"))
        raw["gates"]["allowedTags"] = ["[笑]"]
        raw["clips"] = [
            {
                "id": "vo-tag-only",
                "scene": "s01",
                "ttsText": "[笑]",
                "captionPairs": [["[笑]", ""]],
            }
        ]
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp) / "script.json"
            p.write_text(json.dumps(raw, ensure_ascii=False), encoding="utf-8")
            spec = load_project_spec(p)
            errors = validate_spec(spec)
            self.assertTrue(any("must contain spoken narration" in str(e) for e in errors))

        raw["clips"] = [
            {
                "id": "vo-tag-body",
                "scene": "s01",
                "ttsText": "[笑]吧",
                "captionPairs": [["笑", "笑"]],
            }
        ]
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp) / "script.json"
            p.write_text(json.dumps(raw, ensure_ascii=False), encoding="utf-8")
            spec = load_project_spec(p)
            errors = validate_spec(spec)
            self.assertTrue(any("not found sequentially" in str(e) for e in errors))

        raw["clips"] = [
            {
                "id": "vo-tag-only-seg",
                "scene": "s01",
                "ttsText": "你好",
                "segments": ["[S0]", "[笑]"],
                "captionPairs": [["你好", "你好"]],
            }
        ]
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp) / "script.json"
            p.write_text(json.dumps(raw, ensure_ascii=False), encoding="utf-8")
            spec = load_project_spec(p)
            errors = validate_spec(spec)
            self.assertTrue(any("segments[0]" in str(e) and "spoken narration" in str(e) for e in errors))
            self.assertTrue(any("segments[1]" in str(e) and "spoken narration" in str(e) for e in errors))

        raw["clips"] = [
            {
                "id": "vo-partial-bracket",
                "scene": "s01",
                "ttsText": "[笑]吧",
                "captionPairs": [["[笑", "笑"]],
            }
        ]
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp) / "script.json"
            p.write_text(json.dumps(raw, ensure_ascii=False), encoding="utf-8")
            spec = load_project_spec(p)
            errors = validate_spec(spec)
            self.assertTrue(any("not found sequentially" in str(e) for e in errors))

        raw["clips"] = [
            {
                "id": "vo-tag-only-caption",
                "scene": "s01",
                "ttsText": "[笑]吧",
                "captionPairs": [["[笑]", "（笑）"], ["吧", "吧"]],
            }
        ]
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp) / "script.json"
            p.write_text(json.dumps(raw, ensure_ascii=False), encoding="utf-8")
            spec = load_project_spec(p)
            errors = validate_spec(spec)
            self.assertTrue(any("spoken narration beyond [...] tags" in str(e) for e in errors))

        raw["clips"] = [
            {
                "id": "vo-unicode-ext-b",
                "scene": "s01",
                "ttsText": "[笑]𠮷",
                "captionPairs": [["𠮷", "𠮷"]],
            }
        ]
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp) / "script.json"
            p.write_text(json.dumps(raw, ensure_ascii=False), encoding="utf-8")
            spec = load_project_spec(p)
            self.assertEqual(validate_spec(spec), [])

        raw["clips"] = [
            {
                "id": "vo-space-spanning-caption",
                "scene": "s01",
                "ttsText": "hello [笑] world",
                "captionPairs": [["hello world", "Hello World"]],
            }
        ]
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp) / "script.json"
            p.write_text(json.dumps(raw, ensure_ascii=False), encoding="utf-8")
            spec = load_project_spec(p)
            self.assertEqual(validate_spec(spec), [])

    def test_duplicate_clip_ids_detected(self) -> None:
        raw = json.loads(DEMO_SPEC.read_text(encoding="utf-8"))
        raw["clips"][1]["id"] = raw["clips"][0]["id"]
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp) / "script.json"
            p.write_text(json.dumps(raw, ensure_ascii=False), encoding="utf-8")
            spec = load_project_spec(p)
            errors = validate_spec(spec)
            self.assertTrue(any("duplicate clip id" in str(e) for e in errors))

    def test_segment_gaps_mismatch_detected(self) -> None:
        raw = json.loads(DEMO_SPEC.read_text(encoding="utf-8"))
        raw["clips"][0]["segmentGaps"] = [0.2, 0.3]
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp) / "script.json"
            p.write_text(json.dumps(raw, ensure_ascii=False), encoding="utf-8")
            spec = load_project_spec(p)
            errors = validate_spec(spec)
            self.assertTrue(any("segmentGaps" in str(e) for e in errors))

    def test_require_ref_audio_loads_and_guards_empty_anchor(self) -> None:
        raw = json.loads(DEMO_SPEC.read_text(encoding="utf-8"))
        raw["models"]["requireRefAudio"] = True
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp) / "script.json"
            p.write_text(json.dumps(raw, ensure_ascii=False), encoding="utf-8")
            spec = load_project_spec(p)
            self.assertTrue(spec.models.require_ref_audio)

        with tempfile.TemporaryDirectory() as tmp:
            fake_model = Path(tmp) / "fake-tts"
            fake_model.mkdir()
            with self.assertRaisesRegex(ValueError, "requireRefAudio"):
                BreezeMLXBackend(
                    ModelsConfig(
                        tts_model=str(fake_model),
                        require_ref_audio=True,
                    )
                )


if __name__ == "__main__":
    unittest.main()
