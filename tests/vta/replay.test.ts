/**
 * Replay and snapshot contract (agent item 3, spec sections 1, 4, 5 and 8).
 * Replaying events from initial_state must reproduce final_state exactly.
 */
import { describe, expect, it } from "vitest";
import type { Pack } from "../../src/packs/types";
import type { Run, State } from "../../src/vta/types";
import { makeArrayInput } from "../support/input-shaping";
import { clone, deepFreeze } from "../support/introspection";
import { runProgram } from "../support/lang";
import { PACKS, getPack } from "../support/packs";
import { applyEvent, canonicalJson, replayRun, stateAt } from "../support/vta";

const BUBBLE_SOURCE = [
  "for end from n-1 down to 1 do",
  "  for i from 0 to end-1 do",
  "    if compare(i, i+1) > 0 then",
  "      swap(i, i+1)",
  "    end",
  "  end",
  "end",
].join("\n");

function arraysPack(): Pack | undefined {
  return getPack("arrays") ?? PACKS.find((pack) => pack.template === "ArrayRow");
}

function prefixState(pack: Pack, run: Run, count: number): State {
  let state: State = run.initial_state;
  const limit = Math.min(count, run.events.length);
  for (let index = 0; index < limit; index += 1) {
    const event = run.events[index];
    if (event === undefined || event.type === "checkpoint") {
      continue;
    }
    const reducer = pack.reducers[event.type];
    state = reducer ? reducer(state, event) : applyEvent(state, event);
  }
  return state;
}

const pack = arraysPack();

describe("replay", () => {
  it("replaying every event from initial_state reproduces final_state", () => {
    if (pack === undefined) {
      throw new Error("arrays pack is not registered");
    }
    for (const values of [[], [1], [2, 1], [5, 4, 3, 2, 1], [3, 3, 1, 2]]) {
      const input = makeArrayInput(pack, values);
      expect(input).toBeDefined();
      if (input === undefined) {
        continue;
      }
      const run = runProgram(BUBBLE_SOURCE, input, {
        algo: "bubble_sort",
        pack,
      });
      expect(run.status, JSON.stringify(values)).toBe("completed");
      expect(replayRun(pack, run), JSON.stringify(values)).toEqual(
        run.final_state,
      );
    }
  });

  it("seq is contiguous from 0 and event_id is stable", () => {
    if (pack === undefined) {
      throw new Error("arrays pack is not registered");
    }
    const input = makeArrayInput(pack, [3, 1, 2]);
    expect(input).toBeDefined();
    if (input === undefined) {
      return;
    }
    const run = runProgram(BUBBLE_SOURCE, input);
    const ids = new Set<string>();
    run.events.forEach((event, index) => {
      expect(event.seq).toBe(index);
      expect(event.event_id).toBe(`ev_${String(index).padStart(4, "0")}`);
      expect(ids.has(event.event_id)).toBe(false);
      ids.add(event.event_id);
    });
    expect(run.summary.event_count).toBe(run.events.length);
  });

  it("applyEvent never mutates the pre-state", () => {
    if (pack === undefined) {
      throw new Error("arrays pack is not registered");
    }
    const input = makeArrayInput(pack, [3, 1, 2]);
    expect(input).toBeDefined();
    if (input === undefined) {
      return;
    }
    const run = runProgram(BUBBLE_SOURCE, input, {
      algo: "bubble_sort",
      pack,
    });
    expect(run.events.length).toBeGreaterThan(0);
    let state: State = run.initial_state;
    for (const event of run.events) {
      if (event.type === "checkpoint") {
        continue;
      }
      const before = clone(state);
      const frozen = deepFreeze(clone(state));
      const reducer = pack.reducers[event.type];
      const next = reducer ? reducer(frozen, event) : applyEvent(frozen, event);
      expect(state, `pre-state changed by ${event.type} at seq ${String(event.seq)}`).toEqual(
        before,
      );
      expect(next).not.toBe(frozen);
      state = next;
    }
    expect(state).toEqual(run.final_state);
  });

  it("stateAt follows one consistent prefix convention", () => {
    if (pack === undefined) {
      throw new Error("arrays pack is not registered");
    }
    const input = makeArrayInput(pack, [4, 3, 2, 1]);
    expect(input).toBeDefined();
    if (input === undefined) {
      return;
    }
    const run = runProgram(BUBBLE_SOURCE, input, {
      algo: "bubble_sort",
      pack,
    });
    const probes = [0, 1, Math.floor(run.events.length / 2), run.events.length - 1];
    // The spec does not fix whether stateAt(k) is the state before or after
    // event k (see docs/HANDOFF.md), so accept either, but the same convention
    // must hold for every k.
    const offset = matchesPrefix(pack, run, probes, 0) ? 0 : 1;
    expect(
      matchesPrefix(pack, run, probes, offset),
      "stateAt must consistently return the state before (offset 0) or after (offset 1) event k",
    ).toBe(true);
  });
});

function matchesPrefix(
  pack: Pack,
  run: Run,
  probes: readonly number[],
  offset: number,
): boolean {
  return probes.every((seq) => {
    const expected = prefixState(pack, run, Math.min(seq + offset, run.events.length));
    try {
      return canonicalJson(stateAt(run, seq)) === canonicalJson(expected);
    } catch {
      return false;
    }
  });
}
