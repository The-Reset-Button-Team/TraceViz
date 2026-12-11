/**
 * Validator gate (spec section 5): stages run in order and a learner program
 * that is different-but-correct passes stages 1-3, 5 and 6.
 */
import { describe, expect, it } from "vitest";
import type { Pack } from "../../src/packs/types";
import type { EventType, Run } from "../../src/vta/types";
import { makeArrayInput } from "../support/input-shaping";
import { clone } from "../support/introspection";
import { runProgram } from "../support/lang";
import { PACKS, getPack } from "../support/packs";
import { validateWithPack } from "../support/vta";

const BUBBLE_SOURCE = [
  "for end from n-1 down to 1 do",
  "  for i from 0 to end-1 do",
  "    if compare(i, i+1) > 0 then",
  "      swap(i, i+1)",
  "    end",
  "  end",
  "end",
].join("\n");

/** Different algorithm, same result: must pass for learner code. */
const INSERTION_SOURCE = [
  "for i from 1 to n-1 do",
  "  let j = i",
  "  while j > 0 and compare(j-1, j) > 0 do",
  "    swap(j-1, j)",
  "    j = j - 1",
  "  end",
  "end",
].join("\n");

function arraysPack(): Pack | undefined {
  return getPack("arrays") ?? PACKS.find((pack) => pack.template === "ArrayRow");
}

function makeRun(
  pack: Pack,
  source: string,
  values: readonly number[],
  algo: string,
): Run {
  const input = makeArrayInput(pack, values);
  if (input === undefined) {
    throw new Error("arrays pack must expose a numeric array field");
  }
  return runProgram(source, input, { algo, pack });
}

const pack = arraysPack();

describe("validator", () => {
  it("accepts a reference run", () => {
    if (pack === undefined) {
      throw new Error("arrays pack is not registered");
    }
    const run = makeRun(pack, BUBBLE_SOURCE, [4, 2, 3, 1], "bubble_sort");
    const result = validateWithPack(run, pack);
    expect(result.ok, JSON.stringify(result)).toBe(true);
  });

  it("accepts a different-but-correct learner algorithm", () => {
    if (pack === undefined) {
      throw new Error("arrays pack is not registered");
    }
    const run = makeRun(pack, INSERTION_SOURCE, [4, 2, 3, 1], "insertion_sort");
    expect(run.status).toBe("completed");
    const result = validateWithPack(run, pack);
    expect(result.ok, JSON.stringify(result)).toBe(true);
  });

  it("rejects a swap whose declared before-state is wrong (stage replay)", () => {
    if (pack === undefined) {
      throw new Error("arrays pack is not registered");
    }
    const run = makeRun(pack, BUBBLE_SOURCE, [2, 1], "bubble_sort");
    const corrupted = clone(run);
    const swap = corrupted.events.find((event) => event.type === "swap");
    expect(swap).toBeDefined();
    if (swap === undefined) {
      return;
    }
    swap.payload["before"] = [99, 99];
    const result = validateWithPack(corrupted, pack);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.stage).toBe("replay");
      expect(result.message.length).toBeGreaterThan(0);
      expect(typeof result.code).toBe("string");
    }
  });

  it("rejects a non-contiguous seq (stage sequence)", () => {
    if (pack === undefined) {
      throw new Error("arrays pack is not registered");
    }
    const run = makeRun(pack, BUBBLE_SOURCE, [3, 2, 1], "bubble_sort");
    expect(run.events.length).toBeGreaterThan(2);
    const corrupted = clone(run);
    const third = corrupted.events[2];
    expect(third).toBeDefined();
    if (third === undefined) {
      return;
    }
    third.seq = 99;
    const result = validateWithPack(corrupted, pack);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.stage).toBe("sequence");
    }
  });

  it("rejects an unknown event type (stage schema)", () => {
    if (pack === undefined) {
      throw new Error("arrays pack is not registered");
    }
    const run = makeRun(pack, BUBBLE_SOURCE, [2, 1], "bubble_sort");
    const corrupted = clone(run);
    const first = corrupted.events[0];
    expect(first).toBeDefined();
    if (first === undefined) {
      return;
    }
    first.type = "bogus" as EventType;
    const result = validateWithPack(corrupted, pack);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(["schema", "sequence"]).toContain(result.stage);
    }
  });

  it("rejects a final_state that replay does not reproduce", () => {
    if (pack === undefined) {
      throw new Error("arrays pack is not registered");
    }
    const run = makeRun(pack, BUBBLE_SOURCE, [2, 1], "bubble_sort");
    const corrupted = clone(run);
    corrupted.final_state = { ...corrupted.final_state, replay_check: "corrupt" };
    const result = validateWithPack(corrupted, pack);
    expect(result.ok).toBe(false);
  });
});
