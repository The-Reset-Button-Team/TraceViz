"""Event -> animation recipes, mirroring ``src/render/recipes.ts``.

The TS side decides which recipe a step uses and sends
``{kind, durationMs, easing}`` in every CinemaFrame. Python supplies the
per-kind motion parameters (lift px, arc amplitude, ...) and applies them as
``transform`` (translate/scale) and ``opacity`` only, per docs/DESIGN.md.
"""

from __future__ import annotations

import math
import re
from dataclasses import dataclass
from typing import Any, Mapping

RecipeKind = str
EASING = "cubic-bezier(0.2, 0, 0, 1)"
BASE_DURATION_MS = 220


@dataclass(frozen=True)
class Motion:
    dx: float = 0.0
    dy: float = 0.0
    scale: float = 1.0
    opacity: float = 1.0


IDENTITY = Motion()


@dataclass(frozen=True)
class RecipeParams:
    kind: RecipeKind
    duration_ms: int = BASE_DURATION_MS
    easing: str = EASING
    lift_px: float = 6.0
    arc_amplitude: float = 14.0
    shift_px: float = 8.0
    pulse_from: float = 0.45
    fade_from: float = 0.6


# Defaults mirror RECIPES in src/render/recipes.ts. The script's own recipe
# kind/duration/easing always wins; these only supply presentation constants.
DEFAULT_PARAMS: Mapping[str, RecipeParams] = {
    "none": RecipeParams("none", 0),
    "lift": RecipeParams("lift", lift_px=6.0),
    "arc": RecipeParams("arc", duration_ms=320, arc_amplitude=14.0),
    "pulse": RecipeParams("pulse", pulse_from=0.45),
    "fade": RecipeParams("fade", fade_from=0.6),
    "shift": RecipeParams("shift", shift_px=8.0),
    "reassign": RecipeParams("reassign"),
}


RECIPES_BY_EVENT: Mapping[str, RecipeParams] = {
    "compare": DEFAULT_PARAMS["lift"],
    "swap": DEFAULT_PARAMS["arc"],
    "read": RecipeParams("lift", lift_px=3.0),
    "write": DEFAULT_PARAMS["pulse"],
    "mark_sorted": RecipeParams("fade", fade_from=0.6),
    "set_range": RecipeParams("pulse", pulse_from=0.35),
    "probe": RecipeParams("pulse", pulse_from=0.4),
    "found": RecipeParams("pulse", pulse_from=0.4),
    "not_found": RecipeParams("fade", fade_from=0.5),
    "enqueue": DEFAULT_PARAMS["shift"],
    "dequeue": DEFAULT_PARAMS["shift"],
    "visit": RecipeParams("pulse", pulse_from=0.4),
    "discover": RecipeParams("pulse", pulse_from=0.5),
    "checkpoint": RecipeParams("none", 0),
    "call": DEFAULT_PARAMS["shift"],
    "return": DEFAULT_PARAMS["shift"],
    "alloc": RecipeParams("fade", fade_from=0.0),
    "set_next": DEFAULT_PARAMS["reassign"],
    "set_head": DEFAULT_PARAMS["reassign"],
    "read_next": RecipeParams("lift", lift_px=3.0),
    "read_value": RecipeParams("lift", lift_px=3.0),
    "push": DEFAULT_PARAMS["shift"],
    "pop": DEFAULT_PARAMS["shift"],
}


def recipe_for(event_type: str | None) -> RecipeParams:
    if event_type is None:
        return DEFAULT_PARAMS["none"]
    return RECIPES_BY_EVENT.get(event_type, DEFAULT_PARAMS["none"])


_CUBIC_RE = re.compile(
    r"cubic-bezier\(\s*([-0-9.]+)\s*,\s*([-0-9.]+)\s*,\s*([-0-9.]+)\s*,\s*([-0-9.]+)\s*\)"
)


def _cubic_bezier(x1: float, y1: float, x2: float, y2: float, x: float) -> float:
    if x <= 0:
        return 0.0
    if x >= 1:
        return 1.0

    def sample(t: float, a: float, b: float) -> float:
        mt = 1.0 - t
        return 3.0 * mt * mt * t * a + 3.0 * mt * t * t * b + t * t * t

    low, high = 0.0, 1.0
    for _ in range(40):
        mid = (low + high) / 2.0
        if sample(mid, x1, x2) < x:
            low = mid
        else:
            high = mid
    t = (low + high) / 2.0
    return sample(t, y1, y2)


def ease(progress: float, easing: str) -> float:
    """Normalise an easing function to the [0, 1] interval."""
    p = min(1.0, max(0.0, progress))
    match = _CUBIC_RE.fullmatch(easing.strip())
    if match:
        x1, y1, x2, y2 = (float(group) for group in match.groups())
        return _cubic_bezier(x1, y1, x2, y2, p)
    name = easing.strip().lower()
    if name == "linear":
        return p
    if name in {"ease-in", "easein"}:
        return p * p
    if name in {"ease-out", "easeout"}:
        return 1.0 - (1.0 - p) * (1.0 - p)
    if name in {"ease-in-out", "easeinout", "ease"}:
        return p * p * (3.0 - 2.0 * p)
    # Unknown easing degrades to a smoothstep; never fails a render.
    return p * p * (3.0 - 2.0 * p)


def frame_recipe(frame: Mapping[str, Any]) -> RecipeParams:
    """Read ``frame.recipe`` and fill in per-kind motion constants."""
    raw = frame.get("recipe") or {}
    kind = str(raw.get("kind", "none"))
    base = DEFAULT_PARAMS.get(kind, DEFAULT_PARAMS["none"])
    duration = int(raw.get("durationMs", base.duration_ms))
    easing = str(raw.get("easing", base.easing))
    event = frame.get("event")
    event_type = event.get("type") if isinstance(event, Mapping) else None
    fallback = recipe_for(event_type if isinstance(event_type, str) else None)
    return RecipeParams(
        kind=kind,
        duration_ms=max(0, duration),
        easing=easing or base.easing,
        lift_px=base.lift_px if base.lift_px else fallback.lift_px,
        arc_amplitude=base.arc_amplitude,
        shift_px=base.shift_px,
        pulse_from=base.pulse_from,
        fade_from=base.fade_from,
    )


def motion_for(params: RecipeParams, progress: float) -> Motion:
    """Transform/opacity motion at eased recipe progress in [0, 1].

    Nothing here changes width/height/layout keys: the design contract allows
    only translate/scale (transform) and opacity.
    """
    t = ease(progress, params.easing)
    kind = params.kind
    if kind == "lift":
        return Motion(dy=-params.lift_px * math.sin(math.pi * t))
    if kind == "arc":
        # Peak at the midpoint; the entity travels and settles.
        return Motion(dy=-params.arc_amplitude * math.sin(math.pi * t))
    if kind == "pulse":
        bump = math.sin(math.pi * t)
        return Motion(scale=1.0 + 0.06 * bump, opacity=1.0 - 0.15 * bump)
    if kind == "fade":
        return Motion(opacity=params.fade_from + (1.0 - params.fade_from) * t)
    if kind == "shift":
        return Motion(dx=params.shift_px * (1.0 - t))
    if kind == "reassign":
        return Motion(
            dx=params.shift_px * 0.5 * (1.0 - t),
            dy=-3.0 * (1.0 - t),
            scale=1.0 + 0.02 * (1.0 - t),
            opacity=0.85 + 0.15 * t,
        )
    return IDENTITY
