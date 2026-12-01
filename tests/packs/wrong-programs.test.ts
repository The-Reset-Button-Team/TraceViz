/**
 * Pack contract, rejection half (agent item 9, spec section 10):
 * hand-written wrong programs must be rejected by the pack oracle.
 */
import { describe, expect, it } from "vitest";
import type { Pack } from "../../src/packs/types";
import type { Input, Run } from "../../src/vta/types";
import { makeArrayInput } from "../support/input-shaping";
import { runProgram } from "../support/lang";
import { PACKS, findProgram } from "../support/packs";
import { oracleOk } from "../support/resolve";
import { canonicalJson } from "../support/vta";

const EMPTY_PROGRAM = "";
const COMPARE_ONLY_BUBBLE = [
  "for end from n-1 down to 1 do",
  "  for i from 0 to end-1 do",
  "    compare(i, i + 1)",
  "  end",
  "end",
].join("\n");

/** The Break-the-Code example from the spec: forget to install the new head. */
const REVERSE_WITHOUT_HEAD = [
  "let prev = null",
  "let cur = head()",
  "while cur != null do",
  "  let nxt = next(cur)",
  "  setNext(cur, prev)",
  "  prev = cur",
  "  cur = nxt",
  "end",
].join("\n");

const BFS_START_ONLY = ["enqueue(start)", "visit(start)", "dequeue()"].join("\n");

function packByTemplate(template: Pack["template"]): Pack | undefined {
  return PACKS.find((pack) => pack.template === template);
}

function runWith(pack: Pack, source: string, input: Input, algo: string): Run {
  return runProgram(source, input, { algo, packId: pack.id });
}

function isDetected(pack: Pack, input: Input, run: Run): boolean {
  return run.status !== "completed" || !oracleOk(pack.oracle(input, run));
}

describe("wrong programs: arrays", () => {
  const pack = packByTemplate("ArrayRow");
  if (pack === undefined) {
    it("arrays pack must be registered", () => {
      throw new Error("missing arrays pack");
    });
  } else {
    it("rejects an empty program on an unsorted input", () => {
      const input = makeArrayInput(pack, [5, 4, 3, 2, 1]);
      expect(input).toBeDefined();
      if (input === undefined) {
        return;
      }
      const wrong = runWith(pack, EMPTY_PROGRAM, input, "bubble_sort");
      expect(wrong.status).toBe("completed");
      expect(oracleOk(pack.oracle(input, wrong))).toBe(false);
    });

    it("rejects a compare-only bubble sort that never swaps", () => {
      const input = makeArrayInput(pack, [5, 4, 3, 2, 1]);
      expect(input).toBeDefined();
      if (input === undefined) {
        return;
      }
      const wrong = runWith(pack, COMPARE_ONLY_BUBBLE, input, "bubble_sort");
      expect(wrong.status).toBe("completed");
      expect(oracleOk(pack.oracle(input, wrong))).toBe(false);
    });
  }
});

describe("wrong programs: linked list", () => {
  const pack = packByTemplate("LinkedList");
  const reverseProgram = pack ? findProgram(pack, /reverse/) : undefined;
  if (pack === undefined) {
    it("linked_list pack must be registered", () => {
      throw new Error("missing linked_list pack");
    });
  } else if (reverseProgram === undefined) {
    it.todo("linked_list pack ships a reverse program");
  } else {
    it("rejects a reverse that drops nodes by not installing the new head", () => {
      let detectedOnSomeSeed = false;
      for (let seed = 0; seed < 50; seed += 1) {
        const input = pack.generateInput(seed);
        const reference = runWith(
          pack,
          reverseProgram.source,
          input,
          reverseProgram.id,
        );
        if (reference.status !== "completed") {
          continue;
        }
        const wrong = runWith(
          pack,
          REVERSE_WITHOUT_HEAD,
          input,
          reverseProgram.id,
        );
        if (wrong.status !== "completed") {
          detectedOnSomeSeed = true;
          break;
        }
        const differs =
          canonicalJson(wrong.final_state) !== canonicalJson(reference.final_state);
        const accepted = oracleOk(pack.oracle(input, wrong));
        if (differs && accepted) {
          throw new Error(
            `escape: reverse-without-head accepted on seed ${String(seed)} input=${JSON.stringify(input)}`,
          );
        }
        if (differs && !accepted) {
          detectedOnSomeSeed = true;
          break;
        }
      }
      expect(detectedOnSomeSeed, "the lost-node failure was never detected").toBe(
        true,
      );
    });
  }
});

describe("wrong programs: graph", () => {
  const pack = packByTemplate("Graph");
  const bfsProgram = pack ? findProgram(pack, /(bfs|breadth)/) : undefined;
  if (pack === undefined) {
    it("graph pack must be registered", () => {
      throw new Error("missing graph pack");
    });
  } else if (bfsProgram === undefined) {
    it.todo("graph pack ships a BFS program");
  } else {
    it("rejects a BFS that only visits the start node", () => {
      let detected = false;
      for (let seed = 0; seed < 50; seed += 1) {
        const input = pack.generateInput(seed);
        const reference = runWith(pack, bfsProgram.source, input, bfsProgram.id);
        if (reference.status !== "completed") {
          continue;
        }
        const referenceVisits = reference.events.filter(
          (event) => event.type === "visit",
        ).length;
        if (referenceVisits <= 1) {
          continue;
        }
        const wrong = runWith(pack, BFS_START_ONLY, input, bfsProgram.id);
        if (isDetected(pack, input, wrong)) {
          detected = true;
          break;
        }
      }
      expect(detected, "a start-only BFS was never rejected on 50 seeds").toBe(
        true,
      );
    });
  }
});

describe("wrong programs: stack/queue", () => {
  const pack = packByTemplate("StackQueue");
  if (pack === undefined) {
    it("stack_queue pack must be registered", () => {
      throw new Error("missing stack_queue pack");
    });
  } else {
    it("rejects an empty program when the input asks for operations", () => {
      let detected = false;
      for (let seed = 0; seed < 50; seed += 1) {
        const input = pack.generateInput(seed);
        const wrong = runWith(pack, EMPTY_PROGRAM, input, "stack_queue");
        if (wrong.status === "completed" && !oracleOk(pack.oracle(input, wrong))) {
          detected = true;
          break;
        }
      }
      expect(detected, "an empty stack/queue program was never rejected").toBe(
        true,
      );
    });
  }
});
