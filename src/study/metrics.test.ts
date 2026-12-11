import { describe, expect, it } from "vitest";
import { armForSlot } from "./assign";
import { gradeTest, itemsForPhase } from "./items";
import {
  appendEvent,
  assignStudy,
  createStudyState,
  recordConsent,
  recordTelemetry,
  recordTest,
} from "./log";
import { STUDY_TARGETS, summarizeStates, summarizeStudy } from "./metrics";
import {
  STUDY_ARMS,
  STUDY_BLOCK_SIZE,
  type StudyArm,
  type StudyPhase,
  type StudyState,
} from "./types";

const AT = "2026-12-01T09:00:00.000Z";
const NOW = "2026-12-10T00:00:00.000Z";
const SALT = "study-salt-alpha";

/** One slot per arm from the first randomization block. */
function oneSlotPerArm(): number[] {
  const found = new Map<StudyArm, number>();
  for (let slot = 0; slot < STUDY_BLOCK_SIZE; slot += 1) {
    const arm = armForSlot(SALT, slot);
    if (!found.has(arm)) found.set(arm, slot);
  }
  return STUDY_ARMS.map((arm) => {
    const slot = found.get(arm);
    if (slot === undefined) throw new Error(`No slot for ${arm}`);
    return slot;
  });
}

function correctAnswers(phase: StudyPhase): Record<string, string> {
  const answers: Record<string, string> = {};
  for (const item of itemsForPhase(phase)) answers[item.id] = item.answer;
  return answers;
}

function postWithOneMiss(): Record<string, string> {
  const answers = correctAnswers("post");
  const item = itemsForPhase("post")[0];
  const wrong = item?.choices.find((choice) => choice.id !== item.answer);
  if (item !== undefined && wrong !== undefined) answers[item.id] = wrong.id;
  return answers;
}

function assignedState(slot: number): StudyState {
  let state = createStudyState({ studyId: `study_slot_${String(slot)}` });
  state = recordConsent(state, true, AT);
  state = assignStudy(state, { salt: SALT, slotIndex: slot }, AT);
  state = appendEvent(
    state,
    { type: "run", payload: { algorithm: "bubble_sort", traceFidelity: 100 }, at: AT },
  );
  state = recordTelemetry(state, { kind: "ttff", ms: 100 }, AT, "video");
  state = recordTelemetry(state, { kind: "ttff", ms: 300 }, AT, "video");
  state = recordTelemetry(state, { kind: "cache_hit", hit: true }, AT);
  state = recordTelemetry(state, { kind: "cache_hit", hit: false }, AT);
  state = recordTelemetry(state, { kind: "fork_update", ms: 40, reused: 4 }, AT);
  state = recordTelemetry(state, { kind: "speed", speed: 2 }, AT);
  state = recordTelemetry(state, { kind: "seek", seq: 12 }, AT);
  state = recordTelemetry(state, { kind: "export", ms: 500, bytes: 1000 }, AT);
  state = recordTest(state, gradeTest("pre", correctAnswers("pre")), AT);
  state = recordTest(state, gradeTest("post", postWithOneMiss()), AT);
  return state;
}

describe("study metrics", () => {
  it("summarises render, cinema and test metrics per arm", () => {
    const states = oneSlotPerArm().map((slot) => assignedState(slot));
    const report = summarizeStates(states, NOW);

    expect(report.observed.generatedAt).toBe(NOW);
    expect(report.observed.byArm.map((metrics) => metrics.arm)).toEqual([
      ...STUDY_ARMS,
    ]);

    for (const metrics of report.observed.byArm) {
      expect(metrics.n).toBe(1);
      expect(metrics.render.runs).toBe(1);
      expect(metrics.render.traceFidelityMean).toBe(100);
      expect(metrics.cinema.ttffSamples).toBe(2);
      expect(metrics.cinema.ttffMsMean).toBe(200);
      expect(metrics.cinema.ttffMsMedian).toBe(200);
      expect(metrics.cinema.cacheRequests).toBe(2);
      expect(metrics.cinema.cacheHitRate).toBe(0.5);
      expect(metrics.cinema.forkUpdates).toBe(1);
      expect(metrics.cinema.forkReuseMean).toBe(4);
      expect(metrics.cinema.speedChanges).toBe(1);
      expect(metrics.cinema.seeks).toBe(1);
      expect(metrics.cinema.exports).toBe(1);
      expect(metrics.cinema.exportBytes).toBe(1000);
      expect(metrics.tests.pre.meanScore).toBe(1);
      expect(metrics.tests.post.meanScore).toBeCloseTo(0.75);
      expect(metrics.tests.delayed.tests).toBe(0);
      expect(metrics.tests.delayed.meanScore).toBeNull();
    }
  });

  it("keeps targets separate from observed values", () => {
    const report = summarizeStates([assignedState(0)], NOW);
    expect(report.targets).toEqual({ traceFidelity: 100 });
    expect(report.targets).toEqual(STUDY_TARGETS);
    expect(report.observed).not.toHaveProperty("targets");
    expect(report.observed.byArm[0]?.render.traceFidelityMean).toBe(100);
  });

  it("ignores records that were never assigned", () => {
    const assigned = assignedState(0);
    const unassigned = appendEvent(
      createStudyState({ studyId: "study_unassigned" }),
      { type: "run", payload: { traceFidelity: 0 }, at: AT },
    );
    const withGhost = summarizeStates([assigned, unassigned], NOW);
    const withoutGhost = summarizeStates([assigned], NOW);
    expect(withGhost).toEqual(withoutGhost);
  });

  it("summarises a single local study record", () => {
    const state = assignedState(2);
    const report = summarizeStudy(state, NOW);
    const arm = state.assignment?.arm;
    expect(arm).toBeDefined();
    const metrics = report.observed.byArm.find((entry) => entry.arm === arm);
    expect(metrics?.n).toBe(1);
    expect(report.observed.byArm.filter((entry) => entry.n === 0)).toHaveLength(3);
  });
});
