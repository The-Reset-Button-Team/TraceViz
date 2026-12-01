from __future__ import annotations

import time
from pathlib import Path

import pytest

from renderer.cache import Cache
from renderer.canon import sha256_hex
from renderer.paths import export_path, segment_path


class Clock:
    def __init__(self) -> None:
        self.value = 1_000.0

    def __call__(self) -> float:
        return self.value

    def advance(self, seconds: float) -> None:
        self.value += seconds


def key(name: str) -> str:
    return sha256_hex(name)


def test_store_and_lookup(tmp_path: Path):
    clock = Clock()
    cache = Cache(tmp_path / "cache", max_bytes=0, ttl_seconds=0, clock=clock)
    record = cache.store_bytes(
        key("a"), b"mp4-data" * 10, b"jpg-data", {"scriptHash": "h", "durationMs": 400}
    )
    assert record.bytes > 0
    assert cache.segment_file(key("a"), "mp4").read_bytes() == b"mp4-data" * 10
    assert cache.segment_file(key("a"), "jpg").read_bytes() == b"jpg-data"
    meta = cache.segment_file(key("a"), "json")
    assert b"scriptHash" in meta.read_bytes()
    assert cache.stats()["segments"] == 1


def test_idempotent_store_does_not_duplicate(tmp_path: Path):
    cache = Cache(tmp_path / "cache", max_bytes=0, ttl_seconds=0)
    cache.store_bytes(key("a"), b"one", None, {"scriptHash": "h"})
    before = cache.stats()
    cache.store_bytes(key("a"), b"one", None, {"scriptHash": "h"})
    after = cache.stats()
    assert before["segments"] == after["segments"] == 1
    assert before["bytes"] == after["bytes"]


def test_lru_evicts_least_recently_accessed(tmp_path: Path):
    clock = Clock()
    cache = Cache(tmp_path / "cache", max_bytes=1_000, ttl_seconds=0, clock=clock)
    cache.store_bytes(key("a"), b"a" * 400, None, {"scriptHash": "a"})
    clock.advance(1)
    cache.store_bytes(key("b"), b"b" * 400, None, {"scriptHash": "b"})
    clock.advance(1)
    assert cache.lookup_segment(key("a")) is not None  # touch A
    clock.advance(1)
    cache.store_bytes(key("c"), b"c" * 400, None, {"scriptHash": "c"})
    assert cache.lookup_segment(key("a")) is not None
    assert cache.lookup_segment(key("b")) is None
    assert cache.lookup_segment(key("c")) is not None


def test_pinned_segments_survive_lru(tmp_path: Path):
    clock = Clock()
    cache = Cache(tmp_path / "cache", max_bytes=900, ttl_seconds=0, clock=clock)
    cache.store_bytes(key("a"), b"a" * 400, None, {"scriptHash": "a"})
    cache.pin([key("a")])
    clock.advance(1)
    cache.store_bytes(key("b"), b"b" * 400, None, {"scriptHash": "b"})
    assert cache.lookup_segment(key("a")) is not None
    assert cache.lookup_segment(key("b")) is not None
    clock.advance(1)
    cache.store_bytes(key("c"), b"c" * 400, None, {"scriptHash": "c"})
    assert cache.lookup_segment(key("a")) is not None
    assert cache.lookup_segment(key("b")) is None
    assert cache.lookup_segment(key("c")) is not None


def test_ttl_expiry_and_pinned_exemption(tmp_path: Path):
    clock = Clock()
    cache = Cache(
        tmp_path / "cache", max_bytes=0, ttl_seconds=10, clock=clock
    )
    cache.store_bytes(key("a"), b"a", None, {"scriptHash": "a"})
    cache.store_bytes(key("b"), b"b", None, {"scriptHash": "b"})
    cache.pin([key("b")])
    clock.advance(11)
    assert cache.lookup_segment(key("a")) is None
    assert cache.lookup_segment(key("b")) is not None
    clock.advance(20)
    assert cache.lookup_segment(key("b")) is not None  # pinned ignores TTL


def test_sweep_removes_expired_unpinned(tmp_path: Path):
    clock = Clock()
    cache = Cache(tmp_path / "cache", max_bytes=0, ttl_seconds=5, clock=clock)
    cache.store_bytes(key("a"), b"a", None, {"scriptHash": "a"})
    cache.store_bytes(key("b"), b"b", None, {"scriptHash": "b"})
    cache.pin([key("b")])
    clock.advance(10)
    assert cache.sweep() == 1
    assert cache.lookup_segment(key("a")) is None
    assert cache.lookup_segment(key("b")) is not None


def test_atomic_writes_leave_no_temp_files(tmp_path: Path):
    cache = Cache(tmp_path / "cache", max_bytes=0, ttl_seconds=0)
    cache.store_bytes(key("a"), b"a", b"j", {"scriptHash": "a"})
    leftovers = list((tmp_path / "cache").rglob("*.tmp-*"))
    assert leftovers == []


def test_path_traversal_is_rejected(tmp_path: Path):
    root = tmp_path / "cache"
    root.mkdir()
    with pytest.raises(ValueError):
        segment_path(root, "../../etc", "mp4")
    with pytest.raises(ValueError):
        segment_path(root, "a" * 64, "exe")
    with pytest.raises(ValueError):
        export_path(root, "not-an-id", "mp4")
    resolved = segment_path(root, key("a"), "mp4")
    assert root.resolve() in resolved.parents


def test_export_commit_and_lookup(tmp_path: Path):
    cache = Cache(tmp_path / "cache", max_bytes=0, ttl_seconds=0)
    work = tmp_path / "work"
    work.mkdir()
    mp4 = work / "e.mp4"
    mp4.write_bytes(b"video")
    vtt = work / "e.vtt"
    vtt.write_text("WEBVTT\n", encoding="utf-8")
    export_id = "a" * 32
    cache.commit_export(export_id, {"mp4": mp4, "vtt": vtt}, {"exportId": export_id})
    record = cache.lookup_export(export_id)
    assert record is not None
    assert record.mp4.read_bytes() == b"video"
    assert record.vtt.read_text(encoding="utf-8").startswith("WEBVTT")
    assert record.meta["exportId"] == export_id
    assert record.pinned
    assert cache.export_file(export_id, "json") is not None
