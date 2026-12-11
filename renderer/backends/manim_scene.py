"""Manim scene that consumes the shared FramePlan.

This is the "3blue1brown" backend: instead of adding and removing one still
mobject per 1/30s frame, it groups the plan by semantic step and plays a real
Manim ``Transform`` between the previous and next scene. New entities FadeIn,
removed entities FadeOut, and the narration caption morphs in the same
``AnimationGroup``. The Python side still only interpolates the SceneViews
computed by TypeScript; it never decides algorithm state.
"""

from __future__ import annotations

import textwrap
from typing import Any

from manim import (  # type: ignore[import-not-found]
    Arrow,
    Circle,
    FadeIn,
    FadeOut,
    Line,
    RoundedRectangle,
    Scene,
    Text,
    Transform,
    VGroup,
    config,
    smooth,
)

FONT_UI = "Inter"
FONT_MONO = "JetBrains Mono"
_ACTIVE_STATES = {"active", "compare", "swap", "visit"}


def _to_manim(x: float, y: float, width: float, height: float) -> list[float]:
    frame_width = float(config.frame_width)
    frame_height = float(config.frame_height)
    return [
        (x / width - 0.5) * frame_width,
        (0.5 - y / height) * frame_height,
        0.0,
    ]


def _text(content: str, size: float, mono: bool, color: str) -> Text:
    font = FONT_MONO if mono else FONT_UI
    font_size = max(14.0, size * 1.32)
    try:
        return Text(content, font=font, font_size=font_size, color=color)
    except Exception:  # pragma: no cover - missing font fallback
        return Text(content, font_size=font_size, color=color)


def _position_text(label: Text, x: float, y: float, width: float, height: float, align: str) -> None:
    anchor = _to_manim(x, y, width, height)
    label.move_to(anchor)
    if align == "left":
        label.shift([label.width / 2, 0.0, 0.0])
    elif align == "right":
        label.shift([-label.width / 2, 0.0, 0.0])


def _hex_to_rgb(value: str) -> tuple[int, int, int]:
    cleaned = value.lstrip("#")
    return int(cleaned[0:2], 16), int(cleaned[2:4], 16), int(cleaned[4:6], 16)


def _mix_hex(a: str, b: str, amount: float) -> str:
    amount = max(0.0, min(1.0, amount))
    ra, ga, ba = _hex_to_rgb(a)
    rb, gb, bb = _hex_to_rgb(b)
    r = int(round(ra + (rb - ra) * amount))
    g = int(round(ga + (gb - ga) * amount))
    bl = int(round(ba + (bb - ba) * amount))
    return f"#{r:02x}{g:02x}{bl:02x}"


def _can_transform(previous: Any, target: Any) -> bool:
    if type(previous) is not type(target):
        return False
    if isinstance(previous, VGroup) and isinstance(target, VGroup):
        if len(previous.submobjects) != len(target.submobjects):
            return False
        return all(
            type(a) is type(b)
            for a, b in zip(previous.submobjects, target.submobjects)
        )
    return True


class PlannedScene(Scene):  # type: ignore[misc]
    def __init__(self, data: dict[str, Any], **kwargs: Any) -> None:
        super().__init__(**kwargs)
        self.data = data

    # ---------------------------------------------------------------- elements

    def _element_mobject(self, element: dict[str, Any]) -> Any | None:
        data = self.data
        width = float(data["width"])
        height = float(data["height"])
        palette = data["palette"]
        unit = float(config.frame_width) / width
        kind = element["kind"]
        raw_opacity = max(0.0, min(1.0, float(element.get("opacity", 1.0))))
        state = str(element.get("state", "idle"))
        opacity = min(raw_opacity, 0.58) if state in {"dimmed", "unreachable"} else raw_opacity
        if opacity <= 0.01:
            return None
        scale = float(element.get("scale", 1.0))
        role = str(element.get("role", "value"))

        if role in {"pointer", "badge"}:
            if state == "found":
                color = palette["success"]
            elif state == "unreachable":
                color = palette["danger"]
            elif role == "pointer":
                color = palette["accent"]
            else:
                color = palette["danger"]
        elif state in _ACTIVE_STATES:
            color = palette["accent"]
        elif state in {"sorted", "found"}:
            color = palette["success"]
        elif state == "unreachable":
            color = palette["danger"]
        elif state == "dimmed" or role in {"index", "label"}:
            color = palette["muted"]
        else:
            color = palette["ink"]
        if element.get("color"):
            color = str(element["color"])

        if kind == "line":
            start = _to_manim(float(element["x"]), float(element["y"]), width, height)
            end = _to_manim(float(element["x2"]), float(element["y2"]), width, height)
            line_color = palette["accent"] if state in _ACTIVE_STATES else (
                str(element["color"]) if element.get("color") else palette["muted"]
            )
            stroke_w = max(2.0, (3.2 if state in _ACTIVE_STATES else 2.2) * unit * 85)
            if element.get("arrow"):
                obj: Any = Arrow(
                    start,
                    end,
                    buff=0,
                    stroke_width=stroke_w,
                    color=line_color,
                    max_tip_length_to_length_ratio=0.16,
                    tip_length=0.18,
                )
            else:
                obj = Line(start, end, stroke_width=stroke_w, color=line_color)
            obj.set_stroke(opacity=opacity)
            return obj

        if kind in {"box", "circle"}:
            box_w = float(element.get("w", 0.0)) * scale * unit
            box_h = float(element.get("h", 0.0)) * scale * unit
            center = _to_manim(float(element["x"]), float(element["y"]), width, height)
            if kind == "circle":
                obj = Circle(radius=max(0.02, box_w / 2), color=color)
            else:
                corner = min(0.14, min(box_w, box_h) * 0.18)
                obj = RoundedRectangle(
                    corner_radius=max(0.02, corner),
                    width=max(0.02, box_w),
                    height=max(0.02, box_h),
                    color=color,
                )
            obj.move_to(center)

            fill_color = palette["surface"]
            if state in _ACTIVE_STATES or state in {"sorted", "found", "unreachable"}:
                fill_color = _mix_hex(palette["surface"], color, 0.13)
            stroke_px = 3.0 if state != "idle" else 1.6
            obj.set_fill(fill_color, opacity=opacity * 0.96)
            obj.set_stroke(
                color,
                width=max(1.4, stroke_px * unit * 85),
                opacity=opacity,
            )
            text = element.get("text")
            if text:
                text_color = (
                    color
                    if role in {"value", "pointer", "badge"} or state != "idle"
                    else palette["ink"]
                )
                label = _text(
                    str(text),
                    float(element.get("size", 18.0)) * scale,
                    bool(element.get("mono")),
                    text_color,
                )
                if label.width > box_w * 0.86 and box_w > 0.05:
                    label.scale_to_fit_width(box_w * 0.86)
                if label.height > box_h * 0.72 and box_h > 0.05:
                    label.scale_to_fit_height(box_h * 0.72)
                label.move_to(center)
                label.set_opacity(opacity)
                return VGroup(obj, label)
            return obj

        if kind == "text" and element.get("text"):
            if role in {"index", "label"}:
                text_color = palette["muted"]
            else:
                text_color = color
            label = _text(
                str(element["text"]),
                float(element.get("size", 18.0)) * scale,
                bool(element.get("mono")),
                text_color,
            )
            _position_text(
                label,
                float(element["x"]),
                float(element["y"]),
                width,
                height,
                str(element.get("align", "center")),
            )
            label.set_opacity(opacity)
            return label
        return None

    def _frame_mobjects(self, frame: dict[str, Any]) -> dict[str, Any]:
        mobjects: dict[str, Any] = {}
        for element in frame.get("elements") or []:
            obj = self._element_mobject(element)
            if obj is not None:
                mobjects[str(element.get("id", len(mobjects)))] = obj
        return mobjects

    # ------------------------------------------------------------------ chrome

    def _header(self) -> list[Any]:
        data = self.data
        width = float(data["width"])
        height = float(data["height"])
        palette = data["palette"]
        provenance = data.get("provenance") or {}
        label = str(provenance.get("label", "Unverified"))[:48]
        ok = bool(provenance.get("validationOk", False))
        template = str(provenance.get("template", ""))
        run_id = str(provenance.get("runId", ""))[:10]
        margin = max(24.0, width * 0.03)

        title = _text("TraceViz Cinema", height * 0.032, False, palette["ink"])
        _position_text(title, margin, height * 0.038, width, height, "left")

        badge_color = palette["success"] if ok else palette["danger"]
        badge = _text(label, height * 0.029, False, badge_color)
        _position_text(badge, width - margin, height * 0.038, width, height, "right")

        meta_text = "  ·  ".join(part for part in (template, run_id) if part)
        mobjects: list[Any] = [title, badge]
        if meta_text:
            meta = _text(meta_text, height * 0.022, True, palette["muted"])
            _position_text(meta, margin, height * 0.082, width, height, "left")
            mobjects.append(meta)

        auth = _text(
            "authoritative: svg" + ("" if ok else "  ·  unverified"),
            height * 0.022,
            False,
            palette["muted"],
        )
        _position_text(auth, width - margin, height * 0.082, width, height, "right")
        mobjects.append(auth)

        header_line = Line(
            _to_manim(margin, height * 0.115, width, height),
            _to_manim(width - margin, height * 0.115, width, height),
            stroke_width=1.4,
            color=palette["border"],
        )
        footer_line = Line(
            _to_manim(margin, height * 0.84, width, height),
            _to_manim(width - margin, height * 0.84, width, height),
            stroke_width=1.4,
            color=palette["border"],
        )
        mobjects.extend([header_line, footer_line])

        if not ok:
            warning = _text("UNVERIFIED", height * 0.075, False, palette["danger"])
            warning.move_to(_to_manim(width / 2, height * 0.25, width, height))
            warning.set_opacity(0.22)
            mobjects.append(warning)
        return mobjects

    def _caption(self, text: str) -> Text | None:
        data = self.data
        width = float(data["width"])
        height = float(data["height"])
        cleaned = " ".join(text.split())
        if not cleaned:
            return None
        wrapped = "\n".join(textwrap.wrap(cleaned, width=56)[:2])
        caption = _text(wrapped, height * 0.036, False, data["palette"]["ink"])
        caption.move_to(_to_manim(width / 2, height * 0.92, width, height))
        max_w = float(config.frame_width) * 0.92
        if caption.width > max_w:
            caption.scale_to_fit_width(max_w)
        return caption

    # ---------------------------------------------------------------- timeline

    def _groups(self) -> list[list[dict[str, Any]]]:
        frames = self.data.get("frames") or []
        groups: list[list[dict[str, Any]]] = []
        for frame in frames:
            step = int(frame.get("step_index", frame.get("index", len(groups))))
            if groups and int(groups[-1][-1].get("step_index", -999)) == step:
                groups[-1].append(frame)
            else:
                groups.append([frame])
        return groups

    def _step_durations(self, groups: list[list[dict[str, Any]]]) -> list[float]:
        fps = max(1.0, float(self.data.get("fps", 30)))
        steps = {int(s["index"]): s for s in (self.data.get("steps") or []) if "index" in s}
        durations: list[float] = []
        for idx, group in enumerate(groups):
            step_idx = int(group[-1].get("step_index", idx))
            step = steps.get(step_idx)
            if step is not None:
                ms = max(0, int(step["end_ms"]) - int(step["start_ms"]))
                durations.append(max(1.0 / fps, ms / 1000.0))
            else:
                durations.append(max(1.0 / fps, len(group) / fps))
        return durations

    def construct(self) -> None:
        data = self.data
        self.camera.background_color = data["palette"]["paper"]
        self.add(*self._header())
        groups = self._groups()
        if not groups:
            duration_s = max(0.2, float(data.get("duration_ms", 1000)) / 1000.0)
            self.wait(duration_s)
            return

        durations = self._step_durations(groups)
        first_target = groups[0][-1]
        current = self._frame_mobjects(first_target)
        if current:
            self.add(*current.values())
        caption = self._caption(str(first_target.get("caption", "")))
        if caption is not None:
            self.add(caption)
        self.wait(durations[0])

        for group, step_dur in zip(groups[1:], durations[1:]):
            target_frame = group[-1]
            target = self._frame_mobjects(target_frame)
            next_current: dict[str, Any] = {}
            animations: list[Any] = []

            for element_id, mobject in target.items():
                previous = current.get(element_id)
                if previous is None:
                    animations.append(FadeIn(mobject))
                    next_current[element_id] = mobject
                elif _can_transform(previous, mobject):
                    animations.append(Transform(previous, mobject))
                    next_current[element_id] = previous
                else:
                    animations.append(FadeOut(previous))
                    animations.append(FadeIn(mobject))
                    next_current[element_id] = mobject

            for element_id, mobject in current.items():
                if element_id not in target:
                    animations.append(FadeOut(mobject))

            next_caption = self._caption(str(target_frame.get("caption", "")))
            if caption is not None and next_caption is not None:
                if caption.text != next_caption.text:
                    animations.append(FadeOut(caption))
                    animations.append(FadeIn(next_caption))
                    caption = next_caption
            elif next_caption is not None:
                animations.append(FadeIn(next_caption))
                caption = next_caption
            elif caption is not None:
                animations.append(FadeOut(caption))
                caption = None

            fps = max(1.0, float(data.get("fps", 30)))
            frame_step = 1.0 / fps
            play_time = min(step_dur, max(frame_step, step_dur * 0.72))
            hold_time = step_dur - play_time

            if animations:
                self.play(
                    *animations,
                    run_time=play_time,
                    rate_func=smooth,
                )
                if hold_time >= frame_step * 0.5:
                    self.wait(hold_time)
            else:
                self.wait(step_dur)

            current = next_current


def build_scene(data: dict[str, Any]) -> PlannedScene:
    return PlannedScene(data)
