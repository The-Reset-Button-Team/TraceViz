"""VTA schema version management and JSON Schema loading."""

from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path
from typing import Any

CURRENT_VTA_VERSION = "1.0"
SUPPORTED_VTA_VERSIONS: tuple[str, ...] = ("1.0",)

_SCHEMA_DIR = Path(__file__).resolve().parent / "schema"
_SCHEMA_FILES: dict[str, str] = {
    "1.0": "vta_v1.json",
}


class UnsupportedVTAVersionError(ValueError):
    """Raised when a trace declares an unsupported VTA schema version."""


def is_supported_version(version: str) -> bool:
    """Return True if *version* is a supported VTA schema version."""
    return version in SUPPORTED_VTA_VERSIONS


def assert_supported_version(version: str) -> str:
    """Validate that *version* is supported, returning it or raising."""
    if not is_supported_version(version):
        supported = ", ".join(SUPPORTED_VTA_VERSIONS)
        raise UnsupportedVTAVersionError(
            f"Unsupported VTA version {version!r}; supported versions: {supported}"
        )
    return version


def get_schema_path(version: str = CURRENT_VTA_VERSION) -> Path:
    """Return the filesystem path to the JSON Schema for *version*."""
    assert_supported_version(version)
    return _SCHEMA_DIR / _SCHEMA_FILES[version]


@lru_cache(maxsize=4)
def load_vta_schema(version: str = CURRENT_VTA_VERSION) -> dict[str, Any]:
    """Load and cache the JSON Schema dict for *version*."""
    schema_path = get_schema_path(version)
    with schema_path.open("r", encoding="utf-8") as fh:
        return json.load(fh)
