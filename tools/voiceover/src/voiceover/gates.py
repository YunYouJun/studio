"""Quality gates ("unit tests") for synthesized and aligned voiceover audio."""

from __future__ import annotations

from dataclasses import dataclass, field
import json
from pathlib import Path
import re
from typing import Any

_DEFAULT_CONTROL_TAG_RE = re.compile(r"\[([^\]]+)\]")
_BUILTIN_ALLOWED_TAGS = {f"[S{i}]" for i in range(10)}


@dataclass
class GateViolation:
    gate: str
    clip_id: str
    severity: str  # "error" | "warning"
    message: str
    details: dict[str, Any] = field(default_factory=dict)

    def format_line(self) -> str:
        return f"[{self.gate}] ({self.severity.upper()}) {self.clip_id}: {self.message}"


def check_tail_margin(
    clip_id: str,
    units: list[dict[str, Any]],
    duration: float,
    min_margin: float = 0.16,
) -> list[GateViolation]:
    """Verify the final aligned spoken unit leaves enough trailing silence."""
    if not units:
        return [
            GateViolation(
                gate="TAIL-CHECK",
                clip_id=clip_id,
                severity="error",
                message="zero aligned units",
                details={"duration": duration},
            )
        ]

    last_end = float(units[-1]["endTime"])
    tail_margin = round(duration - last_end, 3)
    if tail_margin < min_margin:
        return [
            GateViolation(
                gate="TAIL-CHECK",
                clip_id=clip_id,
                severity="error",
                message=f"trailing margin={tail_margin:.3f}s < {min_margin:.3f}s",
                details={
                    "duration": duration,
                    "lastEnd": last_end,
                    "tailMargin": tail_margin,
                    "minMargin": min_margin,
                },
            )
        ]
    return []


def check_inter_clause(
    clip_id: str,
    align_text: str,
    units: list[dict[str, Any]],
    min_emdash_gap: float = 0.16,
    min_punct_gap: float = 0.12,
) -> list[GateViolation]:
    """Verify pauses across em-dashes and major punctuation are not squeezed."""
    violations: list[GateViolation] = []
    if len(units) < 2:
        return violations

    for idx in range(len(units) - 1):
        u0 = units[idx]
        u1 = units[idx + 1]
        between = align_text[int(u0["end"]) : int(u1["start"])]
        gap = round(float(u1["startTime"]) - float(u0["endTime"]), 3)

        if "——" in between:
            if gap < min_emdash_gap:
                violations.append(
                    GateViolation(
                        gate="INTER-CLAUSE-CHECK",
                        clip_id=clip_id,
                        severity="error",
                        message=(
                            f"gap={gap:.3f}s < {min_emdash_gap:.3f}s at em-dash "
                            f"({u0['token']} —— {u1['token']})"
                        ),
                        details={
                            "between": between,
                            "gap": gap,
                            "threshold": min_emdash_gap,
                            "prev": u0,
                            "next": u1,
                        },
                    )
                )
        elif any(p in between for p in ("。", "！", "？", "；")):
            if gap < min_punct_gap:
                violations.append(
                    GateViolation(
                        gate="INTER-CLAUSE-CHECK",
                        clip_id=clip_id,
                        severity="error",
                        message=(
                            f"gap={gap:.3f}s < {min_punct_gap:.3f}s at punctuation "
                            f"({u0['token']} {between.strip()} {u1['token']})"
                        ),
                        details={
                            "between": between,
                            "gap": gap,
                            "threshold": min_punct_gap,
                            "prev": u0,
                            "next": u1,
                        },
                    )
                )
    return violations


def check_rate_bounds(
    clip_id: str,
    char_per_sec: float,
    min_cps: float | None = None,
    max_cps: float | None = None,
) -> list[GateViolation]:
    """Check spoken rate (characters per second) against optional bounds."""
    violations: list[GateViolation] = []
    if min_cps is not None and char_per_sec < min_cps:
        violations.append(
            GateViolation(
                gate="RATE-CHECK",
                clip_id=clip_id,
                severity="warning",
                message=f"rate={char_per_sec:.2f} 字/s < min {min_cps:.2f} 字/s",
                details={"charPerSec": char_per_sec, "minCps": min_cps},
            )
        )
    if max_cps is not None and char_per_sec > max_cps:
        violations.append(
            GateViolation(
                gate="RATE-CHECK",
                clip_id=clip_id,
                severity="warning",
                message=f"rate={char_per_sec:.2f} 字/s > max {max_cps:.2f} 字/s",
                details={"charPerSec": char_per_sec, "maxCps": max_cps},
            )
        )
    return violations


def _load_allowed_special_tokens(special_tokens_path: Path | None) -> set[str]:
    allowed = set(_BUILTIN_ALLOWED_TAGS)
    if special_tokens_path is None or not special_tokens_path.exists():
        return allowed
    try:
        data = json.loads(special_tokens_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return allowed

    for val in data.values():
        if isinstance(val, str) and val.startswith("[") and val.endswith("]"):
            allowed.add(val)
        elif isinstance(val, list):
            for item in val:
                if isinstance(item, str) and item.startswith("[") and item.endswith("]"):
                    allowed.add(item)
                elif isinstance(item, dict):
                    content = item.get("content")
                    if isinstance(content, str) and content.startswith("[") and content.endswith("]"):
                        allowed.add(content)
    return allowed


def check_unsupported_tags(
    clip_id: str,
    text: str,
    special_tokens_path: Path | None = None,
) -> list[GateViolation]:
    """Detect hallucinated inline control tags such as [laugh] or [sigh]."""
    allowed = _load_allowed_special_tokens(special_tokens_path)
    violations: list[GateViolation] = []
    for match in _DEFAULT_CONTROL_TAG_RE.finditer(text):
        tag = match.group(0)
        if tag not in allowed:
            violations.append(
                GateViolation(
                    gate="TAG-CHECK",
                    clip_id=clip_id,
                    severity="error",
                    message=(
                        f"unsupported inline control tag {tag!r}; "
                        "Breeze-TTS-2 only supports [S0]..[S9] and <instruction> cues"
                    ),
                    details={"tag": tag, "allowed": sorted(allowed)},
                )
            )
    return violations


def check_segment_tails(
    clip_id: str,
    segment_tails: list[dict[str, Any]],
    max_tail_rms: float = 0.025,
) -> list[GateViolation]:
    """Verify every synthesized segment's raw tail energy decayed below max_tail_rms."""
    violations: list[GateViolation] = []
    for idx, seg in enumerate(segment_tails):
        raw_tail_rms = float(seg.get("rawTailRms", 0.0))
        clipped = bool(seg.get("clipped")) or raw_tail_rms > max_tail_rms
        if clipped:
            seg_index = seg.get("index", idx)
            violations.append(
                GateViolation(
                    gate="SEG-TAIL-CHECK",
                    clip_id=clip_id,
                    severity="error",
                    message=(
                        f"segment[{seg_index}] raw tail RMS={raw_tail_rms:.4f} > {max_tail_rms:.4f} "
                        "(abrupt EOS cutoff)"
                    ),
                    details=dict(seg),
                )
            )
    return violations
