"""Path safety helpers.

Every filesystem path is built from a validated identifier (SHA-256 hex key or
32-hex export/job id) and then checked to resolve inside the cache root. No
caller-supplied string ever reaches ``Path`` unvalidated.
"""

from __future__ import annotations

import re
from pathlib import Path

KEY_RE = re.compile(r"^[0-9a-f]{64}$")
ID_RE = re.compile(r"^[0-9a-f]{32}$")
SEGMENT_EXTS = {"mp4", "json", "jpg"}
EXPORT_EXTS = {"mp4", "json", "vtt"}

MEDIA_TYPES = {
    "mp4": "video/mp4",
    "json": "application/json",
    "jpg": "image/jpeg",
    "vtt": "text/vtt",
}


def is_key(value: str) -> bool:
    return KEY_RE.fullmatch(value) is not None


def is_id(value: str) -> bool:
    return ID_RE.fullmatch(value) is not None


def require_key(value: str) -> str:
    if not is_key(value):
        raise ValueError(f"invalid content key: {value!r}")
    return value


def require_id(value: str) -> str:
    if not is_id(value):
        raise ValueError(f"invalid id: {value!r}")
    return value


def safe_join(root: Path, *parts: str) -> Path:
    """Join validated relative parts and assert the result stays under root."""
    for part in parts:
        if not part or part in {".", ".."}:
            raise ValueError(f"unsafe path part: {part!r}")
        if "/" in part or "\\" in part or ":" in part:
            raise ValueError(f"unsafe path part: {part!r}")
    root_resolved = root.resolve()
    candidate = root_resolved.joinpath(*parts)
    resolved = candidate.resolve()
    if resolved != root_resolved and root_resolved not in resolved.parents:
        raise ValueError(f"path escapes cache root: {resolved}")
    return resolved


def segment_path(root: Path, key: str, ext: str) -> Path:
    require_key(key)
    if ext not in SEGMENT_EXTS:
        raise ValueError(f"unsupported segment extension: {ext!r}")
    return safe_join(root, "segments", key[:2], f"{key}.{ext}")


def export_path(root: Path, export_id: str, ext: str) -> Path:
    require_id(export_id)
    if ext not in EXPORT_EXTS:
        raise ValueError(f"unsupported export extension: {ext!r}")
    return safe_join(root, "exports", f"{export_id}.{ext}")


def split_asset(name: str, allowed: set[str]) -> tuple[str, str] | None:
    """Split ``<id>.<ext>`` and validate the extension."""
    if "." not in name:
        return None
    stem, ext = name.rsplit(".", 1)
    if ext not in allowed:
        return None
    return stem, ext
