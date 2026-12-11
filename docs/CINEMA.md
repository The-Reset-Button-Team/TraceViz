# CINEMA — interactive Manim video, downstream of the trace

Status: contract for the Cinema layer. The SVG/replay Workbench remains
authoritative and must work offline. Manim is an optional presenter.

## Promise

Pause at a semantic step, change the world, and only the affected video suffix is
rendered. The prefix is content-addressed and reused. The Diagram view shows the
authoritative SVG, the Cinema view plays the videos large, and Split shows both;
they start together, share one speed control, mark the divergence, and the video
can be exported.

## Trust boundary

```
TraceScript -> src/lang -> src/vta (validate, stateAt) -> src/fork -> src/cinema script
                                                              -> src/render SceneView/recipes
                                                              -> renderer service (Manim) -> video
```

- The renderer draws a **CinemaScript** (data). It never executes learner code,
  computes state, or decides correctness.
- Every video/manifest carries `runId`, the trust label and `authoritative: "svg"`.
  Unverified runs are watermarked `Unverified`; labels are never upgraded.
- A failed validation never renders as `Reference`.

## CinemaScript (TS -> Python)

Built by `src/cinema/script.ts` from a validated `Run`:

- `frames[]`: one per semantic step with `seq`, `startMs`, `durationMs`,
  `scene` (normalized `SceneView` from `sceneFromState`), `event`,
  `recipe` (`kind`/`durationMs`/`easing`), `narration`, `changedIds`, `stateHash`.
- provenance: run id, pack/template, theme, label, validation ok/hash.
- optional `fork` (seq, kind, summary) and `divergence` (seq).
- `schemaVersion = "cinema/v1"`, fixed `fps = 30`.

The TS side computes all view decisions; Python only interpolates and encodes.
This prevents duplicated visual logic between SVG and video.

Templates: `ArrayRow`, `LinkedList`, `StackQueue`, `Graph`, `Scheduler`, `Paging`,
`BTree`, `Transactions`. The systems templates are drawn by both backends from the same
`SceneView`; the scheduler shows a Gantt timeline, the paging view shows frames
and the reference string, and the B+ tree view lays out multi-key nodes by level.
The video palette mirrors `src/app/tokens.css` (neutral baseline, blue accent,
semantic danger/success) so the video and the SVG stage speak one colour
language. The Manim backend groups the plan by semantic step and plays real
`Transform`/`FadeIn`/`Circumscribe` animations; the SVG primitives animate CSS
transforms, so both views preserve identity instead of snapping.

## Segments and cache

- Planner: up to `CINEMA_SEGMENT_EVENTS` (default 10) events or
  `CINEMA_SEGMENT_MS` (default 5000), whichever first.
- Cache key = SHA-256 of canonical:
  `{schema, rendererVersion, manimVersion, template, themeTokensHash,
  layoutVersion, recipesHash, fps, size, fontsHash, stateBefore,
  narrationHash, events[start:end]}`. Narration is burned into the video, so a
  note edit must miss the cache.
  It excludes run id/parent so equal prefixes are shared.
- Data/decision forks reuse all segments before the fork; the segment containing
  the fork and later segments render. Code forks miss from the first divergent
  segment. This is the partial-regeneration behaviour.
- Service cache: content-addressed files + SQLite index, LRU by bytes
  (`CINEMA_CACHE_GB`), pinned exports. Client cache: Cache API/IndexedDB.
- Prefetch: first visible segment, divergence-adjacent, then ahead of cursor;
  coalesce duplicate keys; cancel stale jobs.

## Service API

```
GET  /healthz                         versions, GPU/encoder, font hash
POST /v1/segments {key, script}       200 cached | 202 {jobId}
GET  /v1/segments/{key}.mp4|.json|.jpg
POST /v1/exports {lanes, keys, chapters, divergence} -> {jobId}
GET  /v1/exports/{id}.mp4
GET  /v1/jobs/{id}
```

Segment and export responses are immutable (`ETag`). Inputs are schema-limited;
no `eval`, no source execution.

## Playback and sync

- Per-segment MP4 swap (two muted `<video>` elements per lane; preload + frame
  callback swap). HLS/fMP4 is an optional continuous/export artifact.
- One semantic master clock (`src/cinema/clock.ts`, rAF) drives SVG and both
  videos. Speed 0.5/1/1.5/2 sets clock rate and both `playbackRate`s.
- Both lanes play only after their first segments are ready. If a run ends
  earlier, its lane holds the last frame.
- Seeking maps time <-> seq from the manifest; drift > 100 ms resyncs.
- Pause/edit/fork: pause clock and videos, rebuild the challenger script,
  prefetch the divergence segment, seek to fork-1, show/burn the divergence
  callout, resume together.
- Reduced motion: poster/first frame, no autoplay.
- Service absent: "Cinema unavailable; SVG only".

## GPU honesty

ManimCE `--renderer=opengl` under headless EGL uses the GPU for OpenGL
rasterization; `h264_nvenc`/VAAPI accelerates encoding. Manim is not a CUDA
renderer and text/vector work may stay CPU-bound. CPU Cairo + `libx264` is the
fallback; pixel goldens run on CPU/llvmpipe because drivers vary.

## Local demo (no Docker)

`npm run dev` starts the FastAPI renderer and Vite on 5174. The default
`CINEMA_RENDERER=auto` uses Manim when it is installed (the semantic-step scene
keeps the 3b1b-style continuity and is cached), otherwise Pillow.
`npm run cinema:pillow` requests the fastest deterministic backend;
`npm run cinema:manim` forces Manim explicitly. Both consume the identical
`FramePlan`; either way the browser plays the same segments. Manim is an
optional presenter, not a requirement for the workbench. `GET /healthz` reports
which backend is active.

## Export

`POST /v1/exports` stitches cached segments with ffmpeg:
baseline, challenger, or side-by-side; title + trust label + chapters +
divergence callout + narration VTT. Download MP4 + manifest JSON + VTT.
Offline export requires all needed segments in the client cache.

## Study harness

Local-first `src/study/`: versioned consent, block randomization seeded by
`STUDY_SALT`, immutable assignment, pre/post/delayed tests, event log,
pseudonymous `study_id`, IndexedDB, JSON/CSV export, delete. Arms:
`text`, `svg`, `cinema_passive`, `cinema_interactive` (block 8, two per arm).
No PII, no LLM. Normal app use works with study mode off. Optional central sync
to the existing `apps/api` study routes is a later adapter.

## Flags

- `VITE_CINEMA_ENABLED=true|false`
- `VITE_RENDER_URL=http://localhost:8000`
- Service: `CINEMA_RENDERER=auto|pillow|manim`, `CINEMA_GPU=0|1`,
  `CINEMA_ENCODER=libx264|nvenc`, `CINEMA_CACHE_GB`,
  `CINEMA_SEGMENT_EVENTS`, `CINEMA_SEGMENT_MS`.

## Verification

```bash
corepack pnpm test -- src/cinema src/study
corepack pnpm typecheck && corepack pnpm lint && corepack pnpm build
python -m pytest -q renderer/tests
docker compose --profile cinema up --build
curl -sf http://localhost:8000/healthz
ffprobe -v error -show_streams export.mp4
```
