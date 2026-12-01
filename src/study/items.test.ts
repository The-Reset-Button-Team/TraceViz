import { describe, expect, it } from "vitest";
import {
  ITEM_BANK,
  STUDY_TOPICS,
  daysUntilDelayed,
  delayedDueAt,
  getItem,
  gradeTest,
  isDelayedDue,
  itemsForPhase,
} from "./items";
import { STUDY_PHASES, type StudyPhase } from "./types";

function correctAnswers(phase: StudyPhase): Record<string, string> {
  const answers: Record<string, string> = {};
  for (const item of itemsForPhase(phase)) answers[item.id] = item.answer;
  return answers;
}

describe("item bank", () => {
  it("covers every topic with exact, self-consistent answers", () => {
    expect(ITEM_BANK).toHaveLength(12);
    for (const topic of STUDY_TOPICS) {
      const items = ITEM_BANK.filter((item) => item.topic === topic);
      expect(items).toHaveLength(3);
    }
    for (const item of ITEM_BANK) {
      const ids = item.choices.map((choice) => choice.id);
      expect(ids).toContain(item.answer);
      expect(new Set(ids).size).toBe(ids.length);
      expect(Object.isFrozen(item)).toBe(true);
    }
  });

  it("serves one item per topic per phase", () => {
    for (const phase of STUDY_PHASES) {
      const items = itemsForPhase(phase);
      expect(items).toHaveLength(STUDY_TOPICS.length);
      expect(new Set(items.map((item) => item.topic))).toEqual(
        new Set(STUDY_TOPICS),
      );
    }
  });

  it("exposes items by id", () => {
    expect(getItem("arrays-1")?.topic).toBe("arrays");
    expect(getItem("missing")).toBeUndefined();
  });
});

describe("deterministic grading", () => {
  it("scores a fully correct test 1", () => {
    for (const phase of STUDY_PHASES) {
      const result = gradeTest(phase, correctAnswers(phase));
      expect(result.correct).toBe(result.total);
      expect(result.score).toBe(1);
      expect(result.phase).toBe(phase);
      expect(result.items.every((item) => item.correct)).toBe(true);
    }
  });

  it("counts missing answers as incorrect", () => {
    const answers = correctAnswers("pre");
    const first = itemsForPhase("pre")[0];
    expect(first).toBeDefined();
    if (first === undefined) return;
    delete answers[first.id];
    const result = gradeTest("pre", answers);
    expect(result.correct).toBe(result.total - 1);
    expect(result.score).toBeCloseTo((result.total - 1) / result.total);
    expect(result.items[0]?.chosen).toBeNull();
  });

  it("is exact: a near-miss choice is wrong", () => {
    const answers = correctAnswers("post");
    const first = itemsForPhase("post")[0];
    expect(first).toBeDefined();
    if (first === undefined) return;
    const wrong = first.choices.find((choice) => choice.id !== first.answer);
    expect(wrong).toBeDefined();
    if (wrong === undefined) return;
    answers[first.id] = wrong.id;
    const result = gradeTest("post", answers);
    expect(result.correct).toBe(result.total - 1);
    expect(result.items[0]?.correct).toBe(false);
  });

  it("ignores answers for items outside the phase", () => {
    const answers = { ...correctAnswers("pre"), "graph-3": "b" };
    expect(gradeTest("pre", answers).score).toBe(1);
  });
});

describe("delayed test schedule", () => {
  const assigned = "2026-12-01T00:00:00.000Z";

  it("is due at assignedAt + STUDY_DELAYED_DAYS", () => {
    const due = delayedDueAt(assigned, 7);
    expect(due).toBe("2026-12-08T00:00:00.000Z");
    expect(isDelayedDue(due, "2026-12-07T23:59:59.999Z")).toBe(false);
    expect(isDelayedDue(due, "2026-12-08T00:00:00.000Z")).toBe(true);
  });

  it("reports whole days remaining", () => {
    const due = delayedDueAt(assigned, 7);
    expect(daysUntilDelayed(due, assigned)).toBe(7);
    expect(daysUntilDelayed(due, "2026-12-09T00:00:00.000Z")).toBe(0);
  });
});
