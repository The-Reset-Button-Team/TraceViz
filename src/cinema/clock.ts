/**
 * One semantic master clock for SVG and both video lanes (P1).
 *
 * The clock stores semantic milliseconds (the manifest timeline), not wall
 * time, and maps them to replay `seq` through manifest event times. Wall time
 * and frame scheduling are injected so tests never touch rAF.
 */

import { CINEMA_DRIFT_RESYNC_MS, CINEMA_SPEEDS } from "./types";
import type { CinemaEventTime, CinemaManifest, CinemaSpeed } from "./types";

export type ClockScheduler = {
  /** Monotonic milliseconds. */
  now(): number;
  requestFrame(callback: (time: number) => void): number;
  cancelFrame(handle: number): void;
};

/** Default scheduler: rAF in the browser, setTimeout in a bare runtime. */
export const systemClockScheduler: ClockScheduler = {
  now(): number {
    if (typeof performance !== "undefined" && typeof performance.now === "function") {
      return performance.now();
    }
    return Date.now();
  },
  requestFrame(callback: (time: number) => void): number {
    if (typeof requestAnimationFrame === "function") {
      return requestAnimationFrame(callback);
    }
    return setTimeout(() => callback(Date.now()), 16) as unknown as number;
  },
  cancelFrame(handle: number): void {
    if (typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(handle);
      return;
    }
    clearTimeout(handle as unknown as ReturnType<typeof setTimeout>);
  },
};

/** Global event times from segment-relative manifest entries. */
export function manifestEventTimes(
  manifest: Pick<CinemaManifest, "segments">,
): readonly CinemaEventTime[] {
  const rows: CinemaEventTime[] = [];
  for (const segment of manifest.segments) {
    for (const eventTime of segment.eventTimesMs) {
      rows.push({ seq: eventTime.seq, ms: segment.startMs + eventTime.ms });
    }
  }
  rows.sort((left, right) => left.ms - right.ms || left.seq - right.seq);

  const deduped: CinemaEventTime[] = [];
  let previousSeq = -1;
  for (const row of rows) {
    if (row.seq === previousSeq) {
      continue;
    }
    previousSeq = row.seq;
    deduped.push(row);
  }
  return deduped;
}

/** Greatest event time at or before `ms`; 0 when the run has not started. */
export function seqAtTime(times: readonly CinemaEventTime[], ms: number): number {
  let seq = 0;
  for (const entry of times) {
    if (entry.ms > ms) {
      break;
    }
    seq = entry.seq;
  }
  return seq;
}

/** Start time of `seq`; 0 when the step is not on the timeline. */
export function timeAtSeq(times: readonly CinemaEventTime[], seq: number): number {
  for (const entry of times) {
    if (entry.seq === seq) {
      return entry.ms;
    }
  }
  return 0;
}

export type CinemaClockState = {
  readonly timeMs: number;
  readonly seq: number;
  readonly playing: boolean;
  readonly speed: CinemaSpeed;
  readonly durationMs: number;
};

export type CinemaClockDrift = {
  readonly driftMs: number;
  readonly resynced: boolean;
};

export type CinemaClockOptions = {
  readonly manifest: Pick<CinemaManifest, "segments" | "durationMs">;
  readonly scheduler?: ClockScheduler;
  readonly driftThresholdMs?: number;
  readonly initialSeq?: number;
  readonly initialSpeed?: CinemaSpeed;
  readonly onTick?: (state: CinemaClockState) => void;
  readonly onDrift?: (drift: CinemaClockDrift) => void;
};

export type CinemaClock = {
  state(): CinemaClockState;
  play(): void;
  pause(): void;
  toggle(): void;
  seekMs(ms: number): void;
  seekSeq(seq: number): void;
  setSpeed(speed: number): void;
  getSpeed(): CinemaSpeed;
  /** Compare against an observed lane time; snap when drift is too large. */
  syncTo(observedMs: number): CinemaClockDrift;
  subscribe(listener: (state: CinemaClockState) => void): () => void;
  dispose(): void;
};

function clamp(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, value));
}

function validSpeed(value: number): CinemaSpeed {
  const match = CINEMA_SPEEDS.find((speed) => speed === value);
  if (match === undefined) {
    throw new RangeError(`clock: unsupported speed ${String(value)}`);
  }
  return match;
}

export function createCinemaClock(options: CinemaClockOptions): CinemaClock {
  const scheduler = options.scheduler ?? systemClockScheduler;
  const times = manifestEventTimes(options.manifest);
  const durationMs = Math.max(0, options.manifest.durationMs);
  const driftThresholdMs = Math.max(0, options.driftThresholdMs ?? CINEMA_DRIFT_RESYNC_MS);

  let currentMs = clamp(timeAtSeq(times, options.initialSeq ?? 0), 0, durationMs);
  let playing = false;
  let speed: CinemaSpeed = options.initialSpeed ?? 1;
  let anchorRealMs = scheduler.now();
  let anchorSemanticMs = currentMs;
  let handle: number | null = null;
  const listeners = new Set<(state: CinemaClockState) => void>();

  function snapshot(): CinemaClockState {
    return {
      timeMs: currentMs,
      seq: seqAtTime(times, currentMs),
      playing,
      speed,
      durationMs,
    };
  }

  function emit(): void {
    const state = snapshot();
    options.onTick?.(state);
    for (const listener of listeners) {
      listener(state);
    }
  }

  function cancel(): void {
    if (handle !== null) {
      scheduler.cancelFrame(handle);
      handle = null;
    }
  }

  function schedule(): void {
    if (!playing || handle !== null) {
      return;
    }
    handle = scheduler.requestFrame(() => {
      handle = null;
      tick();
    });
  }

  function advance(): void {
    if (!playing) {
      return;
    }
    const elapsed = Math.max(0, scheduler.now() - anchorRealMs) * speed;
    currentMs = clamp(anchorSemanticMs + elapsed, 0, durationMs);
  }

  function tick(): void {
    if (!playing) {
      return;
    }
    advance();
    if (currentMs >= durationMs) {
      currentMs = durationMs;
      playing = false;
      emit();
      return;
    }
    emit();
    schedule();
  }

  function reanchor(): void {
    anchorRealMs = scheduler.now();
    anchorSemanticMs = currentMs;
  }

  return {
    state: snapshot,
    play(): void {
      if (playing) {
        return;
      }
      if (durationMs > 0 && currentMs >= durationMs) {
        currentMs = 0;
      }
      playing = true;
      reanchor();
      emit();
      schedule();
    },
    pause(): void {
      if (!playing) {
        return;
      }
      advance();
      playing = false;
      cancel();
      emit();
    },
    toggle(): void {
      if (playing) {
        this.pause();
      } else {
        this.play();
      }
    },
    seekMs(ms: number): void {
      advance();
      currentMs = clamp(ms, 0, durationMs);
      reanchor();
      emit();
    },
    seekSeq(seq: number): void {
      this.seekMs(timeAtSeq(times, seq));
    },
    setSpeed(next: number): void {
      const resolved = validSpeed(next);
      advance();
      speed = resolved;
      reanchor();
      emit();
    },
    getSpeed(): CinemaSpeed {
      return speed;
    },
    syncTo(observedMs: number): CinemaClockDrift {
      advance();
      const target = clamp(observedMs, 0, durationMs);
      const driftMs = target - currentMs;
      const resynced = Math.abs(driftMs) > driftThresholdMs;
      if (resynced) {
        currentMs = target;
        reanchor();
        emit();
      }
      const drift: CinemaClockDrift = { driftMs, resynced };
      options.onDrift?.(drift);
      return drift;
    },
    subscribe(listener: (state: CinemaClockState) => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    dispose(): void {
      cancel();
      playing = false;
      listeners.clear();
    },
  };
}
