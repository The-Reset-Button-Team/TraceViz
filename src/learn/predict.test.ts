import { describe, expect, it } from "vitest";
import type { EventType, Failure, Run, RunStatus, TraceEvent } from "../vta/types";
import {
  canonicalValue,
  checkPrediction,
  divergenceQuestion,
  eventsDivergeAt,
  firstDivergenceSeq,
  gradePrediction,
  outcomeQuestion,
  questionForEdit,
  runPassed,
} from "./predict";

function event(
  seq: number,
  type: EventType,
  payload: Record<string, unknown>,
): TraceEvent {
  return { seq, event_id: `event_${seq}`, type, payload };
}

function makeRun(
  id: string,
  events: TraceEvent[],
  status: RunStatus = "completed",
  failure?: Failure,
): Run {
  return {
    id,
    algo: "bubble_sort",
    program: "reference",
    input: {},
    overrides: [],
    events,
    initial_state: {},
    final_state: {},
    status,
    ...(failure === undefined ? {} : { failure }),
    summary: { event_count: events.length, steps: events.length },
  };
}

const cleanRun = makeRun("clean", [event(0, "compare", { i: 0, j: 1 })]);
const failedRun = makeRun(
  "failed",
  [event(0, "compare", { i: 0, j: 1 })],
  "error",
  { code: "oracle", message: "not sorted" },
);

describe("prediction questions", () => {
  it("asks a yes/no outcome question for data edits", () => {
    const question = questionForEdit("data");
    expect(question.kind).toBe("outcome");
    expect(question.answerKind).toBe("yes_no");
    expect(question.prompt).toBe("Will it still pass the checks?");
  });

  it("accepts a pack-specific outcome goal", () => {
    expect(questionForEdit("data", "it still sort").prompt).toBe(
      "Will it still sort?",
    );
    expect(outcomeQuestion("it still sort?").prompt).toBe("Will it still sort?");
  });

  it("asks for the first divergent step after a decision edit", () => {
    const question = questionForEdit("decision");
    expect(question.kind).toBe("divergence");
    expect(question.answerKind).toBe("step");
    expect(question.prompt).toBe("Which step diverges first?");
  });

  it("asks for the first divergent step after a code edit", () => {
    expect(questionForEdit("code").kind).toBe("divergence");
    expect(divergenceQuestion().prompt).toBe("Which step diverges first?");
  });
});

describe("runPassed", () => {
  it("accepts a completed run with no failure", () => {
    expect(runPassed(cleanRun)).toBe(true);
  });

  it("rejects error, limit and failed runs", () => {
    expect(runPassed(failedRun)).toBe(false);
    expect(runPassed(makeRun("limit", [], "limit"))).toBe(false);
    expect(
      runPassed(
        makeRun("completed-with-failure", [], "completed", {
          code: "invariant",
          message: "bad",
        }),
      ),
    ).toBe(false);
  });
});

describe("firstDivergenceSeq", () => {
  const baseline = makeRun("baseline", [
    event(0, "compare", { i: 0, j: 1, result: -1 }),
    event(1, "swap", { i: 0, j: 1 }),
    event(2, "compare", { i: 1, j: 2, result: 0 }),
  ]);

  it("returns the first step with a different payload", () => {
    const challenger = makeRun("challenger", [
      event(0, "compare", { i: 0, j: 1, result: -1 }),
      event(1, "swap", { i: 1, j: 2 }),
      event(2, "compare", { i: 1, j: 2, result: 0 }),
    ]);
    expect(firstDivergenceSeq(baseline, challenger)).toBe(1);
  });

  it("returns the first step with a different event type", () => {
    const challenger = makeRun("challenger", [
      event(0, "compare", { i: 0, j: 1, result: -1 }),
      event(1, "write", { index: 0, value: 1 }),
    ]);
    expect(firstDivergenceSeq(baseline, challenger)).toBe(1);
  });

  it("returns null for identical event streams", () => {
    const same = makeRun("same", [...baseline.events]);
    expect(firstDivergenceSeq(baseline, same)).toBeNull();
  });

  it("ignores payload key order", () => {
    const left = makeRun("left", [event(0, "compare", { i: 0, j: 1, result: -1 })]);
    const right = makeRun("right", [
      event(0, "compare", { result: -1, j: 1, i: 0 }),
    ]);
    expect(firstDivergenceSeq(left, right)).toBeNull();
  });

  it("reports the first missing step when one event list ends", () => {
    const shorter = makeRun("shorter", [
      event(0, "compare", { i: 0, j: 1, result: -1 }),
    ]);
    expect(firstDivergenceSeq(baseline, shorter)).toBe(1);
    expect(firstDivergenceSeq(shorter, baseline)).toBe(1);
  });

  it("works on bare event arrays too", () => {
    expect(eventsDivergeAt(baseline.events, baseline.events)).toBeNull();
    expect(
      eventsDivergeAt(baseline.events, [
        event(0, "compare", { i: 0, j: 1, result: -1 }),
        event(1, "swap", { i: 9, j: 9 }),
      ]),
    ).toBe(1);
  });
});

describe("grading", () => {
  it("grades a correct outcome prediction", () => {
    const grade = gradePrediction(outcomeQuestion(), true, cleanRun, cleanRun);
    expect(grade.actual).toBe(true);
    expect(grade.correct).toBe(true);
  });

  it("grades an incorrect outcome prediction", () => {
    const grade = gradePrediction(outcomeQuestion(), false, cleanRun, cleanRun);
    expect(grade.actual).toBe(true);
    expect(grade.correct).toBe(false);
  });

  it("grades an outcome against a failed challenger", () => {
    const grade = gradePrediction(outcomeQuestion(), true, cleanRun, failedRun);
    expect(grade.actual).toBe(false);
    expect(grade.correct).toBe(false);
  });

  it("grades a correct divergence step", () => {
    const baseline = makeRun("baseline", [
      event(0, "compare", { i: 0, j: 1, result: -1 }),
      event(1, "swap", { i: 0, j: 1 }),
    ]);
    const challenger = makeRun("challenger", [
      event(0, "compare", { i: 0, j: 1, result: -1 }),
      event(1, "swap", { i: 9, j: 9 }),
    ]);
    const grade = gradePrediction(
      divergenceQuestion(),
      1,
      baseline,
      challenger,
    );
    expect(grade.actual).toBe(1);
    expect(grade.correct).toBe(true);
  });

  it("marks a divergence answer wrong when the runs are identical", () => {
    const grade = gradePrediction(divergenceQuestion(), 0, cleanRun, cleanRun);
    expect(grade.actual).toBeNull();
    expect(grade.correct).toBe(false);
  });

  it("rejects an answer of the wrong shape", () => {
    const grade = gradePrediction(outcomeQuestion(), 1, cleanRun, cleanRun);
    expect(grade.actual).toBe(true);
    expect(grade.correct).toBe(false);
  });

  it("rejects a negative or fractional step", () => {
    const challenger = makeRun("challenger", [event(0, "swap", { i: 0, j: 1 })]);
    expect(
      gradePrediction(divergenceQuestion(), -1, cleanRun, challenger).correct,
    ).toBe(false);
    expect(
      gradePrediction(divergenceQuestion(), 0.5, cleanRun, challenger).correct,
    ).toBe(false);
  });

  it("checks a prediction through the run-result wrapper", () => {
    const grade = checkPrediction(
      { question: outcomeQuestion(), baseline: cleanRun, challenger: failedRun },
      false,
    );
    expect(grade.correct).toBe(true);
  });

  it("canonicalises payloads with sorted keys", () => {
    expect(canonicalValue({ b: 1, a: 2 })).toBe('{"a":2,"b":1}');
    expect(canonicalValue([1, { b: 1, a: 2 }])).toBe('[1,{"a":2,"b":1}]');
  });
});
