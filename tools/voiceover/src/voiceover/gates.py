"""Quality gates ("unit tests") for synthesized and aligned voiceover audio."""

from __future__ import annotations

from collections.abc import Iterable
from dataclasses import dataclass, field
import re
from typing import Any
import unicodedata

_DEFAULT_CONTROL_TAG_RE = re.compile(r"\[([^\]]+)\]")
_BUILTIN_SPEAKER_SLOTS = frozenset(f"[S{i}]" for i in range(10))


def _is_cjk_or_kana(ch: str) -> bool:
    code = ord(ch)
    return (
        0x3040 <= code <= 0x30FF
        or 0x3400 <= code <= 0x4DBF
        or 0x4E00 <= code <= 0x9FFF
        or 0xF900 <= code <= 0xFAFF
        or 0x20000 <= code <= 0x2CEAF
    )


def _is_space_separated_word_char(ch: str) -> bool:
    if not ch:
        return False
    cat = unicodedata.category(ch)
    return cat[0] in ("L", "N", "M") and not _is_cjk_or_kana(ch)


def has_spoken_narration(text: str) -> bool:
    """Return True when text contains at least one letter/number outside [...] tags."""
    clean, _ = strip_inline_tags_with_map(text)
    return any(unicodedata.category(ch)[0] in ("L", "N") for ch in clean)


def strip_inline_tags_with_map(text: str) -> tuple[str, list[int]]:
    """Strip [...] inline tags while preserving word boundaries, normalizing boundary spaces, and mapping source indices."""
    chars: list[str] = []
    index_map: list[int] = []
    cursor = 0
    for match in _DEFAULT_CONTROL_TAG_RE.finditer(text):
        for idx in range(cursor, match.start()):
            chars.append(text[idx])
            index_map.append(idx)
        next_pos = match.end()
        if chars and chars[-1].isspace():
            while next_pos < len(text) and text[next_pos].isspace():
                next_pos += 1
        else:
            prev_char = chars[-1] if chars else ""
            next_char = text[next_pos] if next_pos < len(text) else ""
            if _is_space_separated_word_char(prev_char) and _is_space_separated_word_char(next_char):
                chars.append(" ")
                index_map.append(match.start())
        cursor = next_pos
    for idx in range(cursor, len(text)):
        chars.append(text[idx])
        index_map.append(idx)
    return "".join(chars), index_map


def find_tag_aware_substring(text: str, sub: str, start: int = 0) -> tuple[int, int] | None:
    """Find sub in text from start, ignoring characters inside [...] tags unless sub contains complete tags."""
    if sub == "":
        return (start, start) if 0 <= start <= len(text) else None
    if "[" in sub or "]" in sub:
        rem = _DEFAULT_CONTROL_TAG_RE.sub("", sub)
        if "[" in rem or "]" in rem:
            return None
        tag_spans = [(m.start(), m.end()) for m in _DEFAULT_CONTROL_TAG_RE.finditer(text)]
        search_from = start
        while True:
            pos = text.find(sub, search_from)
            if pos < 0:
                return None
            end = pos + len(sub)
            # Reject partial overlaps with [...] spans in text.
            overlaps_partial = any(
                (ts < pos < te) or (ts < end < te)
                for ts, te in tag_spans
            )
            if not overlaps_partial:
                return pos, end
            search_from = pos + 1

    clean_text, index_map = strip_inline_tags_with_map(text)
    if not clean_text:
        return None
    clean_start: int | None = None
    for idx, orig_idx in enumerate(index_map):
        if orig_idx >= start:
            clean_start = idx
            break
    if clean_start is None:
        return None
    clean_pos = clean_text.find(sub, clean_start)
    if clean_pos < 0:
        return None
    clean_end = clean_pos + len(sub)
    return index_map[clean_pos], index_map[clean_end - 1] + 1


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
        between_clean = _DEFAULT_CONTROL_TAG_RE.sub("", between)
        gap = round(float(u1["startTime"]) - float(u0["endTime"]), 3)

        if "——" in between_clean:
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
        elif any(p in between_clean for p in ("。", "！", "？", "；")):
            if gap < min_punct_gap:
                violations.append(
                    GateViolation(
                        gate="INTER-CLAUSE-CHECK",
                        clip_id=clip_id,
                        severity="error",
                        message=(
                            f"gap={gap:.3f}s < {min_punct_gap:.3f}s at punctuation "
                            f"({u0['token']} {between_clean.strip()} {u1['token']})"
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


def _normalize_inline_tag(tag: str) -> str:
    stripped = tag.strip()
    if not stripped:
        return ""
    if stripped.startswith("[") and stripped.endswith("]"):
        return stripped
    return f"[{stripped}]"


def check_unsupported_tags(
    clip_id: str,
    text: str,
    allowed_tags: Iterable[str] | None = None,
) -> list[GateViolation]:
    """Detect inline [...] tags not in built-in speaker slots or project gates.allowedTags."""
    allowed = set(_BUILTIN_SPEAKER_SLOTS)
    for raw_tag in allowed_tags or ():
        normalized = _normalize_inline_tag(raw_tag)
        if normalized:
            allowed.add(normalized)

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
                        f"disallowed inline bracket tag {tag!r}; only speaker slots [S0]..[S9] "
                        "and tags explicitly listed in gates.allowedTags are allowed "
                        "(Breeze-TTS-2 treats [...] vocal events as free-form text with variable stability)"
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
