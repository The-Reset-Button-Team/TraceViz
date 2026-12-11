/**
 * Segment planning and prefetch priority (P1).
 *
 * A segment is the unit of cache reuse and of one MP4. It owns a source-state
 * frame plus the transitions for up to `CINEMA_SEGMENT_EVENTS` events or
 * `CINEMA_SEGMENT_MS` of timeline, whichever comes first. Frames are rebased
 * so each segment starts at t=0; the manifest puts them back on the global
 * timeline with `segment.startMs`.
 */

import { canonicalHashSync } from "../vta/canonical";
import { segmentKey } from "./keys";
import { CINEMA_SEGMENT_EVENTS, CINEMA_SEGMENT_MS } from "./types";
import type { CinemaEvent, CinemaFrame, CinemaScript, CinemaSegment } from "./types";

export type CinemaSegmentPlanOptions = {
  readonly maxEvents?: number;
  readonly maxMs?: number;
};

function durationOf(frame: CinemaFrame | undefined): number {
  return frame === undefined ? 0 : Math.max(0, frame.durationMs);
}

/** Duration of event `index`, i.e. the transition described by frame index+1. */
export function eventDurationMs(script: CinemaScript, index: number): number {
  return durationOf(script.frames[index + 1]);
}

function eventsFor(script: CinemaScript, startSeq: number, endSeq: number): CinemaEvent[] {
  const events: CinemaEvent[] = [];
  for (let seq = startSeq + 1; seq <= endSeq; seq += 1) {
    const event = script.frames[seq]?.event;
    if (event !== null && event !== undefined) {
      events.push(event);
    }
  }
  return events;
}

function buildSegment(
  script: CinemaScript,
  index: number,
  startSeq: number,
  endSeq: number,
): CinemaSegment {
  const frames = script.frames;
  const source = frames[startSeq];
  if (source === undefined) {
    throw new RangeError(`segments: missing frame ${String(startSeq)}`);
  }

  // Global start of the first event owned by this segment. The source frame
  // itself belongs to the previous transition, so it is always rebased to 0.
  const baseMs = frames[startSeq + 1]?.startMs ?? source.startMs;

  const segmentFrames: CinemaFrame[] = [];
  for (let seq = startSeq; seq <= endSeq; seq += 1) {
    const frame = frames[seq];
    if (frame === undefined) {
      continue;
    }
    segmentFrames.push({
      ...frame,
      startMs: seq === startSeq ? 0 : Math.max(0, frame.startMs - baseMs),
    });
  }

  const last = frames[endSeq];
  const durationMs =
    last === undefined
      ? 0
      : Math.max(0, last.startMs - baseMs + durationOf(last));

  const key = segmentKey({
    schemaVersion: script.schemaVersion,
    rendererVersion: script.rendererVersion,
    template: script.provenance.template,
    theme: script.theme,
    layoutVersion: script.layoutVersion,
    recipesHash: script.recipesHash,
    fps: script.canvas.fps,
    width: script.canvas.width,
    height: script.canvas.height,
    // The state hash is a canonical, collision-resistant stand-in for the
    // full state; it is stable across runs and forks.
    stateBefore: source.stateHash,
    events: eventsFor(script, startSeq, endSeq),
    // The source frame is a zero-duration state snapshot; only transition
    // captions are burned into the segment, so they are the key inputs.
    narrationHash: canonicalHashSync(
      segmentFrames.slice(1).map((frame) => frame.narration),
    ),
  });

  return {
    index,
    key,
    startSeq,
    endSeq,
    startMs: baseMs,
    durationMs,
    frames: segmentFrames,
  };
}

/**
 * Greedy segment plan. Each segment grows until the next event would exceed
 * the event or time budget; a single event larger than `maxMs` still forms
 * one segment. A run with no events still gets one static source segment.
 */
export function planSegments(
  script: CinemaScript,
  options: CinemaSegmentPlanOptions = {},
): readonly CinemaSegment[] {
  const eventCount = Math.max(0, script.frames.length - 1);
  const maxEvents = Math.max(1, Math.floor(options.maxEvents ?? CINEMA_SEGMENT_EVENTS));
  const maxMs = Math.max(0, options.maxMs ?? CINEMA_SEGMENT_MS);

  if (eventCount === 0) {
    return [buildSegment(script, 0, 0, 0)];
  }

  const segments: CinemaSegment[] = [];
  let startSeq = 0;
  let index = 0;

  while (startSeq < eventCount) {
    let endSeq = startSeq;
    let elapsed = 0;
    while (endSeq < eventCount && endSeq - startSeq < maxEvents) {
      const duration = eventDurationMs(script, endSeq);
      if (endSeq > startSeq && elapsed + duration > maxMs) {
        break;
      }
      elapsed += duration;
      endSeq += 1;
    }
    segments.push(buildSegment(script, index, startSeq, endSeq));
    startSeq = endSeq;
    index += 1;
  }

  return segments;
}

/** Global timeline length of a plan, used by the manifest. */
export function totalDurationMs(segments: readonly CinemaSegment[]): number {
  let duration = 0;
  for (const segment of segments) {
    duration = Math.max(duration, segment.startMs + segment.durationMs);
  }
  return duration;
}

/** Index of the segment containing `seq`; falls back to the nearest edge. */
export function segmentIndexForSeq(
  segments: readonly CinemaSegment[],
  seq: number,
): number {
  if (segments.length === 0) {
    return -1;
  }
  for (let index = 0; index < segments.length; index += 1) {
    const segment = segments[index];
    if (segment !== undefined && seq >= segment.startSeq && seq <= segment.endSeq) {
      return index;
    }
  }
  for (let index = segments.length - 1; index >= 0; index -= 1) {
    const segment = segments[index];
    if (segment !== undefined && segment.startSeq <= seq) {
      return index;
    }
  }
  return 0;
}

export type CinemaPrefetchOptions = {
  /** Step currently on screen; defaults to the first segment. */
  readonly cursorSeq?: number;
  /** First divergent step, if the two lanes differ. */
  readonly divergenceSeq?: number;
  /** What the user sees first; defaults to seq 0. */
  readonly firstVisibleSeq?: number;
};

/**
 * Prefetch order: first visible segment, then the divergence and its
 * neighbours, then everything ahead of the cursor, then the rest. Duplicate
 * keys (shared prefixes) are coalesced.
 */
export function prefetchOrder(
  segments: readonly CinemaSegment[],
  options: CinemaPrefetchOptions = {},
): readonly CinemaSegment[] {
  const ordered: CinemaSegment[] = [];
  const seen = new Set<string>();

  const add = (index: number): void => {
    const segment = segments[index];
    if (segment === undefined || seen.has(segment.key)) {
      return;
    }
    seen.add(segment.key);
    ordered.push(segment);
  };

  add(segmentIndexForSeq(segments, options.firstVisibleSeq ?? 0));

  if (options.divergenceSeq !== undefined) {
    const divergence = segmentIndexForSeq(segments, options.divergenceSeq);
    add(divergence);
    add(divergence + 1);
    add(divergence - 1);
  }

  const cursor = segmentIndexForSeq(segments, options.cursorSeq ?? options.firstVisibleSeq ?? 0);
  for (let index = Math.max(0, cursor); index < segments.length; index += 1) {
    add(index);
  }
  for (let index = 0; index < segments.length; index += 1) {
    add(index);
  }

  return ordered;
}
