import { describe, expect, it } from "vitest";
import { cinemaConfig, seqAtTime, timeAtSeq } from "../cinema";
import {
  buildCinemaPlans,
  buildSegmentVtt,
  chooseStageLayout,
  cinemaEnabledFromEnv,
  cinemaStatusText,
  exportFilename,
  exportGate,
  exportRequestFor,
  laneSegmentAtTime,
  masterManifest,
  nextSegmentRef,
  prefetchRequests,
  safeCinemaPlans,
  segmentScriptFor,
  studyModeFromEnv,
  studySaltFromEnv,
  timeAtSeqForPlan,
  toTrustLabel,
  uniqueSegmentKeys,
  DEFAULT_STUDY_SALT,
} from "./cinema-session";
import {
  createSession,
  currentRun,
  decisionTargetFor,
  forkSession,
} from "./run-session";

const BASE_URL = "http://localhost:8000";

function bubbleSession() {
  return createSession({ packId: "arrays", programId: "bubble_sort" });
}

/** A decision fork later than a segment boundary: prefix segments are shared. */
function decisionForkedSession() {
  const session = bubbleSession();
  const target = decisionTargetFor(session, 13);
  expect(target).not.toBeNull();
  if (target === null) {
    throw new Error("expected a decision at cursor 13");
  }
  return forkSession(session, 12, {
    kind: "decision",
    atBuiltinCall: target.atBuiltinCall,
    returnValue: target.returnValue,
  });
}

describe("cinema timeline mapping", () => {
  it("maps seq to time and back with the shared clock helpers", () => {
    const times = [
      { seq: 0, ms: 0 },
      { seq: 1, ms: 300 },
      { seq: 2, ms: 800 },
    ];
    expect(timeAtSeq(times, 0)).toBe(0);
    expect(timeAtSeq(times, 2)).toBe(800);
    expect(timeAtSeq(times, 99)).toBe(0);
    expect(seqAtTime(times, 0)).toBe(0);
    expect(seqAtTime(times, 299)).toBe(0);
    expect(seqAtTime(times, 300)).toBe(1);
    expect(seqAtTime(times, 10_000)).toBe(2);
  });

  it("keeps plan event times inside the segment that owns each seq", () => {
    const plans = buildCinemaPlans(bubbleSession(), "dark", BASE_URL);
    for (const seq of [0, 1, 5, 12]) {
      const ms = timeAtSeqForPlan(plans.challenger, seq);
      const cursor = laneSegmentAtTime(plans.challenger, ms);
      expect(cursor).not.toBeNull();
      if (cursor === null) {
        continue;
      }
      expect(cursor.segment.startSeq).toBeLessThanOrEqual(seq);
      expect(cursor.segment.endSeq).toBeGreaterThanOrEqual(seq);
    }
    const master = masterManifest(plans);
    expect(master.durationMs).toBeGreaterThan(0);
  });
});

describe("cinema segment selection", () => {
  it("selects the first, middle and finished segment", () => {
    const plans = buildCinemaPlans(bubbleSession(), "dark", BASE_URL);
    const plan = plans.challenger;
    const first = laneSegmentAtTime(plan, 0);
    expect(first?.index).toBe(0);
    expect(first?.localMs).toBe(0);
    expect(first?.finished).toBe(false);

    const secondSegment = plan.segments[1];
    expect(secondSegment).toBeDefined();
    if (secondSegment !== undefined) {
      const middle = laneSegmentAtTime(plan, secondSegment.startMs + 50);
      expect(middle?.index).toBe(1);
      expect(middle?.localMs).toBe(50);
      expect(nextSegmentRef(plan, 0)?.key).toBe(secondSegment.key);
    }

    const finished = laneSegmentAtTime(plan, plan.manifest.durationMs + 10_000);
    expect(finished?.index).toBe(plan.segments.length - 1);
    expect(finished?.finished).toBe(true);
    expect(finished?.localMs).toBe(finished?.segment.durationMs);
  });

  it("requests a shared data/decision fork prefix once by content key", () => {
    const session = decisionForkedSession();
    const plans = buildCinemaPlans(session, "dark", BASE_URL);
    const baselineFirst = plans.baseline.segments[0];
    const challengerFirst = plans.challenger.segments[0];
    expect(baselineFirst).toBeDefined();
    expect(challengerFirst).toBeDefined();
    expect(challengerFirst?.key).toBe(baselineFirst?.key);

    const unique = uniqueSegmentKeys(plans);
    expect(unique.length).toBe(
      new Set([
        ...plans.baseline.segments.map((segment) => segment.key),
        ...plans.challenger.segments.map((segment) => segment.key),
      ]).size,
    );
    expect(unique.length).toBeLessThan(
      plans.baseline.segments.length + plans.challenger.segments.length,
    );

    const requests = prefetchRequests(plans, {
      cursorSeq: 0,
      firstVisibleSeq: 0,
      ...(session.divergence === null
        ? {}
        : { divergenceSeq: session.divergence.seq }),
    });
    const keys = requests.map((request) => request.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys.length).toBe(unique.length);

    const first = requests[0];
    expect(first).toBeDefined();
    if (first !== undefined) {
      const segmentScript = segmentScriptFor(first);
      expect(segmentScript.frames).toBe(first.segment.frames);
      expect(segmentScript.schemaVersion).toBe(first.script.schemaVersion);
    }
  });
});

describe("cinema export gating", () => {
  it("requires every key and the service", () => {
    const plans = buildCinemaPlans(bubbleSession(), "dark", BASE_URL);
    const keys = uniqueSegmentKeys(plans);
    expect(keys.length).toBeGreaterThan(0);
    const none = new Set<string>();
    const all = new Set(keys);

    const cold = exportGate("baseline", plans, none, true);
    expect(cold.enabled).toBe(false);
    expect(cold.missingKeys.length).toBeGreaterThan(0);

    const ready = exportGate("baseline", plans, all, true);
    expect(ready.enabled).toBe(true);
    expect(ready.reason).toBeNull();

    const offline = exportGate("baseline", plans, all, false);
    expect(offline.enabled).toBe(false);
    expect(offline.reason).toBe("Cinema unavailable; SVG only.");
  });

  it("side-by-side needs challenger-only segments", () => {
    const session = decisionForkedSession();
    const plans = buildCinemaPlans(session, "dark", BASE_URL);
    const baselineKeys = new Set(
      plans.baseline.segments.map((segment) => segment.key),
    );
    expect(plans.challenger.segments.length).toBeGreaterThan(0);
    const challengerOnly = plans.challenger.segments.some(
      (segment) => !baselineKeys.has(segment.key),
    );
    expect(challengerOnly).toBe(true);

    expect(exportGate("side-by-side", plans, baselineKeys, true).enabled).toBe(
      false,
    );
    const all = new Set(uniqueSegmentKeys(plans));
    expect(exportGate("side-by-side", plans, all, true).enabled).toBe(true);
  });

  it("builds lane references, chapters and a filename per export choice", () => {
    const session = decisionForkedSession();
    const plans = buildCinemaPlans(session, "dark", BASE_URL);

    const baseline = exportRequestFor("baseline", plans);
    expect(baseline.lanes).toHaveLength(1);
    expect(baseline.lanes[0]?.lane).toBe("baseline");
    expect(baseline.keys.length).toBe(plans.baseline.segments.length);

    const side = exportRequestFor("side-by-side", plans);
    expect(side.lanes).toHaveLength(2);
    expect(side.lanes.map((lane) => lane.lane)).toEqual([
      "baseline",
      "challenger",
    ]);
    expect(side.keys.length).toBe(uniqueSegmentKeys(plans).length);
    expect(side.chapters.some((chapter) => chapter.title === "Divergence")).toBe(
      true,
    );
    expect(side.divergence?.seq).toBe(session.divergence?.seq);

    expect(exportFilename("baseline")).toBe("traceviz-cinema-baseline.mp4");
    expect(exportFilename("side-by-side")).toBe(
      "traceviz-cinema-side-by-side.mp4",
    );
  });
});

describe("cinema offline fallback and flags", () => {
  it("uses the exact offline sentence and honest progress text", () => {
    expect(cinemaStatusText("offline", 0, 0)).toBe(
      "Cinema unavailable; SVG only",
    );
    expect(cinemaStatusText("probing", 0, 0)).toBe("Checking Cinema service");
    expect(cinemaStatusText("online", 1, 3)).toBe("1 of 3 segments ready");
    expect(cinemaStatusText("online", 2, 2)).toBe("Cinema ready");
  });

  it("enables Cinema unless VITE_CINEMA_ENABLED is false", () => {
    expect(cinemaEnabledFromEnv(undefined)).toBe(true);
    expect(cinemaEnabledFromEnv({})).toBe(true);
    expect(cinemaEnabledFromEnv({ VITE_CINEMA_ENABLED: "true" })).toBe(true);
    expect(cinemaEnabledFromEnv({ VITE_CINEMA_ENABLED: "false" })).toBe(false);
    const raw = (import.meta.env as Record<string, string | undefined>)[
      "VITE_CINEMA_ENABLED"
    ];
    if (raw === undefined) {
      expect(cinemaConfig().enabled).toBe(true);
    }
  });

  it("keeps the study harness off by default and uses its documented salt", () => {
    expect(studyModeFromEnv(undefined)).toBe(false);
    expect(studyModeFromEnv({})).toBe(false);
    expect(studyModeFromEnv({ VITE_STUDY_MODE: "true" })).toBe(true);
    expect(studyModeFromEnv({ VITE_STUDY_MODE: "false" })).toBe(false);
    expect(studyModeFromEnv({}, "?study=1")).toBe(true);
    expect(studyModeFromEnv({}, "?study=0")).toBe(false);
    expect(studyModeFromEnv({ VITE_STUDY_MODE: "false" }, "?study=1")).toBe(false);
    expect(studySaltFromEnv(undefined)).toBe(DEFAULT_STUDY_SALT);
    expect(studySaltFromEnv({ VITE_STUDY_SALT: "  " })).toBe(DEFAULT_STUDY_SALT);
    expect(studySaltFromEnv({ VITE_STUDY_SALT: "site-b" })).toBe("site-b");
  });

  it("splits beside the stage at 1200px and uses tabs below it", () => {
    expect(chooseStageLayout(1_440)).toBe("split");
    expect(chooseStageLayout(1_200)).toBe("split");
    expect(chooseStageLayout(1_199)).toBe("tabs");
    expect(chooseStageLayout(900)).toBe("tabs");
  });
});

describe("cinema captions and labels", () => {
  it("builds a WebVTT sidecar from trace narration", () => {
    const plans = buildCinemaPlans(bubbleSession(), "dark", BASE_URL);
    const segment = plans.challenger.segments[0];
    expect(segment).toBeDefined();
    if (segment === undefined) {
      return;
    }
    const vtt = buildSegmentVtt(segment);
    expect(vtt.startsWith("WEBVTT")).toBe(true);
    const narrated = segment.frames.filter(
      (frame) => frame.narration.trim().length > 0,
    );
    expect(narrated.length).toBeGreaterThan(0);
    expect(vtt).toContain("-->");
    expect(vtt).toContain(narrated[0]?.narration ?? "");
  });

  it("maps session labels onto the trace TrustLabel union without upgrading", () => {
    expect(toTrustLabel("Reference")).toBe("Reference");
    expect(toTrustLabel("Passes checks (50 inputs)")).toBe(
      "Passes checks (50 inputs)",
    );
    expect(toTrustLabel("Fails: not sorted @ step 3")).toBe(
      "Fails: not sorted @ step 3",
    );
    expect(toTrustLabel("Not checked")).toBe("Reference");
    expect(toTrustLabel("Error: boom")).toBe("Error: boom");
  });

  it("never throws when building plans for a shipped session", () => {
    const result = safeCinemaPlans(bubbleSession(), "light", BASE_URL);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.plans.challenger.eventTimes.length).toBe(
        currentRun(bubbleSession()).events.length + 1,
      );
    }
  });
});
