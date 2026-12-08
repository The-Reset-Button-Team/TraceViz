"""Manim scene that consumes the shared FramePlan.

This is the "3blue1brown" backend: instead of adding and removing one still
mobject per 1/30s frame, it groups the plan by semantic step and plays a real
Manim ``Transform`` between the previous and next scene. New entities FadeIn,
removed entities FadeOut, and the narration caption morphs in the same
``AnimationGroup``. The Python side still only interpolates the SceneViews
computed by TypeScript; it never decides algorithm state.
"""

from __future__ import annotations

from typing import Any

from manim import (  # type: ignore[import-not-found]
    Arrow,
    Circle,
    Circumscribe,
    FadeIn,
    FadeOut,
    Line,
    Rectangle,
    Scene,
    Text,
    Transform,
    VGroup,
    config,
    smooth,
)

FONT_UI = "Inter"
FONT_MONO = "JetBrains Mono"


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
    try:
        return Text(content, font=font, font_size=max(6.0, size * 0.55), color=color)
    except Exception:  # pragma: no cover - missing font fallback
        return Text(content, font_size=max(6.0, size * 0.55), color=color)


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
        opacity = max(0.0, min(1.0, float(element.get("opacity", 1.0))))
        state = str(element.get("state", "idle"))
        scale = float(element.get("scale", 1.0))

        if element.get("role") in {"pointer", "badge"}:
            color = palette["accent"] if element.get("role") == "pointer" else palette["danger"]
        elif state in {"active", "compare", "swap", "visit"}:
            color = palette["accent"]
        elif state in {"sorted", "found"}:
            color = palette["success"]
        elif state == "unreachable":
            color = palette["danger"]
        elif state in {"dimmed"} or element.get("role") in {"index", "label"}:
            color = palette["muted"]
        else:
            color = palette["ink"]
        if element.get("color"):
            color = str(element["color"])

        if kind == "line":
            start = _to_manim(
                float(element["x"]), float(element["y"]), width, height
            )
            end = _to_manim(
                float(element["x2"]), float(element["y2"]), width, height
            )
            if element.get("arrow"):
                obj: Any = Arrow(
                    start,
                    end,
                    buff=0,
                    stroke_width=max(1.0, 2.0 * unit * 2),
                    color=color,
                    max_tip_length_to_length_ratio=0.18,
                )
            else:
                obj = Line(
                    start,
                    end,
                    stroke_width=max(1.0, 2.0 * unit * 2),
                    color=color,
                )
            obj.set_stroke(opacity=opacity)
            return obj

        if kind in {"box", "circle"}:
            box_w = float(element.get("w", 0.0)) * scale * unit
            box_h = float(element.get("h", 0.0)) * scale * unit
            center = _to_manim(
                float(element["x"]), float(element["y"]), width, height
            )
            if kind == "circle":
                obj = Circle(radius=max(0.01, box_w / 2), color=color)
            else:
                obj = Rectangle(
                    width=max(0.01, box_w), height=max(0.01, box_h), color=color
                )
            obj.move_to(center)
            obj.set_fill(palette["surface"], opacity=opacity * 0.9)
            obj.set_stroke(
                color,
                width=max(1.0, (2 if state != "idle" else 1) * unit * 2),
                opacity=opacity,
            )
            text = element.get("text")
            if text:
                label = _text(
                    str(text),
                    float(element.get("size", 12.0)) * scale,
                    bool(element.get("mono")),
                    color,
                )
                label.move_to(center)
                label.set_opacity(opacity)
                return VGroup(obj, label)
            return obj

        if kind == "text" and element.get("text"):
            label = _text(
                str(element["text"]),
                float(element.get("size", 12.0)) * scale,
                bool(element.get("mono")),
                color,
            )
            label.move_to(
                _to_manim(
                    float(element["x"]), float(element["y"]), width, height
                )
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
        label = str(provenance.get("label", "Unverified"))
        ok = bool(provenance.get("validationOk", False))
        header = _text(
            f"TraceViz Cinema  ·  {label}",
            height * 0.026,
            False,
            palette["ink"] if ok else palette["danger"],
        )
        header.move_to(_to_manim(width * 0.28, height * 0.05, width, height))
        meta = _text(
            f"{provenance.get('template', '')}  ·  {provenance.get('runId', '')}  ·  authoritative: svg",
            height * 0.017,
            False,
            palette["muted"],
        )
        meta.move_to(_to_manim(width * 0.32, height * 0.09, width, height))
        mobjects: list[Any] = [header, meta]
        if not ok:
            warning = _text("UNVERIFIED", height * 0.05, False, palette["danger"])
            warning.move_to(_to_manim(width / 2, height * 0.28, width, height))
            warning.set_opacity(0.45)
            mobjects.append(warning)
        return mobjects

    def _caption(self, text: str) -> Text | None:
        data = self.data
        width = float(data["width"])
        height = float(data["height"])
        if not text:
            return None
        caption = _text(text[:180], height * 0.022, False, data["palette"]["muted"])
        caption.move_to(_to_manim(width / 2, height * 0.925, width, height))
        if caption.width > float(config.frame_width) * 0.9:
            caption.scale_to_fit_width(float(config.frame_width) * 0.9)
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

    def construct(self) -> None:
        data = self.data
        self.camera.background_color = data["palette"]["paper"]
        self.add(*self._header())
        groups = self._groups()
        if not groups:
            self.wait(0.2)
            return

        first_target = groups[0][-1]
        current = self._frame_mobjects(first_target)
        self.add(*current.values())
        caption = self._caption(str(first_target.get("caption", "")))
        if caption is not None:
            self.add(caption)
        previous_ts = int(first_target.get("ts_ms", 0))
        self.wait(0.2)

        for group in groups[1:]:
            target_frame = group[-1]
            target_ts = int(target_frame.get("ts_ms", previous_ts + 300))
            run_time = max(0.12, (target_ts - previous_ts) / 1000.0)
            previous_ts = target_ts
            target = self._frame_mobjects(target_frame)
            animations: list[Any] = []
            for element_id, mobject in target.items():
                previous = current.get(element_id)
                if previous is None:
                    animations.append(FadeIn(mobject))
                elif isinstance(previous, VGroup) and isinstance(mobject, VGroup):
                    animations.append(Transform(previous, mobject))
                elif type(previous) is type(mobject):
                    animations.append(Transform(previous, mobject))
                else:
                    animations.append(FadeOut(previous))
                    animations.append(FadeIn(mobject))
            for element_id, mobject in current.items():
                if element_id not in target:
                    animations.append(FadeOut(mobject))
            # A brief Circumscribe is the 3b1b-style "look here" cue. It uses
            # the element's active state; it never changes the scene.
            focus: Any | None = None
            for element in target_frame.get("elements") or []:
                if element.get("state") in {
                    "active",
                    "compare",
                    "swap",
                    "visit",
                    "found",
                } and str(element.get("id")) in target:
                    focus = target[str(element.get("id"))]
                    break
            if focus is not None:
                animations.append(
                    Circumscribe(
                        focus,
                        color=data["palette"]["accent"],
                        run_time=min(0.8, max(0.25, run_time * 0.7)),
                    )
                )
            next_caption = self._caption(str(target_frame.get("caption", "")))
            if caption is not None and next_caption is not None:
                animations.append(Transform(caption, next_caption))
            elif next_caption is not None:
                animations.append(FadeIn(next_caption))
            elif caption is not None:
                animations.append(FadeOut(caption))
            if animations:
                self.play(
                    *animations,
                    run_time=run_time,
                    rate_func=smooth,
                )
            else:
                self.wait(run_time)
            current = target
            caption = next_caption
        self.wait(0.2)


def build_scene(data: dict[str, Any]) -> PlannedScene:
    return PlannedScene(data)
