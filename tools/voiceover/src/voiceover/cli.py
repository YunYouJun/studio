"""Command-line interface for studio-voiceover."""

from __future__ import annotations

import argparse
import json
from pathlib import Path
import sys
from typing import Sequence

from .pipeline import build_project, check_manifest, validate_project
from .schema import load_project_spec


def _starter_template() -> dict:
    return {
        "version": 1,
        "output": {
            "outDir": "build/audio",
            "rawDir": "build/raw",
            "manifest": "build/voice-manifest.json",
            "srt": "build/voiceover.srt",
        },
        "models": {
            "offline": True,
            "language": "Chinese",
        },
        "ttsParams": {
            "cfgScale": 3.8,
            "temperature": 0.78,
            "topP": 0.92,
            "topK": 40,
            "baseSeed": 45,
            "maxTokens": 700,
        },
        "pause": {
            "thresh": 0.0035,
            "maxPause": 0.28,
            "keepLeft": 0.18,
            "keepRight": 0.08,
            "xfadeSec": 0.02,
            "defaultSegmentGap": 0.26,
            "tailPadSec": 0.22,
        },
        "audio": {
            "tempo": 1.06,
            "sampleRate": 48000,
            "highpassHz": 85,
            "targetLufs": -16.0,
            "truePeak": -1.5,
            "lra": 8.0,
            "lipSyncFps": 30,
        },
        "gates": {
            "minTailMargin": 0.16,
            "minEmdashGap": 0.16,
            "minPunctGap": 0.12,
        },
        "voiceAnchor": "轻盈自然的年轻普通话，吐字清晰干脆，句间轻松换气不拖音。",
        "presets": {
            "conversational": "像和老朋友面对面分享一个有趣的小作品，节奏明快自然。",
            "warm": "语速略微放缓半拍，温暖收尾留出余韵。",
        },
        "forbiddenTerms": [],
        "clips": [
            {
                "id": "vo-01",
                "scene": "opening",
                "preset": "conversational",
                "segments": [
                    "先别划走！今天聊聊怎么把配音脚本写成单元测试。",
                    "从念经吞字到自动对轴，其实只差几步工程化处理。",
                ],
                "segmentGaps": [0.28],
                "ttsText": "先别划走！今天聊聊怎么把配音脚本写成单元测试——从念经吞字到自动对轴，其实只差几步工程化处理。",
                "captionPairs": [
                    ["先别划走！今天聊聊怎么把配音脚本写成单元测试——", "先别划走！把配音脚本写成「单元测试」——"],
                    ["从念经吞字到自动对轴，其实只差几步工程化处理。", "从念经吞字到自动对轴，只需这几步。"],
                ],
                "instruct": "开场亮眼吸睛，破折号后干净利落接出主题。",
                "seeds": [45, 47],
            }
        ],
    }


def _cmd_validate(args: argparse.Namespace) -> int:
    spec_path = Path(args.spec)
    errors = validate_project(spec_path)
    if errors:
        print(f"Validation failed ({len(errors)} error(s)):", file=sys.stderr)
        for err in errors:
            print(f"  - {err}", file=sys.stderr)
        return 1
    print(f"OK: {spec_path} passed static validation.")
    return 0


def _cmd_build(args: argparse.Namespace) -> int:
    only_ids = set(args.only) if args.only else None
    out_override = Path(args.out_dir) if args.out_dir else None
    try:
        build_project(
            Path(args.spec),
            only_ids=only_ids,
            reuse_wav=args.reuse_wav,
            auto_heal=not args.no_auto_heal,
            keep_raw=args.keep_raw,
            backend=args.backend,
            export_srt_flag=not args.no_srt,
            output_override=out_override,
        )
    except Exception as exc:
        print(f"Build failed: {exc}", file=sys.stderr)
        return 1
    return 0


def _cmd_check(args: argparse.Namespace) -> int:
    base_dir = Path(args.base_dir) if args.base_dir else None
    gates = load_project_spec(Path(args.spec)).gates if args.spec else None
    violations = check_manifest(
        Path(args.manifest),
        base_dir=base_dir,
        min_tail_margin=gates.min_tail_margin if gates else args.min_tail_margin,
        min_emdash_gap=gates.min_emdash_gap if gates else args.min_emdash_gap,
        min_punct_gap=gates.min_punct_gap if gates else args.min_punct_gap,
        max_tail_rms=min(gates.max_tail_rms, 0.025) if gates else 0.025,
    )
    if args.json:
        print(json.dumps({"violations": [
            {"gate": v.gate, "clipId": v.clip_id, "message": v.message}
            for v in violations
        ]}, ensure_ascii=False))
        return int(bool(violations))
    if violations:
        print(f"Check failed ({len(violations)} violation(s)):", file=sys.stderr)
        for v in violations:
            print(f"  - {v.format_line()}", file=sys.stderr)
        return 1
    print(f"OK: {args.manifest} passed all quality gates.")
    return 0


def _cmd_init(args: argparse.Namespace) -> int:
    target = Path(args.target)
    out_file = target / "script.json" if target.is_dir() or not target.suffix else target
    if out_file.exists() and not args.force:
        print(f"Refusing to overwrite existing file: {out_file} (pass --force)", file=sys.stderr)
        return 1
    out_file.parent.mkdir(parents=True, exist_ok=True)
    out_file.write_text(json.dumps(_starter_template(), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Created starter spec: {out_file}")
    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="voiceover",
        description="Local MLX voiceover synthesis, pause shaping, forced alignment, and quality gates.",
    )
    sub = parser.add_subparsers(dest="command", required=True)

    p_val = sub.add_parser("validate", help="Run static schema, banned-copy, and tag checks on a spec.")
    p_val.add_argument("spec", help="Path to script.json or script.yaml")
    p_val.set_defaults(func=_cmd_validate)

    p_build = sub.add_parser("build", help="Synthesize, condition, align, gate, and export manifest + SRT.")
    p_build.add_argument("spec", help="Path to script.json or script.yaml")
    p_build.add_argument("--only", nargs="+", help="Rebuild only the specified clip IDs")
    p_build.add_argument("--reuse-wav", action="store_true", help="Reuse existing normalized WAVs without running TTS")
    p_build.add_argument("--no-auto-heal", action="store_true", help="Fail immediately instead of inserting breath/tail silence")
    p_build.add_argument("--keep-raw", action="store_true", help="Keep raw intermediate per-segment WAV files")
    p_build.add_argument(
        "--backend",
        choices=("breeze-mlx", "mock"),
        default="breeze-mlx",
        help="Synthesis & alignment backend (default: breeze-mlx)",
    )
    p_build.add_argument("--no-srt", action="store_true", help="Skip generating the combined .srt file")
    p_build.add_argument("--out-dir", help="Override output directory for audio, manifest, and SRT")
    p_build.set_defaults(func=_cmd_build)

    p_check = sub.add_parser("check", help="Verify an existing voice-manifest.json and WAV hashes.")
    p_check.add_argument("manifest", help="Path to voice-manifest.json")
    p_check.add_argument("--json", action="store_true", help="Return structured gate violations")
    p_check.add_argument("--spec", help="Use the project's build thresholds instead of CLI defaults")
    p_check.add_argument("--base-dir", help="Optional base directory for resolving relative WAV paths")
    p_check.add_argument("--min-tail-margin", type=float, default=0.16)
    p_check.add_argument("--min-emdash-gap", type=float, default=0.16)
    p_check.add_argument("--min-punct-gap", type=float, default=0.12)
    p_check.set_defaults(func=_cmd_check)

    p_init = sub.add_parser("init", help="Create a starter declarative script.json file.")
    p_init.add_argument("target", nargs="?", default="script.json", help="Target directory or script.json path")
    p_init.add_argument("--force", action="store_true", help="Overwrite if target already exists")
    p_init.set_defaults(func=_cmd_init)

    return parser


def main(argv: Sequence[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    return int(args.func(args))
