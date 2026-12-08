/**
 * Page replacement runtime. `access` is the page reference; `fault`, the
 * policy-specific victim builtin, and `load` make the miss explicit in the
 * trace. The frame state is the replay truth.
 */

import type { BuiltinSpec, Reducer } from "../types";
import type { EventType, Input, State, TraceEvent } from "../../vta/types";
import { asInteger, asNumber, argument, valueAt } from "../util";
import { pagingInput } from "./input";

export type PageHistoryEntry = {
  page: number;
  hit: boolean;
  frame: number | null;
  evicted: number | null;
};

export type PagingState = {
  frames: (number | null)[];
  loadedAt: number[];
  lastUsed: number[];
  references: number[];
  cursor: number;
  hits: number;
  faults: number;
  lastPage: number | null;
  lastHit: boolean;
  selectedFrame: number | null;
  evicted: number | null;
  faultPage: number | null;
  needsLoad: boolean;
  history: PageHistoryEntry[];
};

type VictimPolicy = "fifo" | "lru" | "optimal";

function asPagingState(state: State): PagingState {
  return state as unknown as PagingState;
}

export function initPagingState(input: Input): State {
  const parsed = pagingInput(input);
  return {
    frames: Array.from({ length: parsed.frames }, () => null),
    loadedAt: Array.from({ length: parsed.frames }, () => -1),
    lastUsed: Array.from({ length: parsed.frames }, () => -1),
    references: [...parsed.references],
    cursor: 0,
    hits: 0,
    faults: 0,
    lastPage: null,
    lastHit: false,
    selectedFrame: null,
    evicted: null,
    faultPage: null,
    needsLoad: false,
    history: [],
  };
}

function frameOf(state: PagingState, index: number): number | null {
  if (index < 0 || index >= state.frames.length) {
    throw new Error(`frame ${String(index)} is out of range`);
  }
  return state.frames[index] ?? null;
}

function emptyFrame(state: PagingState): number {
  return state.frames.findIndex((page) => page === null);
}

function nextUse(state: PagingState, page: number): number {
  for (let index = state.cursor; index < state.references.length; index += 1) {
    if (state.references[index] === page) {
      return index;
    }
  }
  return Number.POSITIVE_INFINITY;
}

function victim(state: PagingState, policy: VictimPolicy): number {
  const empty = emptyFrame(state);
  if (empty >= 0) {
    return empty;
  }
  let best = 0;
  if (policy === "fifo") {
    for (let index = 1; index < state.frames.length; index += 1) {
      if ((state.loadedAt[index] ?? -1) < (state.loadedAt[best] ?? -1)) {
        best = index;
      }
    }
    return best;
  }
  if (policy === "lru") {
    for (let index = 1; index < state.frames.length; index += 1) {
      if ((state.lastUsed[index] ?? -1) < (state.lastUsed[best] ?? -1)) {
        best = index;
      }
    }
    return best;
  }
  let bestNext = Number.NEGATIVE_INFINITY;
  for (let index = 0; index < state.frames.length; index += 1) {
    const page = state.frames[index];
    const use =
      page === null || page === undefined
        ? Number.NEGATIVE_INFINITY
        : nextUse(state, page);
    if (use > bestNext) {
      best = index;
      bestNext = use;
    }
  }
  return best;
}

function payloadFrame(event: TraceEvent): number {
  return asInteger(event.payload.index, "payload.index");
}

function payloadPage(event: TraceEvent): number {
  return asInteger(event.payload.new_value, "payload.new_value");
}

export const pagingBuiltins: readonly BuiltinSpec[] = [
  {
    name: "ref_count",
    arity: 0,
    eventType: null,
    compute(state) {
      return {
        payload: {},
        returnValue: asPagingState(state).references.length,
      };
    },
  },
  {
    name: "page_at",
    arity: 1,
    eventType: null,
    compute(state, args) {
      const index = asInteger(argument(args, 0, "page_at"), "page_at index");
      const current = asPagingState(state);
      return {
        payload: {},
        returnValue: valueAt(current.references, index, "references"),
      };
    },
  },
  {
    name: "access",
    arity: 1,
    eventType: "read",
    compute(state, args) {
      const index = asInteger(argument(args, 0, "access"), "access index");
      const current = asPagingState(state);
      const page = valueAt(current.references, index, "references");
      return {
        payload: { index, value: page },
        returnValue: current.frames.includes(page) ? 1 : 0,
      };
    },
  },
  {
    name: "fault",
    arity: 0,
    eventType: "not_found",
    compute() {
      return { payload: {}, returnValue: null };
    },
  },
  {
    name: "victim_fifo",
    arity: 0,
    eventType: "found",
    compute(state) {
      const frame = victim(asPagingState(state), "fifo");
      return { payload: { index: frame }, returnValue: frame };
    },
  },
  {
    name: "victim_lru",
    arity: 0,
    eventType: "found",
    compute(state) {
      const frame = victim(asPagingState(state), "lru");
      return { payload: { index: frame }, returnValue: frame };
    },
  },
  {
    name: "victim_optimal",
    arity: 0,
    eventType: "found",
    compute(state) {
      const frame = victim(asPagingState(state), "optimal");
      return { payload: { index: frame }, returnValue: frame };
    },
  },
  {
    name: "load",
    arity: 2,
    eventType: "write",
    compute(state, args) {
      const frame = asInteger(argument(args, 0, "load"), "load frame");
      const page = asInteger(argument(args, 1, "load"), "load page");
      const current = asPagingState(state);
      const old = frameOf(current, frame) ?? -1;
      return {
        payload: { index: frame, old_value: old, new_value: page },
        returnValue: null,
      };
    },
  },
];

export const pagingReducers: Partial<Record<EventType, Reducer>> = {
  read(state, event) {
    const current = asPagingState(state);
    const index = asInteger(event.payload.index, "read.index");
    const page = asInteger(event.payload.value, "read.value");
    if (index !== current.cursor) {
      throw new Error(
        `access expected reference ${String(current.cursor)}, got ${String(index)}`,
      );
    }
    current.cursor = index + 1;
    current.lastPage = page;
    current.selectedFrame = null;
    current.evicted = null;
    current.needsLoad = false;
    const hitFrame = current.frames.indexOf(page);
    current.lastHit = hitFrame >= 0;
    if (hitFrame >= 0) {
      current.hits += 1;
      current.lastUsed[hitFrame] = index;
      current.history.push({
        page,
        hit: true,
        frame: hitFrame,
        evicted: null,
      });
    }
    return { ...current };
  },
  not_found(state) {
    const current = asPagingState(state);
    if (current.lastPage === null) {
      throw new Error("fault requires a preceding access");
    }
    current.faults += 1;
    current.faultPage = current.lastPage;
    current.needsLoad = true;
    return { ...current };
  },
  found(state, event) {
    const current = asPagingState(state);
    const frame = asInteger(event.payload.index, "found.index");
    frameOf(current, frame);
    current.selectedFrame = frame;
    return { ...current };
  },
  write(state, event) {
    const current = asPagingState(state);
    const frame = payloadFrame(event);
    const oldValue = asNumber(event.payload.old_value, "write.old_value");
    const page = payloadPage(event);
    const before = frameOf(current, frame) ?? -1;
    if (before !== oldValue) {
      throw new Error(
        `load expected frame ${String(frame)} to hold ${String(before)}`,
      );
    }
    if (current.selectedFrame !== null && current.selectedFrame !== frame) {
      throw new Error(
        `load wrote frame ${String(frame)}, expected selected frame ${String(
          current.selectedFrame,
        )}`,
      );
    }
    const accessIndex = Math.max(0, current.cursor - 1);
    current.frames[frame] = page;
    current.loadedAt[frame] = accessIndex;
    current.lastUsed[frame] = accessIndex;
    current.evicted = before >= 0 ? before : null;
    current.history.push({
      page,
      hit: false,
      frame,
      evicted: before >= 0 ? before : null,
    });
    current.needsLoad = false;
    return { ...current };
  },
};

export { victim as chooseVictim };
