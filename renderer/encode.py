"""ffmpeg encoding + probing.

One codec parameter set for every artifact. Segments and exports are encoded
with the same size/fps/pix_fmt so the concat demuxer can stitch them without
surprises. ``h264_nvenc`` is used when requested and available; any failure
falls back to ``libx264`` and the actual codec is reported in metadata.
"""

from __future__ import annotations

import functools
import json
import subprocess
from pathlib import Path
from typing import Iterable, Sequence

from .config import Settings


class EncodeError(RuntimeError):
    pass


def _run(command: Sequence[str], timeout: int = 600) -> subprocess.CompletedProcess[str]:
    try:
        return subprocess.run(
            list(command),
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=timeout,
            check=False,
        )
    except FileNotFoundError as exc:
        raise EncodeError(f"missing executable: {command[0]}") from exc
    except subprocess.TimeoutExpired as exc:
        raise EncodeError(f"timeout running {command[0]}") from exc


@functools.lru_cache(maxsize=4)
def ffmpeg_version(ffmpeg: str = "ffmpeg") -> str | None:
    result = _run([ffmpeg, "-hide_banner", "-version"], timeout=20)
    if result.returncode != 0:
        return None
    first = result.stdout.splitlines()[0] if result.stdout else ""
    return first.strip() or None


@functools.lru_cache(maxsize=4)
def ffmpeg_encoders(ffmpeg: str = "ffmpeg") -> frozenset[str]:
    result = _run([ffmpeg, "-hide_banner", "-encoders"], timeout=20)
    if result.returncode != 0:
        return frozenset()
    names: set[str] = set()
    for line in result.stdout.splitlines():
        parts = line.split()
        if len(parts) >= 2 and parts[0].startswith("V"):
            names.add(parts[1])
    return frozenset(names)


def nvenc_available(settings: Settings) -> bool:
    return "h264_nvenc" in ffmpeg_encoders(settings.ffmpeg)


def resolve_encoder(settings: Settings) -> str:
    """Return the ffmpeg encoder name to try first."""
    if settings.encoder == "libx264":
        return "libx264"
    if settings.encoder == "nvenc":
        return "h264_nvenc" if nvenc_available(settings) else "libx264"
    # auto: prefer NVENC only when the service is explicitly GPU-enabled.
    if settings.gpu and nvenc_available(settings):
        return "h264_nvenc"
    return "libx264"


def codec_args(codec: str) -> list[str]:
    if codec == "h264_nvenc":
        return [
            "-c:v",
            "h264_nvenc",
            "-preset",
            "p4",
            "-rc",
            "vbr",
            "-cq",
            "23",
            "-b:v",
            "0",
            "-pix_fmt",
            "yuv420p",
        ]
    return [
        "-c:v",
        "libx264",
        "-preset",
        "medium",
        "-crf",
        "20",
        "-pix_fmt",
        "yuv420p",
    ]


def _encode_args(
    codec: str, width: int, height: int, fps: int = 30
) -> list[str]:
    return [
        "-r",
        str(fps),
        "-vf",
        f"scale={width}:{height}:flags=lanczos,format=yuv420p,setsar=1",
        *codec_args(codec),
        "-movflags",
        "+faststart",
        "-an",
    ]


def _encode_with_fallback(
    base_command: list[str],
    settings: Settings,
    width: int,
    height: int,
    fps: int = 30,
) -> str:
    first = resolve_encoder(settings)
    candidates = [first]
    if first != "libx264":
        candidates.append("libx264")
    last_error = ""
    for codec in candidates:
        command = [*base_command, *_encode_args(codec, width, height, fps)]
        result = _run(command)
        if result.returncode == 0:
            return codec
        last_error = (result.stderr or result.stdout or "").strip()[-2000:]
    raise EncodeError(f"ffmpeg encode failed: {last_error}")


def encode_images(
    frames_pattern: str,
    out_path: Path,
    settings: Settings,
    width: int,
    height: int,
    fps: int = 30,
) -> str:
    """Encode a numbered PNG sequence (``frame_%05d.png``) to H.264 MP4."""
    out_path.parent.mkdir(parents=True, exist_ok=True)
    command = [
        settings.ffmpeg,
        "-y",
        "-hide_banner",
        "-loglevel",
        "error",
        "-framerate",
        str(fps),
        "-i",
        frames_pattern,
    ]
    return _encode_with_fallback(command + [str(out_path)], settings, width, height, fps)


def loop_image(
    image: Path,
    out_path: Path,
    settings: Settings,
    width: int,
    height: int,
    duration_ms: int,
    fps: int = 30,
) -> str:
    """Encode a still as a fixed-duration MP4 (title card, holds)."""
    out_path.parent.mkdir(parents=True, exist_ok=True)
    seconds = max(0.1, duration_ms / 1000.0)
    command = [
        settings.ffmpeg,
        "-y",
        "-hide_banner",
        "-loglevel",
        "error",
        "-loop",
        "1",
        "-framerate",
        str(fps),
        "-i",
        str(image),
        "-t",
        f"{seconds:.3f}",
    ]
    return _encode_with_fallback(command + [str(out_path)], settings, width, height, fps)


def transcode(
    source: Path,
    out_path: Path,
    settings: Settings,
    width: int,
    height: int,
    fps: int = 30,
) -> str:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    command = [
        settings.ffmpeg,
        "-y",
        "-hide_banner",
        "-loglevel",
        "error",
        "-i",
        str(source),
    ]
    return _encode_with_fallback(command + [str(out_path)], settings, width, height, fps)


def _concat_entry(path: Path) -> str:
    safe = str(path.resolve()).replace("\\", "/").replace("'", "'\\''")
    return f"file '{safe}'"


def concat_videos(
    paths: Sequence[Path],
    out_path: Path,
    settings: Settings,
    width: int,
    height: int,
    fps: int = 30,
) -> str:
    if not paths:
        raise EncodeError("cannot concat zero videos")
    out_path.parent.mkdir(parents=True, exist_ok=True)
    list_path = out_path.with_name(f"{out_path.stem}.concat.txt")
    list_path.write_text(
        "\n".join(_concat_entry(path) for path in paths) + "\n", encoding="utf-8"
    )
    try:
        command = [
            settings.ffmpeg,
            "-y",
            "-hide_banner",
            "-loglevel",
            "error",
            "-f",
            "concat",
            "-safe",
            "0",
            "-i",
            str(list_path),
        ]
        return _encode_with_fallback(
            command + [str(out_path)], settings, width, height, fps
        )
    finally:
        list_path.unlink(missing_ok=True)


def hstack_videos(
    left: Path,
    right: Path,
    out_path: Path,
    settings: Settings,
    width: int,
    height: int,
    left_duration_ms: int,
    right_duration_ms: int,
    fps: int = 30,
) -> str:
    """Side-by-side lanes. Shorter lane holds its final frame."""
    out_path.parent.mkdir(parents=True, exist_ok=True)
    max_ms = max(left_duration_ms, right_duration_ms)
    pads = [
        max(0.0, (max_ms - duration) / 1000.0)
        for duration in (left_duration_ms, right_duration_ms)
    ]
    chains = []
    for index, pad in enumerate(pads):
        pad_filter = (
            f",tpad=stop_mode=clone:stop_duration={pad:.3f}" if pad > 0.001 else ""
        )
        chains.append(
            f"[{index}:v]format=yuv420p,setsar=1{pad_filter}[v{index}]"
        )
    filter_complex = ";".join(chains) + ";[v0][v1]hstack=inputs=2[out]"
    first = resolve_encoder(settings)
    candidates = [first] + (["libx264"] if first != "libx264" else [])
    last_error = ""
    for codec in candidates:
        command = [
            settings.ffmpeg,
            "-y",
            "-hide_banner",
            "-loglevel",
            "error",
            "-i",
            str(left),
            "-i",
            str(right),
            "-filter_complex",
            filter_complex,
            "-map",
            "[out]",
            "-r",
            str(fps),
            *codec_args(codec),
            "-movflags",
            "+faststart",
            "-an",
            str(out_path),
        ]
        result = _run(command)
        if result.returncode == 0:
            return codec
        last_error = (result.stderr or result.stdout or "").strip()[-2000:]
    raise EncodeError(f"ffmpeg hstack failed: {last_error}")


def overlay_callout(
    base: Path,
    overlay_png: Path,
    out_path: Path,
    settings: Settings,
    start_ms: int,
    end_ms: int,
    width: int,
    height: int,
    fps: int = 30,
    duration_ms: int | None = None,
) -> str:
    """Burn the divergence callout between two times (video re-encoded).

    ``-loop 1`` makes the PNG input infinite; an explicit output ``-t`` is
    required or the filter graph never ends.
    """
    start = max(0.0, start_ms / 1000.0)
    end = max(start + 0.2, end_ms / 1000.0)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    filter_complex = (
        f"[0:v][1:v]overlay=W-w-24:H-h-24:"
        f"enable='between(t,{start:.3f},{end:.3f})'[out]"
    )
    first = resolve_encoder(settings)
    candidates = [first] + (["libx264"] if first != "libx264" else [])
    last_error = ""
    for codec in candidates:
        command = [
            settings.ffmpeg,
            "-y",
            "-hide_banner",
            "-loglevel",
            "error",
            "-i",
            str(base),
            "-loop",
            "1",
            "-i",
            str(overlay_png),
            "-filter_complex",
            filter_complex,
            "-map",
            "[out]",
            "-shortest",
            *(
                ["-t", f"{duration_ms / 1000.0:.3f}"]
                if duration_ms is not None and duration_ms > 0
                else []
            ),
            "-r",
            str(fps),
            *codec_args(codec),
            "-movflags",
            "+faststart",
            "-an",
            str(out_path),
        ]
        result = _run(command)
        if result.returncode == 0:
            return codec
        last_error = (result.stderr or result.stdout or "").strip()[-2000:]
    raise EncodeError(f"ffmpeg overlay failed: {last_error}")


def _metadata_escape(value: str) -> str:
    out = value.replace("\\", "\\\\")
    for char in ("=", ";", "#", "\n", "\r"):
        out = out.replace(char, f"\\{char}")
    return out


def attach_chapters(
    video: Path,
    out_path: Path,
    chapters: Iterable[tuple[str, int, int]],
    settings: Settings,
    title: str | None = None,
) -> None:
    entries = list(chapters)
    if not entries:
        raise EncodeError("no chapters to attach")
    lines = [";FFMETADATA1"]
    if title:
        lines.append(f"title={_metadata_escape(title)}")
    for name, start_ms, end_ms in entries:
        if end_ms <= start_ms:
            continue
        lines.extend(
            [
                "[CHAPTER]",
                "TIMEBASE=1/1000",
                f"START={int(start_ms)}",
                f"END={int(end_ms)}",
                f"title={_metadata_escape(name)}",
            ]
        )
    meta_path = out_path.with_name(f"{out_path.stem}.ffmeta.txt")
    meta_path.write_text("\n".join(lines) + "\n", encoding="utf-8")
    try:
        command = [
            settings.ffmpeg,
            "-y",
            "-hide_banner",
            "-loglevel",
            "error",
            "-i",
            str(video),
            "-i",
            str(meta_path),
            "-map",
            "0",
            "-map_metadata",
            "1",
            "-c",
            "copy",
            "-movflags",
            "+faststart",
            str(out_path),
        ]
        result = _run(command)
        if result.returncode != 0:
            raise EncodeError(
                "ffmpeg chapter mux failed: "
                + (result.stderr or result.stdout or "").strip()[-2000:]
            )
    finally:
        meta_path.unlink(missing_ok=True)


def extract_poster(
    video: Path, out_path: Path, settings: Settings, at_ms: int = 0
) -> None:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    command = [
        settings.ffmpeg,
        "-y",
        "-hide_banner",
        "-loglevel",
        "error",
        "-ss",
        f"{max(0, at_ms) / 1000.0:.3f}",
        "-i",
        str(video),
        "-frames:v",
        "1",
        "-q:v",
        "2",
        str(out_path),
    ]
    result = _run(command)
    if result.returncode != 0:
        raise EncodeError(
            "ffmpeg poster extraction failed: "
            + (result.stderr or result.stdout or "").strip()[-2000:]
        )


def probe(path: Path, settings: Settings) -> dict:
    command = [
        settings.ffprobe,
        "-v",
        "error",
        "-print_format",
        "json",
        "-show_streams",
        "-show_format",
        "-show_chapters",
        str(path),
    ]
    result = _run(command, timeout=60)
    if result.returncode != 0:
        raise EncodeError(
            "ffprobe failed: " + (result.stderr or result.stdout or "").strip()[-1000:]
        )
    try:
        return json.loads(result.stdout)
    except json.JSONDecodeError as exc:
        raise EncodeError("ffprobe returned invalid JSON") from exc


def probe_duration_ms(path: Path, settings: Settings) -> int:
    data = probe(path, settings)
    raw = data.get("format", {}).get("duration")
    try:
        return int(round(float(raw) * 1000.0))
    except (TypeError, ValueError):
        return 0


def probe_video_stream(path: Path, settings: Settings) -> dict:
    data = probe(path, settings)
    for stream in data.get("streams", []):
        if stream.get("codec_type") == "video":
            return stream
    return {}
