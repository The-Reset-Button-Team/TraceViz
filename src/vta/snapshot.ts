/**
 * Checkpointed replay.
 *
 * `stateAt(run, seq)` returns the state after `seq` events:
 *   seq 0                 -> initial_state
 *   seq run.events.length -> final replayed state
 * Values outside that range are clamped. Checkpoints are stored every
 * CHECKPOINT_INTERVAL events, so a lookup replays at most that many events.
 *
 * Runs are immutable, so a per-run WeakMap cache is safe. Returned states are
 * shared immutable snapshots; consumers must not mutate them.
 */

import type { Run, State } from "./types";
import {
  applyEvent,
  cloneState,
  reducerRegistryRevision,
  VtaError,
} from "./reducer";

export const CHECKPOINT_INTERVAL = 50;

type SnapshotCache = {
  checkpoints: State[];
  eventCount: number;
  revision: number;
};

const caches = new WeakMap<Run, SnapshotCache>();

function buildCache(run: Run): SnapshotCache {
  const initial = cloneState(run.initial_state);
  const checkpoints: State[] = [initial];
  let state = initial;
  for (let index = 0; index < run.events.length; index += 1) {
    const event = run.events[index];
    if (event === undefined) {
      throw new VtaError(
        "invalid_index",
        index,
        `stateAt: missing event at index ${String(index)}`,
      );
    }
    state = applyEvent(state, event);
    if ((index + 1) % CHECKPOINT_INTERVAL === 0) {
      checkpoints.push(state);
    }
  }
  const cache: SnapshotCache = {
    checkpoints,
    eventCount: run.events.length,
    revision: reducerRegistryRevision(),
  };
  caches.set(run, cache);
  return cache;
}

function cacheFor(run: Run): SnapshotCache {
  const cached = caches.get(run);
  if (
    cached !== undefined &&
    cached.eventCount === run.events.length &&
    cached.revision === reducerRegistryRevision()
  ) {
    return cached;
  }
  return buildCache(run);
}

/**
 * State after `seq` events. `seq` must be an integer; it is clamped to
 * `[0, run.events.length]`.
 */
export function stateAt(run: Run, seq: number): State {
  if (!Number.isInteger(seq)) {
    throw new VtaError(
      "invalid_index",
      seq,
      `stateAt: seq must be an integer, got ${String(seq)}`,
    );
  }
  const clamped = Math.max(0, Math.min(seq, run.events.length));
  const cache = cacheFor(run);
  const checkpointIndex = Math.floor(clamped / CHECKPOINT_INTERVAL);
  const checkpoint = cache.checkpoints[checkpointIndex];
  if (checkpoint === undefined) {
    throw new VtaError(
      "invalid_index",
      clamped,
      `stateAt: missing checkpoint ${String(checkpointIndex)}`,
    );
  }

  let state = checkpoint;
  const firstEvent = checkpointIndex * CHECKPOINT_INTERVAL;
  for (let index = firstEvent; index < clamped; index += 1) {
    const event = run.events[index];
    if (event === undefined) {
      throw new VtaError(
        "invalid_index",
        index,
        `stateAt: missing event at index ${String(index)}`,
      );
    }
    state = applyEvent(state, event);
  }
  return state;
}
