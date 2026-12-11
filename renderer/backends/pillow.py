"""Deterministic Pillow frame renderer.

This backend draws the same ``FramePlan`` as the Manim backend and encodes the
PNG sequence with ffmpeg. It is the always-available fallback, and the backend
used by the pytest suite.
"""

from __future__ import annotations

import functools
from pathlib import Path
from typing import Callable

from PIL import Image, ImageDraw, ImageFont

from .. import encode
from ..config import Settings
from ..fonts import FontInfo, resolve_fonts
from ..plan import FramePlan, PlannedFrame
from ..scenes.geometry import Element, Palette, palette_for

ProgressCallback = Callable[[float], None]


@functools.lru_cache(maxsize=512)
def _font(info: FontInfo, role: str, size: int) -> ImageFont.ImageFont:
    return info.load(role, size)


def _rgb(value: str) -> tuple[int, int, int]:
    value = value.lstrip("#")
    return int(value[0:2], 16), int(value[2:4], 16), int(value[4:6], 16)


def _mix(color: str, toward: str, amount: float) -> tuple[int, int, int]:
    """Blend ``color`` toward ``toward`` by ``amount`` in [0, 1]."""
    amount = max(0.0, min(1.0, amount))
    a = _rgb(color)
    b = _rgb(toward)
    return (
        int(round(a[0] + (b[0] - a[0]) * amount)),
        int(round(a[1] + (b[1] - a[1]) * amount)),
        int(round(a[2] + (b[2] - a[2]) * amount)),
    )


def _state_ink(state: str, palette: Palette) -> str:
    if state in {"active", "compare", "swap", "visit"}:
        return palette.accent
    if state in {"sorted", "found"}:
        return palette.success
    if state == "unreachable":
        return palette.danger
    if state == "dimmed":
        return palette.muted
    return palette.ink


def _state_opacity(element: Element) -> float:
    base = 0.55 if element.state in {"dimmed", "unreachable"} else 1.0
    return max(0.0, min(1.0, base * element.opacity))


def _scaled_color(color: str, opacity: float, paper: str) -> tuple[int, int, int]:
    return _mix(color, paper, 1.0 - opacity)


def _draw_arrow(
    draw: ImageDraw.ImageDraw,
    x1: float,
    y1: float,
    x2: float,
    y2: float,
    color: tuple[int, int, int],
    width: int = 2,
) -> None:
    draw.line((x1, y1, x2, y2), fill=color, width=width)
    import math

    dx = x2 - x1
    dy = y2 - y1
    length = math.hypot(dx, dy) or 1.0
    ux = dx / length
    uy = dy / length
    size = 8.0 + width
    base_x = x2 - ux * size
    base_y = y2 - uy * size
    half = size * 0.55
    points = [
        (x2, y2),
        (base_x - uy * half, base_y + ux * half),
        (base_x + uy * half, base_y - ux * half),
    ]
    draw.polygon(points, fill=color)


def _wrap(
    draw: ImageDraw.ImageDraw,
    text: str,
    font: ImageFont.ImageFont,
    max_width: float,
    max_lines: int = 2,
) -> list[str]:
    if not text:
        return []
    words = text.split()
    lines: list[str] = []
    current = ""
    for word in words:
        candidate = f"{current} {word}".strip()
        if draw.textlength(candidate, font=font) <= max_width or not current:
            current = candidate
        else:
            lines.append(current)
            current = word
            if len(lines) >= max_lines:
                break
    if current and len(lines) < max_lines:
        lines.append(current)
    if len(lines) == max_lines and words:
        joined = " ".join(lines)
        if len(joined) < len(text):
            last = lines[-1]
            while last and draw.textlength(last + "...", font=font) > max_width:
                last = last[:-1]
            lines[-1] = last + "..."
    return lines


def draw_frame(
    plan: FramePlan, frame: PlannedFrame, fonts: FontInfo
) -> Image.Image:
    width, height = plan.width, plan.height
    palette = palette_for(plan.theme)
    image = Image.new("RGB", (width, height), palette.paper)
    draw = ImageDraw.Draw(image)
    scale = min(width, height) / 720.0
    ui = lambda size: _font(fonts, "ui", max(7, int(size)))  # noqa: E731
    mono = lambda size: _font(fonts, "mono", max(7, int(size)))  # noqa: E731

    header_h = height * 0.115
    provenance = plan.provenance or {}
    label = str(provenance.get("label", "Unverified"))[:48]
    run_id = str(provenance.get("runId", ""))[:10]
    template = str(provenance.get("template", ""))
    validation_ok = bool(provenance.get("validationOk", False))

    title_font = ui(22 * scale)
    meta_font = mono(15 * scale)
    trust_font = ui(19 * scale)
    margin = max(14, int(width * 0.03))

    draw.text(
        (margin, height * 0.038),
        "TraceViz Cinema",
        font=title_font,
        fill=_rgb(palette.ink),
        anchor="lm",
    )
    draw.text(
        (width - margin, height * 0.038),
        label,
        font=trust_font,
        fill=_rgb(palette.success if validation_ok else palette.danger),
        anchor="rm",
    )
    meta = "  ·  ".join(part for part in (template, run_id) if part)
    if meta:
        draw.text(
            (margin, height * 0.082),
            meta,
            font=meta_font,
            fill=_rgb(palette.muted),
            anchor="lm",
        )
    draw.text(
        (width - margin, height * 0.082),
        "authoritative: svg" + ("" if validation_ok else "  ·  unverified"),
        font=meta_font,
        fill=_rgb(palette.muted),
        anchor="rm",
    )
    draw.line(
        (margin, header_h, width - margin, header_h),
        fill=_rgb(palette.border),
        width=max(1, int(round(1.5 * scale))),
    )

    for element in frame.elements:
        _draw_element(draw, element, palette, ui, mono, scale, width, height)

    footer_y = height * 0.90
    draw.line(
        (margin, height * 0.84, width - margin, height * 0.84),
        fill=_rgb(palette.border),
        width=max(1, int(round(1.5 * scale))),
    )
    caption_font = ui(24 * scale)
    lines = _wrap(draw, frame.caption, caption_font, width - margin * 2)
    for index, line in enumerate(lines):
        draw.text(
            (width / 2, footer_y + index * 28 * scale),
            line,
            font=caption_font,
            fill=_rgb(palette.ink),
            anchor="mm",
        )

    if not validation_ok:
        watermark = Image.new("RGBA", (width, height), (0, 0, 0, 0))
        wm_draw = ImageDraw.Draw(watermark)
        wm_font = ui(30 * scale)
        wm_draw.text(
            (width / 2, height * 0.30),
            "UNVERIFIED",
            font=wm_font,
            fill=_rgb(palette.danger) + (55,),
            anchor="mm",
        )
        image = Image.alpha_composite(image.convert("RGBA"), watermark).convert("RGB")
    return image


def _draw_element(
    draw: ImageDraw.ImageDraw,
    element: Element,
    palette: Palette,
    ui,
    mono,
    scale: float,
    width: int,
    height: int,
) -> None:
    opacity = _state_opacity(element)
    if opacity <= 0.01:
        return
    ink = element.color or _state_ink(element.state, palette)
    stroke_ink = ink
    stroke = _scaled_color(stroke_ink, opacity, palette.paper)
    text_color = _scaled_color(
        ink if element.role in {"value", "pointer", "badge"} else palette.muted,
        opacity,
        palette.paper,
    )
    if element.role == "index" or element.role == "label":
        text_color = _scaled_color(palette.muted, opacity, palette.paper)

    if element.kind == "line":
        is_active = element.state in {"active", "compare", "swap", "visit"}
        color = _scaled_color(
            palette.accent
            if is_active
            else (element.color or palette.muted),
            opacity,
            palette.paper,
        )
        line_w = max(2, int(round((3.0 if is_active else 2.2) * scale)))
        if element.arrow:
            _draw_arrow(draw, element.x, element.y, element.x2, element.y2, color, width=line_w)
        else:
            draw.line(
                (element.x, element.y, element.x2, element.y2), fill=color, width=line_w
            )
        return

    box_w = element.w * element.scale
    box_h = element.h * element.scale
    if element.kind in {"box", "circle"}:
        surface_tint = palette.surface
        if element.state in {"active", "compare", "swap", "visit", "sorted", "found", "unreachable"}:
            tinted = _mix(palette.surface, ink, 0.12)
            surface_tint = f"#{tinted[0]:02x}{tinted[1]:02x}{tinted[2]:02x}"
        fill = _scaled_color(surface_tint, opacity, palette.paper)
        outline = stroke
        stroke_width = max(1, int(round((3.0 if element.state != "idle" else 1.8) * scale)))
        if element.kind == "circle":
            draw.ellipse(
                (
                    element.x - box_w / 2,
                    element.y - box_h / 2,
                    element.x + box_w / 2,
                    element.y + box_h / 2,
                ),
                fill=fill,
                outline=outline,
                width=stroke_width,
            )
        else:
            radius = max(2, min(10, box_w * 0.16))
            draw.rounded_rectangle(
                (
                    element.x - box_w / 2,
                    element.y - box_h / 2,
                    element.x + box_w / 2,
                    element.y + box_h / 2,
                ),
                radius=radius,
                fill=fill,
                outline=outline,
                width=stroke_width,
            )
        if element.text:
            font = (
                mono(element.size * element.scale)
                if element.mono
                else ui(element.size * element.scale)
            )
            box_text_color = text_color if element.state != "idle" else _scaled_color(palette.ink, opacity, palette.paper)
            draw.text(
                (element.x, element.y),
                element.text,
                font=font,
                fill=box_text_color,
                anchor="mm",
            )
        return

    if element.kind == "text" and element.text:
        font = (
            mono(element.size * element.scale)
            if element.mono
            else ui(element.size * element.scale)
        )
        anchor = "lm" if element.align == "left" else ("rm" if element.align == "right" else "mm")
        draw.text(
            (element.x, element.y),
            element.text,
            font=font,
            fill=text_color,
            anchor=anchor,
        )


def render_video(
    plan: FramePlan,
    out_path: Path,
    work_dir: Path,
    settings: Settings,
    progress: ProgressCallback | None = None,
) -> str:
    """Draw every planned frame, then encode a real H.264 MP4."""
    frames_dir = work_dir / "frames"
    frames_dir.mkdir(parents=True, exist_ok=True)
    fonts = resolve_fonts(settings)
    total = max(1, len(plan.frames))
    for frame in plan.frames:
        image = draw_frame(plan, frame, fonts)
        image.save(frames_dir / f"frame_{frame.index:05d}.png", "PNG")
        if progress is not None:
            progress((frame.index + 1) / total)
    pattern = str(frames_dir / "frame_%05d.png")
    return encode.encode_images(
        pattern, out_path, settings, plan.width, plan.height, fps=30
    )
