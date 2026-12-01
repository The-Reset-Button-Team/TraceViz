"""Export stitching: baseline / challenger / side-by-side + chapters + VTT.

All inputs are cached segments encoded with the canonical parameters. The
export re-encodes through the same codec settings, prepends a title/trust card,
optionally burns a divergence callout, attaches chapter metadata and emits a
narration VTT plus a manifest. No learner code is read or executed.
"""

from __future__ import annotations

import json
import os
from dataclasses import dataclass
from pathlib import Path
from typing import Callable, Sequence

from PIL import Image, ImageDraw

from . import encode
from .cache import Cache, SegmentRecord
from .config import Settings
from .fonts import resolve_fonts
from .scenes.geometry import palette_for
from .schemas import ExportRequest

ProgressCallback = Callable[[float], None]


class ExportError(RuntimeError):
    pass


@dataclass(frozen=True)
class ExportResult:
    mp4: Path
    manifest_path: Path
    vtt_path: Path
    manifest: dict
    duration_ms: int
    width: int
    height: int


@dataclass(frozen=True)
class LaneInput:
    role: str
    run_id: str
    records: list[SegmentRecord]
    duration_ms: int
    trust_label: str
    validation_ok: bool
    theme: str
    canvas: dict


def _progress(callback: ProgressCallback | None, value: float) -> None:
    if callback is not None:
        callback(max(0.0, min(1.0, value)))


def _segment_ms(record: SegmentRecord, settings: Settings) -> int:
    try:
        probed = encode.probe_duration_ms(record.mp4, settings)
    except encode.EncodeError:
        probed = 0
    if probed > 0:
        return probed
    return int(record.meta.get("durationMs", 0))


def _load_lane(
    cache: Cache, keys: Sequence[str], role: str, run_id: str, settings: Settings
) -> LaneInput:
    records: list[SegmentRecord] = []
    for key in keys:
        record = cache.lookup_segment(key)
        if record is None:
            raise ExportError(f"segment not cached: {key}")
        records.append(record)
    if not records:
        raise ExportError("lane has no segments")
    first_meta = records[0].meta
    provenance = first_meta.get("provenance") or {}
    canvas = first_meta.get("canvas") or {}
    duration = sum(_segment_ms(record, settings) for record in records)
    return LaneInput(
        role=role,
        run_id=run_id or str(provenance.get("runId", "")),
        records=records,
        duration_ms=duration,
        trust_label=str(provenance.get("label", "Unverified")),
        validation_ok=bool(provenance.get("validationOk", False)),
        theme=str(first_meta.get("theme", "light")),
        canvas=canvas,
    )


def _draw_title_card(
    path: Path,
    request: ExportRequest,
    lanes: Sequence[LaneInput],
    width: int,
    height: int,
    settings: Settings,
) -> None:
    fonts = resolve_fonts(settings)
    theme = lanes[0].theme if lanes else "light"
    palette = palette_for(theme)
    image = Image.new("RGB", (width, height), palette.paper)
    draw = ImageDraw.Draw(image)
    scale = min(width, height) / 720.0
    ui = lambda size: fonts.load("ui", max(7, int(size)))  # noqa: E731
    mono = lambda size: fonts.load("mono", max(7, int(size)))  # noqa: E731
    ink = palette.ink.lstrip("#")
    muted = palette.muted.lstrip("#")
    border = palette.border.lstrip("#")
    danger = palette.danger.lstrip("#")
    to_rgb = lambda value: tuple(int(value[i : i + 2], 16) for i in (0, 2, 4))  # noqa: E731

    draw.text(
        (width / 2, height * 0.24),
        "TraceViz Cinema",
        font=ui(24 * scale),
        fill=to_rgb(ink),
        anchor="mm",
    )
    draw.text(
        (width / 2, height * 0.34),
        request.title,
        font=ui(14 * scale),
        fill=to_rgb(ink),
        anchor="mm",
    )
    rule_y = height * 0.40
    draw.line(
        (width * 0.35, rule_y, width * 0.65, rule_y),
        fill=to_rgb(border),
        width=max(1, int(2 * scale)),
    )

    if len(lanes) == 2:
        draw.line(
            (width / 2, height * 0.48, width / 2, height * 0.80),
            fill=to_rgb(border),
            width=1,
        )
    columns = len(lanes) if lanes else 1
    column_width = width / max(1, columns)
    for index, lane in enumerate(lanes):
        cx = column_width * index + column_width / 2
        draw.text(
            (cx, height * 0.53),
            lane.role.capitalize(),
            font=mono(11 * scale),
            fill=to_rgb(muted),
            anchor="mm",
        )
        draw.text(
            (cx, height * 0.61),
            (lane.run_id or "run")[:48],
            font=mono(10 * scale),
            fill=to_rgb(ink),
            anchor="mm",
        )
        draw.text(
            (cx, height * 0.70),
            lane.trust_label[:48],
            font=ui(9 * scale),
            fill=to_rgb(ink if lane.validation_ok else danger),
            anchor="mm",
        )
    unverified = any(not lane.validation_ok for lane in lanes)
    draw.text(
        (width / 2, height * 0.87),
        "authoritative: svg  ·  " + ("UNVERIFIED" if unverified else "verified by replay"),
        font=mono(9 * scale),
        fill=to_rgb(danger if unverified else muted),
        anchor="mm",
    )
    if unverified:
        draw.text(
            (width / 2, height * 0.94),
            "Unverified",
            font=ui(10 * scale),
            fill=to_rgb(danger),
            anchor="mm",
        )
    path.parent.mkdir(parents=True, exist_ok=True)
    image.save(path, "PNG")


def _draw_callout(
    path: Path,
    seq: int,
    width: int,
    height: int,
    theme: str,
    settings: Settings,
) -> None:
    palette = palette_for(theme)
    fonts = resolve_fonts(settings)
    callout_w = max(220, int(width * 0.44))
    callout_h = max(56, int(height * 0.11))
    image = Image.new("RGBA", (callout_w, callout_h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)
    paper = tuple(int(palette.paper.lstrip("#")[i : i + 2], 16) for i in (0, 2, 4))
    accent = tuple(int(palette.accent.lstrip("#")[i : i + 2], 16) for i in (0, 2, 4))
    ink = tuple(int(palette.ink.lstrip("#")[i : i + 2], 16) for i in (0, 2, 4))
    draw.rounded_rectangle(
        (1, 1, callout_w - 2, callout_h - 2),
        radius=6,
        fill=paper + (235,),
        outline=accent + (255,),
        width=2,
    )
    draw.text(
        (16, callout_h * 0.34),
        f"divergence · seq {seq}",
        font=fonts.load("mono", max(9, int(callout_h * 0.24))),
        fill=accent + (255,),
        anchor="lm",
    )
    draw.text(
        (16, callout_h * 0.70),
        "baseline vs challenger",
        font=fonts.load("ui", max(8, int(callout_h * 0.17))),
        fill=ink + (205,),
        anchor="lm",
    )
    path.parent.mkdir(parents=True, exist_ok=True)
    image.save(path, "PNG")


def _vtt_timestamp(ms: int) -> str:
    ms = max(0, int(round(ms)))
    hours, remainder = divmod(ms, 3_600_000)
    minutes, remainder = divmod(remainder, 60_000)
    seconds, millis = divmod(remainder, 1_000)
    return f"{hours:02d}:{minutes:02d}:{seconds:02d}.{millis:03d}"


def _clean_cue(text: str) -> str:
    return " ".join(str(text).replace("-->", "->").split())


def _build_vtt(
    lanes: Sequence[LaneInput],
    title: str,
    title_ms: int,
    settings: Settings,
) -> str:
    cues: list[tuple[int, int, str]] = []
    if title_ms > 0:
        cues.append((0, title_ms, f"TraceViz Cinema · {title}"))
    for lane in lanes:
        offset = title_ms
        for record in lane.records:
            duration = _segment_ms(record, settings)
            frames = record.meta.get("frames") or []
            if not frames:
                cues.append((offset, offset + max(1, duration), f"[{lane.role}] step"))
            for frame in frames:
                start = offset + int(frame.get("startMs", 0))
                end = start + max(1, int(frame.get("durationMs", 1)))
                narration = _clean_cue(str(frame.get("narration", "")))
                if narration:
                    cues.append((start, end, f"[{lane.role}] {narration}"))
            offset += duration
    cues.sort(key=lambda cue: (cue[0], cue[1]))
    lines = ["WEBVTT", ""]
    for start, end, text in cues:
        lines.append(f"{_vtt_timestamp(start)} --> {_vtt_timestamp(max(end, start + 1))}")
        lines.append(text)
        lines.append("")
    return "\n".join(lines)


def _build_chapters(
    request: ExportRequest, title_ms: int, total_ms: int
) -> list[tuple[str, int, int]]:
    entries: list[tuple[str, int, int]] = []
    if title_ms > 0:
        entries.append(("Title", 0, min(title_ms, total_ms)))
    requested = sorted(request.chapters, key=lambda chapter: chapter.startMs)
    for chapter in requested:
        start = title_ms + chapter.startMs
        if start >= total_ms:
            continue
        entries.append((chapter.title, start, 0))
    cleaned: list[tuple[str, int, int]] = []
    for index, (name, start, _) in enumerate(entries):
        end = entries[index + 1][1] if index + 1 < len(entries) else total_ms
        if end > start:
            cleaned.append((name, start, end))
    return cleaned


def _resolve_divergence_ms(
    lanes: Sequence[LaneInput], seq: int, title_ms: int, settings: Settings
) -> int | None:
    for lane in lanes:
        offset = title_ms
        for record in lane.records:
            for frame in record.meta.get("frames") or []:
                if int(frame.get("seq", -1)) == seq:
                    return offset + int(frame.get("startMs", 0))
            offset += _segment_ms(record, settings)
    return None


def _write_text(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(f".{path.name}.tmp-{os.getpid()}")
    tmp.write_text(text, encoding="utf-8")
    os.replace(tmp, path)


def _write_json(path: Path, value: object) -> None:
    _write_text(path, json.dumps(value, ensure_ascii=False, indent=2, sort_keys=True))


def build_export(
    export_id: str,
    request: ExportRequest,
    cache: Cache,
    settings: Settings,
    work_dir: Path,
    progress: ProgressCallback | None = None,
) -> ExportResult:
    _progress(progress, 0.02)
    lane_requests = request.normalized_lanes()
    lanes = [
        _load_lane(
            cache,
            [key for key in lane.keys],
            lane.role or ("baseline" if index == 0 else "challenger"),
            lane.runId or "",
            settings,
        )
        for index, lane in enumerate(lane_requests)
    ]
    _progress(progress, 0.08)

    base_canvas = lanes[0].canvas
    width = int(base_canvas.get("width", 1280))
    height = int(base_canvas.get("height", 720))
    for lane in lanes:
        canvas = lane.canvas
        if int(canvas.get("width", width)) != width or int(
            canvas.get("height", height)
        ) != height:
            raise ExportError("all lanes must share one canvas size")

    lane_videos: list[Path] = []
    lane_durations: list[int] = []
    for index, lane in enumerate(lanes):
        lane_video = work_dir / f"lane-{index}.mp4"
        encode.concat_videos(
            [record.mp4 for record in lane.records],
            lane_video,
            settings,
            width,
            height,
        )
        lane_videos.append(lane_video)
        lane_durations.append(lane.duration_ms)
        _progress(progress, 0.12 + 0.18 * (index + 1))

    if len(lane_videos) == 2:
        body = work_dir / "body-side.mp4"
        encode.hstack_videos(
            lane_videos[0],
            lane_videos[1],
            body,
            settings,
            width,
            height,
            lane_durations[0],
            lane_durations[1],
        )
        final_width = width * 2
        body_duration = max(lane_durations)
    else:
        body = lane_videos[0]
        final_width = width
        body_duration = lane_durations[0]
    _progress(progress, 0.55)

    title_ms = max(0, int(settings.title_ms))
    if title_ms > 0:
        title_png = work_dir / "title.png"
        _draw_title_card(title_png, request, lanes, final_width, height, settings)
        title_mp4 = work_dir / "title.mp4"
        encode.loop_image(
            title_png, title_mp4, settings, final_width, height, title_ms
        )
        with_title = work_dir / "with-title.mp4"
        encode.concat_videos(
            [title_mp4, body], with_title, settings, final_width, height
        )
    else:
        with_title = body
    total_ms = title_ms + body_duration
    _progress(progress, 0.68)

    divergence = request.divergence
    divergence_ms: int | None = None
    current = with_title
    if divergence is not None:
        divergence_ms = _resolve_divergence_ms(
            lanes, divergence.seq, title_ms, settings
        )
        if divergence_ms is not None:
            callout = work_dir / "callout.png"
            _draw_callout(
                callout, divergence.seq, final_width, height, lanes[0].theme, settings
            )
            overlaid = work_dir / "with-callout.mp4"
            start = max(0, divergence_ms - 400)
            end = min(total_ms, divergence_ms + 1_600)
            encode.overlay_callout(
                current,
                callout,
                overlaid,
                settings,
                start,
                end,
                final_width,
                height,
                duration_ms=total_ms,
            )
            current = overlaid
    _progress(progress, 0.80)

    chapters = _build_chapters(request, title_ms, total_ms)
    final_mp4 = work_dir / "export.mp4"
    if chapters:
        encode.attach_chapters(
            current, final_mp4, chapters, settings, title=request.title
        )
    else:
        encode.transcode(
            current, final_mp4, settings, final_width, height
        )
    _progress(progress, 0.90)

    vtt = _build_vtt(lanes, request.title, title_ms, settings)
    vtt_path = work_dir / "export.vtt"
    _write_text(vtt_path, vtt)

    manifest = {
        "schemaVersion": "cinema/v1",
        "exportId": export_id,
        "title": request.title,
        "authoritative": "svg",
        "fps": 30,
        "width": final_width,
        "height": height,
        "titleMs": title_ms,
        "durationMs": total_ms,
        "unverified": any(not lane.validation_ok for lane in lanes),
        "lanes": [
            {
                "role": lane.role,
                "runId": lane.run_id,
                "trustLabel": lane.trust_label,
                "validationOk": lane.validation_ok,
                "authoritative": "svg",
                "durationMs": lane.duration_ms,
                "segments": [
                    {
                        "key": record.key,
                        "url": f"/v1/segments/{record.key}.mp4",
                        "posterUrl": f"/v1/segments/{record.key}.jpg",
                        "durationMs": _segment_ms(record, settings),
                        "eventTimesMs": record.meta.get("eventTimesMs", []),
                    }
                    for record in lane.records
                ],
            }
            for lane in lanes
        ],
        "chapters": [
            {"title": name, "startMs": start, "endMs": end}
            for name, start, end in chapters
        ],
        "divergence": divergence.model_dump() if divergence else None,
        "divergenceTimeMs": divergence_ms,
        "artifacts": {
            "mp4": f"/v1/exports/{export_id}.mp4",
            "manifest": f"/v1/exports/{export_id}.json",
            "vtt": f"/v1/exports/{export_id}.vtt",
        },
    }
    manifest_path = work_dir / "export.json"
    _write_json(manifest_path, manifest)
    _progress(progress, 1.0)
    return ExportResult(
        mp4=final_mp4,
        manifest_path=manifest_path,
        vtt_path=vtt_path,
        manifest=manifest,
        duration_ms=total_ms,
        width=final_width,
        height=height,
    )
