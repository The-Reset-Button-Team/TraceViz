"""Turn a CinemaScript into a deterministic per-frame draw plan.

This is the only place where Python interpolates between SceneViews. Both the
Pillow and Manim backends consume the same ``PlannedFrame`` list, so the two
renderers draw identical geometry.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Mapping, Sequence

from .recipes import ease, frame_recipe, motion_for
from .scenes.geometry import Element, clone_element, scene_geometry
from .schemas import CinemaScript, script_payload
from .timing import SegmentTiming, schedule

_ACTIVE_STATES = {
    "active",
    "compare",
    "swap",
    "visit",
    "found",
    "unreachable",
}


@dataclass(frozen=True)
class PlannedFrame:
    index: int
    seq: int | None
    ts_ms: int
    step_index: int
    elements: tuple[Element, ...]
    caption: str
    event_type: str | None
    state_hash: str | None


@dataclass(frozen=True)
class FramePlan:
    width: int
    height: int
    theme: str
    provenance: Mapping[str, Any]
    frames: tuple[PlannedFrame, ...]
    frame_count: int
    duration_ms: int
    event_times_ms: tuple[tuple[int, int], ...]
    timing: SegmentTiming


def _lerp(a: float, b: float, t: float) -> float:
    return a + (b - a) * t


def _blend_element(previous: Element | None, target: Element, t: float) -> Element:
    if previous is None or previous.kind != target.kind:
        return clone_element(target, opacity=target.opacity * t)
    opacity = _lerp(previous.opacity, target.opacity, t)
    if target.kind == "line":
        return clone_element(
            target,
            x=_lerp(previous.x, target.x, t),
            y=_lerp(previous.y, target.y, t),
            x2=_lerp(previous.x2, target.x2, t),
            y2=_lerp(previous.y2, target.y2, t),
            opacity=opacity,
        )
    return clone_element(
        target,
        x=_lerp(previous.x, target.x, t),
        y=_lerp(previous.y, target.y, t),
        opacity=opacity,
    )


def _interpolate(
    previous: Sequence[Element], target: Sequence[Element], t: float
) -> list[Element]:
    if t >= 0.999:
        return [clone_element(element) for element in target]
    previous_by_id = {element.id: element for element in previous}
    target_ids = {element.id for element in target}
    blended = [
        _blend_element(previous_by_id.get(element.id), element, t)
        for element in target
    ]
    for element in previous:
        if element.id not in target_ids:
            blended.append(clone_element(element, opacity=element.opacity * (1.0 - t)))
    return blended


def _apply_motion(
    elements: Sequence[Element],
    changed_ids: set[str],
    motion: Any,
) -> tuple[Element, ...]:
    if not changed_ids:
        return tuple(elements)
    out: list[Element] = []
    for element in elements:
        if element.id not in changed_ids:
            out.append(element)
            continue
        if element.kind == "line":
            out.append(
                clone_element(
                    element,
                    x=element.x + motion.dx,
                    y=element.y + motion.dy,
                    x2=element.x2 + motion.dx,
                    y2=element.y2 + motion.dy,
                    opacity=_clamp(element.opacity * motion.opacity),
                )
            )
        else:
            out.append(
                clone_element(
                    element,
                    x=element.x + motion.dx,
                    y=element.y + motion.dy,
                    scale=element.scale * motion.scale,
                    opacity=_clamp(element.opacity * motion.opacity),
                )
            )
    return tuple(out)


def _clamp(value: float) -> float:
    return max(0.0, min(1.0, value))


def _changed_ids(
    frame: Mapping[str, Any], elements: Sequence[Element]
) -> set[str]:
    declared = {str(value) for value in (frame.get("changedIds") or [])}
    if declared:
        # Only ids actually present in this scene matter.
        present = {element.id for element in elements}
        return declared & present
    return {
        element.id
        for element in elements
        if element.state in _ACTIVE_STATES and element.role in {"value", "edge"}
    }


def build_frame_plan(script: CinemaScript | Mapping[str, Any]) -> FramePlan:
    payload = script_payload(script) if isinstance(script, CinemaScript) else dict(script)
    canvas = payload.get("canvas") or {}
    width = int(canvas.get("width", 1280))
    height = int(canvas.get("height", 720))
    theme = str(payload.get("theme", "light"))
    provenance = payload.get("provenance") or {}
    frames: Sequence[Mapping[str, Any]] = payload.get("frames") or []
    timing = schedule(frames)

    if not frames:
        blank = Element(
            id="plan:blank",
            kind="text",
            x=width / 2,
            y=height * 0.5,
            text="",
            role="label",
            size=max(10.0, height * 0.03),
            opacity=0.0,
        )
        planned = tuple(
            PlannedFrame(
                index=scheduled.index,
                seq=None,
                ts_ms=scheduled.ts_ms,
                step_index=-1,
                elements=(blank,),
                caption="",
                event_type=None,
                state_hash=None,
            )
            for scheduled in timing.frames
        )
        return FramePlan(
            width=width,
            height=height,
            theme=theme,
            provenance=provenance,
            frames=planned,
            frame_count=timing.frame_count,
            duration_ms=timing.duration_ms,
            event_times_ms=timing.event_times_ms,
            timing=timing,
        )

    targets = [
        scene_geometry(frame.get("scene") or {}, width, height, theme)
        for frame in frames
    ]
    planned_frames: list[PlannedFrame] = []
    for scheduled in timing.frames:
        step_index = scheduled.step_index
        frame = frames[step_index]
        target = targets[step_index]
        previous = targets[step_index - 1] if step_index > 0 else target
        params = frame_recipe(frame)
        duration = max(1, int(frame.get("durationMs", 1)))
        fraction = 1.0 if params.kind == "none" else min(
            1.0, params.duration_ms / duration
        )
        if params.kind == "none" or fraction <= 0:
            blend_t = 1.0
            recipe_t = 1.0
        else:
            recipe_t = min(1.0, scheduled.progress / fraction)
            blend_t = ease(recipe_t, params.easing)
        elements = _interpolate(previous, target, blend_t)
        changed = _changed_ids(frame, elements)
        motion = motion_for(params, recipe_t)
        elements = _apply_motion(elements, changed, motion)
        event = frame.get("event") or {}
        planned_frames.append(
            PlannedFrame(
                index=scheduled.index,
                seq=int(frame.get("seq", step_index)),
                ts_ms=scheduled.ts_ms,
                step_index=step_index,
                elements=elements,
                caption=str(frame.get("narration", "")),
                event_type=event.get("type") if isinstance(event, Mapping) else None,
                state_hash=str(frame.get("stateHash", "")) or None,
            )
        )

    return FramePlan(
        width=width,
        height=height,
        theme=theme,
        provenance=provenance,
        frames=tuple(planned_frames),
        frame_count=timing.frame_count,
        duration_ms=timing.duration_ms,
        event_times_ms=timing.event_times_ms,
        timing=timing,
    )
