import { beforeEach, describe, expect, it } from "vitest";
import { useLabStore } from "../src/store/useLabStore";

describe("lab store", () => {
  beforeEach(() => {
    useLabStore.getState().selectAlgorithm("bubble_sort");
  });

  it("initializes a verified trace in watch mode", () => {
    const state = useLabStore.getState();
    state.init();
    const current = useLabStore.getState();
    expect(current.trace).not.toBeNull();
    expect(current.validated).not.toBeNull();
    expect(current.error).toBeNull();
    expect(current.mode).toBe("watch");
    expect(current.cursor).toBe(0);
  });

  it("grades a correct prediction and advances", () => {
    useLabStore.getState().setMode("predict");
    const state = useLabStore.getState();
    const expected = state.trace?.events[0];
    if (expected === undefined) {
      throw new Error("bad fixture");
    }
    state.makePrediction(expected);
    const afterPrediction = useLabStore.getState();
    expect(afterPrediction.prediction?.result.correct).toBe(true);
    expect(afterPrediction.score).toEqual({ correct: 1, total: 1 });
    afterPrediction.advancePrediction();
    expect(useLabStore.getState().cursor).toBe(1);
    expect(useLabStore.getState().prediction).toBeNull();
  });

  it("creates and grades a bug-hunt challenge", () => {
    useLabStore.getState().setMode("bug-hunt");
    const state = useLabStore.getState();
    const hunt = state.bugHunt;
    if (hunt === null) {
      throw new Error("bug hunt was not created");
    }
    state.setCursor(hunt.targetSeq);
    useLabStore.getState().submitBugHunt();
    const result = useLabStore.getState().bugHunt?.result;
    expect(result?.correct).toBe(true);
  });

  it("grades an exact simulate move and rejects a wrong one", () => {
    useLabStore.getState().setMode("simulate");
    const state = useLabStore.getState();
    const expected = state.trace?.events[0];
    if (expected === undefined) {
      throw new Error("bad fixture");
    }
    state.performMove(expected);
    const afterExact = useLabStore.getState();
    expect(afterExact.cursor).toBe(1);
    expect(afterExact.simulateScore).toEqual({
      correct: 1,
      total: 1,
    });
    expect(afterExact.lastMove?.exact).toBe(true);

    afterExact.performMove(expected);
    const afterWrong = useLabStore.getState();
    expect(afterWrong.cursor).toBe(1);
    expect(afterWrong.simulateScore).toEqual({
      correct: 1,
      total: 2,
    });
    expect(afterWrong.lastMove?.exact).toBe(false);
  });

  it("toggles array selection and inspects events", () => {
    useLabStore.getState().setMode("simulate");
    const state = useLabStore.getState();
    state.toggleIndex(0);
    state.toggleIndex(1);
    expect(useLabStore.getState().selectedIndices).toEqual([0, 1]);
    state.toggleIndex(2);
    expect(useLabStore.getState().selectedIndices).toEqual([2]);
    state.toggleIndex(2);
    expect(useLabStore.getState().selectedIndices).toEqual([]);
    state.inspectEvent(3);
    expect(useLabStore.getState().inspectedSeq).toBe(3);
  });
});
