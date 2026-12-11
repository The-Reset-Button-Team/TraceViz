import { describe, expect, it } from "vitest";
import {
  allProgramChoices,
  createSession,
  currentRun,
  forkSession,
  inputTextFor,
  laneEventCount,
  parseInputText,
  runSource,
} from "./run-session";
import { stateAt } from "../vta";

describe("workbench run session", () => {
  it("opens every shipped program with a replayed reference run", () => {
    for (const choice of allProgramChoices()) {
      const session = createSession({
        packId: choice.packId,
        programId: choice.program.id,
      });
      const run = currentRun(session);
      expect(session.label, `${choice.packId}:${choice.program.id}`).toBe(
        "Reference",
      );
      expect(session.validation.ok, `${choice.packId}:${choice.program.id}`).toBe(
        true,
      );
      expect(laneEventCount(session)).toBeGreaterThan(0);
      expect(() => stateAt(run, 0)).not.toThrow();
      expect(() => stateAt(run, run.events.length)).not.toThrow();
    }
  });

  it("data forks replay on the edited input and diverge from the prior run", () => {
    const session = createSession({
      packId: "arrays",
      programId: "bubble_sort",
    });
    const parent = currentRun(session);
    const forked = forkSession(session, 3, {
      kind: "data",
      index: 0,
      value: 99,
    });
    const challenger = currentRun(forked);
    const array = challenger.input["arr"];
    expect(Array.isArray(array)).toBe(true);
    expect(Array.isArray(array) ? array[0] : null).toBe(99);
    expect(forked.baseline.id).toBe(parent.id);
    expect(forked.divergence).not.toBeNull();
  });

  it("checks an edited program and keeps a passing variant passing", () => {
    const session = createSession({
      packId: "arrays",
      programId: "bubble_sort",
    });
    const edited = runSource(session, `${session.program.source}\n`);
    expect(edited.label).toBe("Passes checks (50 inputs)");
  });

  it("fails a compare-only bubble sort with expected and actual values", () => {
    const session = createSession({
      packId: "arrays",
      programId: "bubble_sort",
    });
    const compareOnly = [
      "for end from n-1 down to 1 do",
      "  for i from 0 to end-1 do",
      "    compare(i, i+1)",
      "  end",
      "end",
    ].join("\n");
    const edited = runSource(session, compareOnly);
    expect(edited.checks?.ok).toBe(false);
    expect(edited.label.startsWith("Fails")).toBe(true);
    expect(edited.failure?.expected).toBeDefined();
    expect(edited.failure?.actual).toBeDefined();
  });

  it("round-trips every pack's editable input text", () => {
    for (const choice of allProgramChoices()) {
      const session = createSession({
        packId: choice.packId,
        programId: choice.program.id,
      });
      const text = inputTextFor(session.pack.id, session.input);
      const parsed = parseInputText(session.pack, text, session.input);
      expect(parsed.ok, `${choice.packId}:${choice.program.id}`).toBe(true);
    }
  });
});
