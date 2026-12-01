"""Content-addressed segment cache with a SQLite index.

- files live at ``segments/<key[:2]>/<key>.<ext>`` (keys are validated hex)
- the index tracks bytes, script hash, creation/access times and pin state
- writes are atomic (temp file + ``os.replace``)
- eviction is LRU by bytes; pinned export keys and export artifacts survive
- unpinned entries older than the TTL are swept
"""

from __future__ import annotations

import json
import os
import sqlite3
import threading
import time
import uuid
from contextlib import closing
from dataclasses import dataclass
from pathlib import Path
from typing import Callable, Mapping

from .canon import canonical_json
from .paths import (
    SEGMENT_EXTS,
    export_path,
    require_id,
    require_key,
    segment_path,
)

_JSON = "json"
_MP4 = "mp4"
_JPG = "jpg"


@dataclass(frozen=True)
class SegmentRecord:
    key: str
    mp4: Path
    jpg: Path | None
    meta_path: Path
    meta: dict
    bytes: int
    script_hash: str
    pinned: bool


@dataclass(frozen=True)
class ExportRecord:
    id: str
    mp4: Path
    manifest: Path | None
    vtt: Path | None
    meta: dict
    bytes: int
    pinned: bool


def _atomic_write_bytes(path: Path, data: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(f".{path.name}.tmp-{uuid.uuid4().hex}")
    try:
        tmp.write_bytes(data)
        os.replace(tmp, path)
    finally:
        tmp.unlink(missing_ok=True)


class Cache:
    def __init__(
        self,
        root: Path,
        max_bytes: int = 0,
        ttl_seconds: int = 0,
        clock: Callable[[], float] = time.time,
    ) -> None:
        self.root = Path(root)
        self.root.mkdir(parents=True, exist_ok=True)
        self.max_bytes = max(0, int(max_bytes))
        self.ttl_seconds = max(0, int(ttl_seconds))
        self._clock = clock
        self._lock = threading.RLock()
        self._db_path = self.root / "index.sqlite3"
        self._init_db()

    # -- database ---------------------------------------------------------

    def _connect(self) -> sqlite3.Connection:
        connection = sqlite3.connect(str(self._db_path), timeout=30)
        connection.row_factory = sqlite3.Row
        return connection

    def _init_db(self) -> None:
        with self._lock, closing(self._connect()) as connection:
            connection.executescript(
                """
                PRAGMA journal_mode=WAL;
                CREATE TABLE IF NOT EXISTS segments (
                    key TEXT PRIMARY KEY,
                    mp4_path TEXT NOT NULL,
                    jpg_path TEXT,
                    meta_path TEXT NOT NULL,
                    bytes INTEGER NOT NULL,
                    script_hash TEXT NOT NULL,
                    created_at REAL NOT NULL,
                    accessed_at REAL NOT NULL,
                    pinned INTEGER NOT NULL DEFAULT 0
                );
                CREATE TABLE IF NOT EXISTS exports (
                    id TEXT PRIMARY KEY,
                    mp4_path TEXT NOT NULL,
                    manifest_path TEXT,
                    vtt_path TEXT,
                    bytes INTEGER NOT NULL,
                    created_at REAL NOT NULL,
                    accessed_at REAL NOT NULL,
                    pinned INTEGER NOT NULL DEFAULT 1
                );
                """
            )
            connection.commit()

    # -- helpers ----------------------------------------------------------

    def new_workdir(self) -> Path:
        work = self.root / "work" / uuid.uuid4().hex
        work.mkdir(parents=True, exist_ok=True)
        return work

    @staticmethod
    def cleanup_workdir(work: Path) -> None:
        import shutil

        shutil.rmtree(work, ignore_errors=True)

    def _delete_segment_files(self, key: str) -> None:
        for ext in SEGMENT_EXTS:
            try:
                segment_path(self.root, key, ext).unlink(missing_ok=True)
            except ValueError:
                pass

    def _delete_export_files(self, export_id: str) -> None:
        for ext in ("mp4", "json", "vtt"):
            try:
                export_path(self.root, export_id, ext).unlink(missing_ok=True)
            except ValueError:
                pass

    # -- segments ---------------------------------------------------------

    def lookup_segment(self, key: str) -> SegmentRecord | None:
        require_key(key)
        now = self._clock()
        with self._lock, closing(self._connect()) as connection:
            row = connection.execute(
                "SELECT * FROM segments WHERE key = ?", (key,)
            ).fetchone()
            if row is None:
                return None
            mp4 = Path(row["mp4_path"])
            meta_path = Path(row["meta_path"])
            jpg_path = Path(row["jpg_path"]) if row["jpg_path"] else None
            missing = not mp4.exists() or not meta_path.exists()
            if jpg_path is not None and not jpg_path.exists():
                jpg_path = None
            expired = (
                not bool(row["pinned"])
                and self.ttl_seconds > 0
                and now - float(row["accessed_at"]) > self.ttl_seconds
            )
            if missing or expired:
                connection.execute("DELETE FROM segments WHERE key = ?", (key,))
                connection.commit()
                self._delete_segment_files(key)
                return None
            connection.execute(
                "UPDATE segments SET accessed_at = ? WHERE key = ?", (now, key)
            )
            connection.commit()
            try:
                meta = json.loads(meta_path.read_text(encoding="utf-8"))
            except (OSError, json.JSONDecodeError):
                connection.execute("DELETE FROM segments WHERE key = ?", (key,))
                connection.commit()
                self._delete_segment_files(key)
                return None
            return SegmentRecord(
                key=key,
                mp4=mp4,
                jpg=jpg_path,
                meta_path=meta_path,
                meta=meta,
                bytes=int(row["bytes"]),
                script_hash=str(row["script_hash"]),
                pinned=bool(row["pinned"]),
            )

    def segment_file(self, key: str, ext: str) -> Path | None:
        require_key(key)
        if ext not in SEGMENT_EXTS:
            return None
        record = self.lookup_segment(key)
        if record is None:
            return None
        if ext == "mp4":
            return record.mp4
        if ext == "json":
            return record.meta_path
        return record.jpg

    def commit_segment(
        self,
        key: str,
        files: Mapping[str, Path],
        meta: dict,
    ) -> SegmentRecord:
        """Move rendered artifacts into place and index them atomically."""
        require_key(key)
        if _MP4 not in files or _JSON not in files:
            raise ValueError("segment commit requires mp4 and json artifacts")
        destination = {
            ext: segment_path(self.root, key, ext)
            for ext in (_MP4, _JSON, _JPG)
            if ext in files
        }
        for ext, source in files.items():
            if ext not in destination:
                continue
            destination[ext].parent.mkdir(parents=True, exist_ok=True)
            os.replace(source, destination[ext])
        meta_payload = canonical_json(meta)
        # The rendered meta file may carry indentation; rewrite canonically so
        # the immutable .json artifact hashes identically across runs.
        _atomic_write_bytes(
            destination[_JSON], meta_payload.encode("utf-8")
        )
        total_bytes = sum(path.stat().st_size for path in destination.values())
        script_hash = str(meta.get("scriptHash", ""))
        now = self._clock()
        jpg = destination.get(_JPG)
        with self._lock, closing(self._connect()) as connection:
            existing = connection.execute(
                "SELECT pinned FROM segments WHERE key = ?", (key,)
            ).fetchone()
            pinned = int(existing["pinned"]) if existing is not None else 0
            connection.execute(
                """
                INSERT INTO segments
                    (key, mp4_path, jpg_path, meta_path, bytes, script_hash,
                     created_at, accessed_at, pinned)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(key) DO UPDATE SET
                    mp4_path = excluded.mp4_path,
                    jpg_path = excluded.jpg_path,
                    meta_path = excluded.meta_path,
                    bytes = excluded.bytes,
                    script_hash = excluded.script_hash,
                    accessed_at = excluded.accessed_at
                """,
                (
                    key,
                    str(destination[_MP4]),
                    str(jpg) if jpg is not None else None,
                    str(destination[_JSON]),
                    total_bytes,
                    script_hash,
                    now,
                    now,
                    pinned,
                ),
            )
            connection.commit()
        self._evict_to_limit()
        record = self.lookup_segment(key)
        if record is None:  # pragma: no cover - evicted immediately at size 0
            raise RuntimeError("segment evicted immediately after commit")
        return record

    def store_bytes(
        self,
        key: str,
        mp4: bytes,
        jpg: bytes | None,
        meta: dict,
    ) -> SegmentRecord:
        """Test/worker helper: write artifacts directly and index them."""
        require_key(key)
        mp4_path = segment_path(self.root, key, _MP4)
        json_path = segment_path(self.root, key, _JSON)
        jpg_path = segment_path(self.root, key, _JPG) if jpg is not None else None
        _atomic_write_bytes(mp4_path, mp4)
        _atomic_write_bytes(json_path, canonical_json(meta).encode("utf-8"))
        if jpg is not None and jpg_path is not None:
            _atomic_write_bytes(jpg_path, jpg)
        else:
            jpg_path = None
        total_bytes = mp4_path.stat().st_size + json_path.stat().st_size
        if jpg_path is not None:
            total_bytes += jpg_path.stat().st_size
        now = self._clock()
        with self._lock, closing(self._connect()) as connection:
            existing = connection.execute(
                "SELECT pinned FROM segments WHERE key = ?", (key,)
            ).fetchone()
            pinned = int(existing["pinned"]) if existing is not None else 0
            connection.execute(
                """
                INSERT INTO segments
                    (key, mp4_path, jpg_path, meta_path, bytes, script_hash,
                     created_at, accessed_at, pinned)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(key) DO UPDATE SET
                    bytes = excluded.bytes,
                    script_hash = excluded.script_hash,
                    accessed_at = excluded.accessed_at
                """,
                (
                    key,
                    str(mp4_path),
                    str(jpg_path) if jpg_path is not None else None,
                    str(json_path),
                    total_bytes,
                    str(meta.get("scriptHash", "")),
                    now,
                    now,
                    pinned,
                ),
            )
            connection.commit()
        self._evict_to_limit()
        record = self.lookup_segment(key)
        if record is None:
            raise RuntimeError("segment evicted immediately after store")
        return record

    def pin(self, keys: list[str]) -> None:
        if not keys:
            return
        now = self._clock()
        with self._lock, closing(self._connect()) as connection:
            connection.executemany(
                "UPDATE segments SET pinned = 1, accessed_at = ? WHERE key = ?",
                [(now, require_key(key)) for key in keys],
            )
            connection.commit()

    def unpin(self, keys: list[str]) -> None:
        if not keys:
            return
        with self._lock, closing(self._connect()) as connection:
            connection.executemany(
                "UPDATE segments SET pinned = 0 WHERE key = ?",
                [(require_key(key),) for key in keys],
            )
            connection.commit()

    # -- exports ----------------------------------------------------------

    def commit_export(
        self, export_id: str, files: Mapping[str, Path], manifest: dict
    ) -> ExportRecord:
        require_id(export_id)
        if _MP4 not in files:
            raise ValueError("export commit requires an mp4")
        destinations: dict[str, Path] = {}
        for ext, source in files.items():
            if ext not in {"mp4", "json", "vtt"}:
                continue
            target = export_path(self.root, export_id, ext)
            target.parent.mkdir(parents=True, exist_ok=True)
            os.replace(source, target)
            destinations[ext] = target
        if "json" not in destinations:
            target = export_path(self.root, export_id, "json")
            _atomic_write_bytes(target, canonical_json(manifest).encode("utf-8"))
            destinations["json"] = target
        total_bytes = sum(path.stat().st_size for path in destinations.values())
        now = self._clock()
        with self._lock, closing(self._connect()) as connection:
            connection.execute(
                """
                INSERT OR REPLACE INTO exports
                    (id, mp4_path, manifest_path, vtt_path, bytes,
                     created_at, accessed_at, pinned)
                VALUES (?, ?, ?, ?, ?, ?, ?, 1)
                """,
                (
                    export_id,
                    str(destinations["mp4"]),
                    str(destinations["json"]),
                    str(destinations.get("vtt")) if destinations.get("vtt") else None,
                    total_bytes,
                    now,
                    now,
                ),
            )
            connection.commit()
        self._evict_to_limit()
        record = self.lookup_export(export_id)
        if record is None:  # pragma: no cover - pinned exports never evict
            raise RuntimeError("export vanished after commit")
        return record

    def lookup_export(self, export_id: str) -> ExportRecord | None:
        require_id(export_id)
        now = self._clock()
        with self._lock, closing(self._connect()) as connection:
            row = connection.execute(
                "SELECT * FROM exports WHERE id = ?", (export_id,)
            ).fetchone()
            if row is None:
                return None
            mp4 = Path(row["mp4_path"])
            manifest_path = Path(row["manifest_path"]) if row["manifest_path"] else None
            vtt_path = Path(row["vtt_path"]) if row["vtt_path"] else None
            if not mp4.exists():
                connection.execute("DELETE FROM exports WHERE id = ?", (export_id,))
                connection.commit()
                self._delete_export_files(export_id)
                return None
            if manifest_path is None or not manifest_path.exists():
                manifest_path = None
            if vtt_path is not None and not vtt_path.exists():
                vtt_path = None
            connection.execute(
                "UPDATE exports SET accessed_at = ? WHERE id = ?", (now, export_id)
            )
            connection.commit()
            meta: dict = {}
            if manifest_path is not None:
                try:
                    meta = json.loads(manifest_path.read_text(encoding="utf-8"))
                except (OSError, json.JSONDecodeError):
                    meta = {}
            return ExportRecord(
                id=export_id,
                mp4=mp4,
                manifest=manifest_path,
                vtt=vtt_path,
                meta=meta,
                bytes=int(row["bytes"]),
                pinned=bool(row["pinned"]),
            )

    def export_file(self, export_id: str, ext: str) -> Path | None:
        require_id(export_id)
        record = self.lookup_export(export_id)
        if record is None:
            return None
        return {
            "mp4": record.mp4,
            "json": record.manifest,
            "vtt": record.vtt,
        }.get(ext)

    # -- eviction ---------------------------------------------------------

    def total_bytes(self) -> int:
        with self._lock, closing(self._connect()) as connection:
            segment_bytes = connection.execute(
                "SELECT COALESCE(SUM(bytes), 0) AS total FROM segments"
            ).fetchone()["total"]
            export_bytes = connection.execute(
                "SELECT COALESCE(SUM(bytes), 0) AS total FROM exports"
            ).fetchone()["total"]
        return int(segment_bytes) + int(export_bytes)

    def sweep(self) -> int:
        """Delete expired, unpinned segments. Returns the number removed."""
        if self.ttl_seconds <= 0:
            return 0
        cutoff = self._clock() - self.ttl_seconds
        removed = 0
        with self._lock, closing(self._connect()) as connection:
            rows = connection.execute(
                "SELECT key FROM segments WHERE pinned = 0 AND accessed_at < ?",
                (cutoff,),
            ).fetchall()
            for row in rows:
                key = str(row["key"])
                connection.execute("DELETE FROM segments WHERE key = ?", (key,))
                self._delete_segment_files(key)
                removed += 1
            connection.commit()
        return removed

    def _evict_to_limit(self) -> None:
        if self.max_bytes <= 0:
            return
        with self._lock, closing(self._connect()) as connection:
            while True:
                total = int(
                    connection.execute(
                        "SELECT COALESCE(SUM(bytes), 0) AS total FROM segments"
                    ).fetchone()["total"]
                ) + int(
                    connection.execute(
                        "SELECT COALESCE(SUM(bytes), 0) AS total FROM exports"
                    ).fetchone()["total"]
                )
                if total <= self.max_bytes:
                    break
                row = connection.execute(
                    "SELECT key FROM segments WHERE pinned = 0 "
                    "ORDER BY accessed_at ASC, key ASC LIMIT 1"
                ).fetchone()
                if row is None:
                    break
                key = str(row["key"])
                connection.execute("DELETE FROM segments WHERE key = ?", (key,))
                connection.commit()
                self._delete_segment_files(key)

    def stats(self) -> dict:
        with self._lock, closing(self._connect()) as connection:
            segments = connection.execute(
                "SELECT COUNT(*) AS count, COALESCE(SUM(bytes), 0) AS total FROM segments"
            ).fetchone()
            exports = connection.execute(
                "SELECT COUNT(*) AS count, COALESCE(SUM(bytes), 0) AS total FROM exports"
            ).fetchone()
            pinned = connection.execute(
                "SELECT COUNT(*) AS count FROM segments WHERE pinned = 1"
            ).fetchone()
        return {
            "root": str(self.root),
            "maxBytes": self.max_bytes,
            "bytes": int(segments["total"]) + int(exports["total"]),
            "segmentBytes": int(segments["total"]),
            "exportBytes": int(exports["total"]),
            "segments": int(segments["count"]),
            "exports": int(exports["count"]),
            "pinnedSegments": int(pinned["count"]),
            "ttlSeconds": self.ttl_seconds,
        }
