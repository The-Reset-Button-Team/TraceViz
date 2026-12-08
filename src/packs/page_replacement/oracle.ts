/**
 * Page replacement oracle. Independent of src/lang: it re-runs FIFO, LRU or
 * Optimal from the input and compares the frame state and every eviction.
 */

import type { OracleResult, Run } from "../../vta/types";
import {
  asInteger,
  asRecord,
  fail,
  failAt,
  messageOf,
  ok,
} from "../util";
import { pagingInput, type PagingInput } from "./input";

type Policy = "fifo" | "lru" | "optimal";

const POLICY_BY_ALGO: Readonly<Record<string, Policy>> = {
  page_fifo: "fifo",
  page_lru: "lru",
  page_optimal: "optimal",
};

type Entry = {
  page: number;
  hit: boolean;
  frame: number;
  evicted: number | null;
};

type Reference = {
  frames: (number | null)[];
  hits: number;
  faults: number;
  history: Entry[];
};

function nextUse(
  references: readonly number[],
  from: number,
  page: number,
): number {
  for (let index = from; index < references.length; index += 1) {
    if (references[index] === page) {
      return index;
    }
  }
  return Number.POSITIVE_INFINITY;
}

function victim(
  policy: Policy,
  frames: readonly (number | null)[],
  loadedAt: readonly number[],
  lastUsed: readonly number[],
  references: readonly number[],
  cursor: number,
): number {
  const empty = frames.findIndex((page) => page === null);
  if (empty >= 0) {
    return empty;
  }
  let best = 0;
  if (policy === "fifo") {
    for (let index = 1; index < frames.length; index += 1) {
      if ((loadedAt[index] ?? -1) < (loadedAt[best] ?? -1)) {
        best = index;
      }
    }
    return best;
  }
  if (policy === "lru") {
    for (let index = 1; index < frames.length; index += 1) {
      if ((lastUsed[index] ?? -1) < (lastUsed[best] ?? -1)) {
        best = index;
      }
    }
    return best;
  }
  let bestNext = Number.NEGATIVE_INFINITY;
  for (let index = 0; index < frames.length; index += 1) {
    const page = frames[index];
    const use =
      page === null || page === undefined
        ? Number.NEGATIVE_INFINITY
        : nextUse(references, cursor, page);
    if (use > bestNext) {
      best = index;
      bestNext = use;
    }
  }
  return best;
}

function reference(input: PagingInput, policy: Policy): Reference {
  const frames: (number | null)[] = Array.from(
    { length: input.frames },
    () => null,
  );
  const loadedAt = Array.from({ length: input.frames }, () => -1);
  const lastUsed = Array.from({ length: input.frames }, () => -1);
  const history: Entry[] = [];
  let hits = 0;
  let faults = 0;

  input.references.forEach((page, index) => {
    const hitFrame = frames.indexOf(page);
    if (hitFrame >= 0) {
      hits += 1;
      lastUsed[hitFrame] = index;
      history.push({ page, hit: true, frame: hitFrame, evicted: null });
      return;
    }
    faults += 1;
    const frame = victim(
      policy,
      frames,
      loadedAt,
      lastUsed,
      input.references,
      index + 1,
    );
    const evicted = frames[frame];
    frames[frame] = page;
    loadedAt[frame] = index;
    lastUsed[frame] = index;
    history.push({
      page,
      hit: false,
      frame,
      evicted: evicted === null || evicted === undefined ? null : evicted,
    });
  });

  return { frames, hits, faults, history };
}

function parseFrames(value: unknown): (number | null)[] | null {
  if (!Array.isArray(value)) {
    return null;
  }
  return value.map((entry, index) => {
    if (entry === null) {
      return null;
    }
    return asInteger(entry, `final_state.frames[${index}]`);
  });
}

function parseHistory(value: unknown): Entry[] | null {
  if (!Array.isArray(value)) {
    return null;
  }
  const history: Entry[] = [];
  for (let index = 0; index < value.length; index += 1) {
    const record = asRecord(value[index], `history[${index}]`);
    const evicted = record["evicted"];
    history.push({
      page: asInteger(record["page"], `history[${index}].page`),
      hit: record["hit"] === true,
      frame: asInteger(record["frame"], `history[${index}].frame`),
      evicted:
        evicted === null || evicted === undefined
          ? null
          : asInteger(evicted, `history[${index}].evicted`),
    });
  }
  return history;
}

function sameFrames(
  left: readonly (number | null)[],
  right: readonly (number | null)[],
): boolean {
  return (
    left.length === right.length &&
    left.every((value, index) => value === right[index])
  );
}

function sameHistory(left: readonly Entry[], right: readonly Entry[]): boolean {
  if (left.length !== right.length) {
    return false;
  }
  return left.every((entry, index) => {
    const other = right[index];
    return (
      other !== undefined &&
      entry.page === other.page &&
      entry.hit === other.hit &&
      entry.frame === other.frame &&
      entry.evicted === other.evicted
    );
  });
}

export function pagingOracle(input: unknown, run: Run): OracleResult {
  try {
    const parsed = pagingInput(asRecord(input, "page_replacement input"));
    const policy = POLICY_BY_ALGO[run.algo];
    if (policy === undefined) {
      return fail(
        "unknown_program",
        `the page replacement oracle does not know program ${run.algo}`,
      );
    }
    const expected = reference(parsed, policy);
    const actualFrames = parseFrames(run.final_state.frames);
    if (actualFrames === null) {
      return fail("missing_frames", "final_state.frames is not an array");
    }
    if (!sameFrames(actualFrames, expected.frames)) {
      return failAt(
        "frame_divergence",
        "final frames do not match the policy reference",
        Math.max(0, parsed.references.length - 1),
        expected.frames,
        actualFrames,
      );
    }
    if (run.final_state.hits !== expected.hits) {
      return failAt(
        "hit_count",
        "the hit count does not match the policy reference",
        Math.max(0, parsed.references.length - 1),
        expected.hits,
        run.final_state.hits,
      );
    }
    if (run.final_state.faults !== expected.faults) {
      return failAt(
        "fault_count",
        "the fault count does not match the policy reference",
        Math.max(0, parsed.references.length - 1),
        expected.faults,
        run.final_state.faults,
      );
    }
    const actualHistory = parseHistory(run.final_state.history);
    if (actualHistory !== null && !sameHistory(actualHistory, expected.history)) {
      return fail(
        "history_divergence",
        "the access history does not match the policy reference",
      );
    }
    if (run.final_state.cursor !== parsed.references.length) {
      return failAt(
        "cursor",
        "the program did not walk the whole reference string",
        Math.max(0, parsed.references.length - 1),
        parsed.references.length,
        run.final_state.cursor,
      );
    }
    return ok();
  } catch (error) {
    return fail("oracle_error", messageOf(error));
  }
}

export { reference as referencePaging };
export type { Policy as PagingPolicy };
