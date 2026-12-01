/**
 * In-memory Cinema telemetry (P1).
 *
 * Records the events that matter for the Cinema promise (time to first frame,
 * prefix reuse, drift, dropped frames, export) and derives a summary. Nothing
 * leaves the process unless the caller serialises `toJSON()`.
 */

import type { CinemaTelemetryEvent } from "./types";

export type CinemaTelemetrySummary = {
  readonly eventCount: number;
  readonly ttffMs: number | null;
  readonly cacheHits: number;
  readonly segmentsRequested: number;
  readonly forkUpdates: number;
  readonly forkReused: number;
  readonly driftMs: number;
  readonly driftEvents: number;
  readonly droppedFrames: number;
  readonly exportCount: number;
  readonly exportMs: number | null;
  readonly exportBytes: number;
  readonly healthProbes: number;
  readonly healthFailures: number;
  readonly healthMs: number | null;
};

export type CinemaTelemetryListener = (event: CinemaTelemetryEvent) => void;

export type CinemaTelemetry = {
  record(event: CinemaTelemetryEvent): void;
  events(): readonly CinemaTelemetryEvent[];
  summary(): CinemaTelemetrySummary;
  subscribe(listener: CinemaTelemetryListener): () => void;
  toJSON(): {
    readonly events: readonly CinemaTelemetryEvent[];
    readonly summary: CinemaTelemetrySummary;
  };
  clear(): void;
  size(): number;
};

export type CinemaTelemetryOptions = {
  /** Ring-buffer cap; summary counters are unaffected. Default 5000. */
  readonly maxEvents?: number;
};

export function createTelemetry(
  options: CinemaTelemetryOptions = {},
): CinemaTelemetry {
  const maxEvents = Math.max(1, Math.floor(options.maxEvents ?? 5_000));
  const buffer: CinemaTelemetryEvent[] = [];
  const listeners = new Set<CinemaTelemetryListener>();

  let eventCount = 0;
  let ttffMs: number | null = null;
  let cacheHits = 0;
  let segmentsRequested = 0;
  let forkUpdates = 0;
  let forkReused = 0;
  let driftMs = 0;
  let driftEvents = 0;
  let droppedFrames = 0;
  let exportCount = 0;
  let exportMs: number | null = null;
  let exportBytes = 0;
  let healthProbes = 0;
  let healthFailures = 0;
  let healthMs: number | null = null;

  function reset(): void {
    buffer.length = 0;
    eventCount = 0;
    ttffMs = null;
    cacheHits = 0;
    segmentsRequested = 0;
    forkUpdates = 0;
    forkReused = 0;
    driftMs = 0;
    driftEvents = 0;
    droppedFrames = 0;
    exportCount = 0;
    exportMs = null;
    exportBytes = 0;
    healthProbes = 0;
    healthFailures = 0;
    healthMs = null;
  }

  function summarize(): CinemaTelemetrySummary {
    return {
      eventCount,
      ttffMs,
      cacheHits,
      segmentsRequested,
      forkUpdates,
      forkReused,
      driftMs,
      driftEvents,
      droppedFrames,
      exportCount,
      exportMs,
      exportBytes,
      healthProbes,
      healthFailures,
      healthMs,
    };
  }

  return {
    record(event: CinemaTelemetryEvent): void {
      eventCount += 1;
      switch (event.kind) {
        case "health":
          healthProbes += 1;
          healthMs = event.ms;
          if (!event.ok) {
            healthFailures += 1;
          }
          break;
        case "segment_requested":
          segmentsRequested += 1;
          break;
        case "first_frame":
          if (ttffMs === null) {
            ttffMs = event.ms;
          }
          break;
        case "segment_cache_hit":
          cacheHits += 1;
          break;
        case "fork_update":
          forkUpdates += 1;
          forkReused = event.reused;
          break;
        case "playback_drift":
          driftEvents += 1;
          driftMs = Math.max(driftMs, Math.abs(event.ms));
          break;
        case "dropped_frames":
          droppedFrames += event.count;
          break;
        case "export":
          exportCount += 1;
          exportMs = event.ms;
          exportBytes = event.bytes;
          break;
        case "speed_change":
        case "seek":
          break;
      }

      buffer.push(event);
      if (buffer.length > maxEvents) {
        buffer.shift();
      }
      for (const listener of listeners) {
        listener(event);
      }
    },
    events(): readonly CinemaTelemetryEvent[] {
      return [...buffer];
    },
    summary: summarize,
    subscribe(listener: CinemaTelemetryListener): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    toJSON(): {
      readonly events: readonly CinemaTelemetryEvent[];
      readonly summary: CinemaTelemetrySummary;
    } {
      return { events: [...buffer], summary: summarize() };
    },
    clear(): void {
      reset();
    },
    size(): number {
      return buffer.length;
    },
  };
}
