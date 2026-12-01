"""Font discovery + a stable font hash for /healthz.

Docker installs Inter and JetBrains Mono. Development machines fall back to a
discovered system font, and finally to Pillow's bundled default. The hash is
part of the renderer's identity: a font change is a cache miss, never a silent
visual change.
"""

from __future__ import annotations

import functools
import hashlib
import sys
from dataclasses import dataclass
from pathlib import Path

from PIL import ImageFont

from .canon import canonical_json, sha256_hex
from .config import REPO_ROOT, Settings

_UI_NAMES = ("Inter", "Inter-Regular", "Segoe UI", "segoeui", "DejaVuSans")
_MONO_NAMES = (
    "JetBrainsMono-Regular",
    "JetBrains Mono",
    "JetBrainsMono",
    "DejaVuSansMono",
    "consola",
    "cour",
)

_WINDOWS_FONT_DIRS = (
    Path("C:/Windows/Fonts"),
    Path.home() / "AppData/Local/Microsoft/Windows/Fonts",
)
_LINUX_FONT_DIRS = (
    Path("/usr/share/fonts"),
    Path("/usr/local/share/fonts"),
    Path("/usr/share/fonts/truetype"),
)


def _font_roots() -> list[Path]:
    roots = [REPO_ROOT / "renderer" / "fonts"]
    if sys.platform.startswith("win"):
        roots.extend(_WINDOWS_FONT_DIRS)
    roots.extend(_LINUX_FONT_DIRS)
    return [root for root in roots if root.exists()]


def _find_named(names: tuple[str, ...]) -> Path | None:
    wanted = {name.lower() for name in names}
    for root in _font_roots():
        for suffix in ("*.ttf", "*.otf"):
            for candidate in root.rglob(suffix):
                stem = candidate.stem.lower()
                if stem in wanted or any(stem.startswith(name) for name in wanted):
                    return candidate
    return None


def _hash_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


@dataclass(frozen=True)
class FontInfo:
    ui_path: str | None
    mono_path: str | None
    pillows_default: bool
    hash: str

    def load(self, role: str, size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
        return _load(self, role, max(6, int(size)))


@functools.lru_cache(maxsize=8)
def _load(
    info: FontInfo, role: str, size: int
) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    path = info.mono_path if role == "mono" else info.ui_path
    if path is not None:
        try:
            return ImageFont.truetype(path, size=size)
        except OSError:  # pragma: no cover - unreadable font file
            pass
    try:
        return ImageFont.load_default(size=size)
    except TypeError:  # pragma: no cover - Pillow < 10.1
        return ImageFont.load_default()


@functools.lru_cache(maxsize=1)
def default_font_info() -> FontInfo:
    return resolve_fonts(Settings())


@functools.lru_cache(maxsize=4)
def resolve_fonts(settings: Settings) -> FontInfo:
    ui_path: Path | None
    mono_path: Path | None
    if settings.font_ui:
        ui_path = Path(settings.font_ui)
        if not ui_path.exists():
            ui_path = None
    else:
        ui_path = _find_named(_UI_NAMES)
    if settings.font_mono:
        mono_path = Path(settings.font_mono)
        if not mono_path.exists():
            mono_path = None
    else:
        mono_path = _find_named(_MONO_NAMES)

    try:
        import PIL  # noqa: PLC0415 - optional probe only

        pillow_version = str(getattr(PIL, "__version__", "unknown"))
    except Exception:  # pragma: no cover - defensive
        pillow_version = "unknown"

    identity = {
        "ui": {
            "path": str(ui_path) if ui_path else None,
            "sha256": _hash_file(ui_path) if ui_path else None,
        },
        "mono": {
            "path": str(mono_path) if mono_path else None,
            "sha256": _hash_file(mono_path) if mono_path else None,
        },
        "pillow": pillow_version,
        "builtin": "pillow-default" if not (ui_path or mono_path) else None,
    }
    return FontInfo(
        ui_path=str(ui_path) if ui_path else None,
        mono_path=str(mono_path) if mono_path else None,
        pillows_default=not (ui_path or mono_path),
        hash=sha256_hex(canonical_json(identity)),
    )
