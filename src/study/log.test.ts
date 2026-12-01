import { describe, expect, it } from "vitest";
import { ConsentRequiredError } from "./consent";
import { gradeTest, itemsForPhase } from "./items";
import type { StudyPhase } from "./types";
import {
  STUDY_STORAGE_KEY,
  appendEvent,
  assignStudy,
  createMemoryStorage,
  createStudyId,
  createStudyState,
  eventsOfType,
  exposeArm,
  hasEvent,
  isPhaseAvailable,
  isPhaseComplete,
  lastEvent,
  loadStudyState,
  parseStudyState,
  recordConsent,
  recordTelemetry,
  recordTest,
  saveStudyState,
} from "./log";

const AT = "2026-12-01T09:00:00.000Z";
const SALT = "study-salt-alpha";

function seededState() {
  return createStudyState({ studyId: "study_test_0001" });
}

function correctAnswers(phase: StudyPhase): Record<string, string> {
  const answers: Record<string, string> = {};
  for (const item of itemsForPhase(phase)) answers[item.id] = item.answer;
  return answers;
}

describe("pseudonymous study id", () => {
  it("is random-looking and contains no personal data", () => {
    const id = createStudyId();
    expect(id).toMatch(/^study_[0-9a-f]{24}$/);
    expect(id).not.toContain("@");
    expect(createStudyId()).not.toBe(id);
  });
});

describe("append-only log", () => {
  it("appends contiguous events without mutating the old state", () => {
    const state = seededState();
    const next = appendEvent(state, {
      type: "run",
      payload: { algorithm: "bubble_sort" },
      at: AT,
    });
    expect(state.events).toHaveLength(0);
    expect(next.events).toHaveLength(1);
    expect(next.events[0]?.seq).toBe(0);
    expect(next.events[0]?.type).toBe("run");

    const third = appendEvent(next, { type: "fork", at: AT });
    expect(third.events.map((event) => event.seq)).toEqual([0, 1]);
    expect(lastEvent(third)?.type).toBe("fork");
  });

  it("survives a save/load round-trip through an injected adapter", () => {
    const storage = createMemoryStorage();
    const state = appendEvent(seededState(), { type: "edit", at: AT });
    saveStudyState(storage, state);
    expect(storage.getItem(STUDY_STORAGE_KEY)).not.toBeNull();
    const loaded = loadStudyState(storage);
    expect(loaded).toEqual(state);
  });

  it("rejects malformed stored records and creates a fresh one", () => {
    expect(parseStudyState("not json")).toBeNull();
    expect(parseStudyState(null)).toBeNull();
    const storage = createMemoryStorage();
    storage.setItem(STUDY_STORAGE_KEY, '{"schemaVersion":"wrong"}');
    const loaded = loadStudyState(storage, { studyId: "study_fresh" });
    expect(loaded.studyId).toBe("study_fresh");
    expect(loaded.events).toHaveLength(0);
  });

  it("requires contiguous seq values when parsing", () => {
    const raw = JSON.stringify({
      schemaVersion: "study/v1",
      studyId: "study_x",
      consent: null,
      assignment: null,
      events: [{ seq: 3, type: "run", at: AT, payload: {} }],
    });
    expect(parseStudyState(raw)).toBeNull();
  });
});

describe("consent and assignment in the log", () => {
  it("blocks assignment until consent is recorded", () => {
    const state = seededState();
    expect(() => assignStudy(state, { salt: SALT, slotIndex: 0 }, AT)).toThrow(
      ConsentRequiredError,
    );

    const consented = recordConsent(state, true, AT);
    expect(hasEvent(consented, "consent")).toBe(true);
    const assigned = assignStudy(consented, { salt: SALT, slotIndex: 0 }, AT);
    expect(assigned.assignment).not.toBeNull();
    expect(Object.isFrozen(assigned.assignment)).toBe(true);
    expect(hasEvent(assigned, "assignment")).toBe(true);
  });

  it("keeps the first assignment immutable", () => {
    const consented = recordConsent(seededState(), true, AT);
    const first = assignStudy(consented, { salt: SALT, slotIndex: 3 }, AT);
    const second = assignStudy(first, { salt: "other", slotIndex: 99 }, AT);
    expect(second.assignment).toEqual(first.assignment);
    expect(second.events).toHaveLength(first.events.length);
  });

  it("records revocation", () => {
    const granted = recordConsent(seededState(), true, AT);
    const revoked = recordConsent(granted, false, "2026-12-02T00:00:00.000Z");
    expect(revoked.consent?.granted).toBe(false);
    expect(revoked.consent?.revokedAt).toBe("2026-12-02T00:00:00.000Z");
    expect(revoked.events.filter((event) => event.type === "consent")).toHaveLength(2);
  });

  it("cannot expose an arm before assignment", () => {
    expect(() => exposeArm(seededState(), AT)).toThrow();
  });
});

describe("tests and telemetry", () => {
  it("enforces pre -> activity -> post -> delayed ordering", () => {
    let state = recordConsent(seededState(), true, AT);
    state = assignStudy(state, { salt: SALT, slotIndex: 0 }, AT);
    expect(isPhaseAvailable(state, "pre", AT)).toBe(true);
    expect(isPhaseAvailable(state, "post", AT)).toBe(false);
    expect(isPhaseAvailable(state, "delayed", AT)).toBe(false);

    const pre = recordTest(state, gradeTest("pre", correctAnswers("pre")), AT);
    expect(isPhaseAvailable(pre, "post", AT)).toBe(false);
    const exposed = exposeArm(pre, AT);
    expect(isPhaseAvailable(exposed, "post", AT)).toBe(true);

    const post = recordTest(exposed, gradeTest("post", correctAnswers("post")), AT);
    expect(isPhaseAvailable(post, "delayed", "2026-12-08T08:59:59.999Z")).toBe(false);
    expect(isPhaseAvailable(post, "delayed", "2026-12-08T09:00:00.000Z")).toBe(true);

    const delayed = recordTest(
      post,
      gradeTest("delayed", correctAnswers("delayed")),
      "2026-12-08T09:00:00.000Z",
    );
    expect(isPhaseAvailable(delayed, "delayed", "2026-12-09T00:00:00.000Z")).toBe(
      false,
    );
  });

  it("records deterministic test results", () => {
    const result = gradeTest("pre", correctAnswers("pre"));
    const state = recordTest(seededState(), result, AT);
    expect(isPhaseComplete(state, "pre")).toBe(true);
    const event = eventsOfType(state, "pre_test")[0];
    expect(event?.payload["correct"]).toBe(result.correct);
    expect(event?.payload["total"]).toBe(result.total);
    expect(event?.payload["score"]).toBe(1);
  });

  it("records cinema telemetry on either channel", () => {
    const state = recordTelemetry(
      seededState(),
      { kind: "ttff", ms: 320 },
      AT,
      "video",
    );
    const withSpeed = recordTelemetry(
      state,
      { kind: "speed", speed: 2 },
      AT,
      "telemetry",
    );
    expect(eventsOfType(withSpeed, "video")[0]?.payload).toMatchObject({
      kind: "ttff",
      ms: 320,
    });
    expect(eventsOfType(withSpeed, "telemetry")[0]?.payload).toMatchObject({
      kind: "speed",
      speed: 2,
    });
  });
});
