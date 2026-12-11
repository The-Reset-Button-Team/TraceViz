/**
 * Local-first study harness contract (docs/CINEMA.md, "Study harness").
 *
 * Four arms, versioned consent, a pseudonymous study id, an append-only event
 * log and pre/post/delayed tests. Everything here is deterministic and local:
 * no LLM, no network, no personal data. The optional central sync lives in
 * `apps/api`; this module does not depend on it.
 */

export const STUDY_SCHEMA_VERSION = "study/v1" as const;

/** Four conditions. Block size 8 with two slots per arm. */
export const STUDY_ARMS = [
  "text",
  "svg",
  "cinema_passive",
  "cinema_interactive",
] as const;
export type StudyArm = (typeof STUDY_ARMS)[number];

export const STUDY_BLOCK_SIZE = 8;
export const ARMS_PER_BLOCK = 2;

export const STUDY_PHASES = ["pre", "post", "delayed"] as const;
export type StudyPhase = (typeof STUDY_PHASES)[number];

/**
 * Days between assignment and the delayed retention test. An env/config value
 * in the server; the local harness keeps the same documented default.
 */
export const STUDY_DELAYED_DAYS = 7;
export const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * A consent record is versioned so a released study cannot be re-used with a
 * different protocol. Revoking keeps the grant timestamp for the audit trail.
 */
export type ConsentRecord = {
  readonly version: string;
  readonly granted: boolean;
  readonly grantedAt: string | null;
  readonly revokedAt: string | null;
};

/**
 * An arm assignment is immutable once created. `blockIndex` and `slotIndex`
 * record exactly how it was derived, so a released study can be reproduced.
 */
export type StudyAssignment = {
  readonly studyId: string;
  readonly arm: StudyArm;
  readonly blockIndex: number;
  readonly slotIndex: number;
  readonly assignedAt: string;
  readonly delayedDueAt: string;
};

export const STUDY_EVENT_TYPES = [
  "consent",
  "assignment",
  "arm_exposed",
  "run",
  "prediction",
  "fork",
  "edit",
  "video",
  "telemetry",
  "pre_test",
  "post_test",
  "delayed_test",
  "export",
] as const;
export type StudyEventType = (typeof STUDY_EVENT_TYPES)[number];

/** Cinema/render telemetry carried by `video` and `telemetry` events. */
export const STUDY_TELEMETRY_KINDS = [
  "ttff",
  "cache_hit",
  "fork_update",
  "speed",
  "seek",
  "export",
] as const;
export type StudyTelemetryKind = (typeof STUDY_TELEMETRY_KINDS)[number];

export type StudyTelemetry = {
  readonly kind: StudyTelemetryKind;
  readonly ms?: number;
  readonly key?: string;
  readonly hit?: boolean;
  readonly reused?: number;
  readonly speed?: number;
  readonly seq?: number;
  readonly bytes?: number;
};

/** One append-only log entry. `seq` is contiguous from 0. */
export type StudyEvent = {
  readonly seq: number;
  readonly type: StudyEventType;
  readonly at: string;
  readonly payload: Readonly<Record<string, unknown>>;
};

/** The whole local study record for one pseudonymous participant. */
export type StudyState = {
  readonly schemaVersion: typeof STUDY_SCHEMA_VERSION;
  readonly studyId: string;
  readonly consent: ConsentRecord | null;
  readonly assignment: StudyAssignment | null;
  readonly events: readonly StudyEvent[];
};

/** Key/value storage surface. The browser default wraps `localStorage`. */
export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export type TestItemResult = {
  readonly itemId: string;
  readonly topic: string;
  readonly chosen: string | null;
  readonly answer: string;
  readonly correct: boolean;
};

/** Deterministic exact-match test result. */
export type StudyTestResult = {
  readonly phase: StudyPhase;
  readonly total: number;
  readonly correct: number;
  /** Fraction in [0, 1]; `total === 0` yields 0. */
  readonly score: number;
  readonly items: readonly TestItemResult[];
};

export type StudyTargets = {
  /** Trace fidelity is 100% by construction (docs/m4-m7-plan.md appendix C). */
  readonly traceFidelity: number;
};

export type PhaseMetrics = {
  readonly tests: number;
  readonly meanScore: number | null;
  readonly correct: number;
  readonly total: number;
};

export type RenderMetrics = {
  readonly runs: number;
  readonly traceFidelityMean: number | null;
};

export type CinemaMetrics = {
  readonly ttffSamples: number;
  readonly ttffMsMean: number | null;
  readonly ttffMsMedian: number | null;
  readonly cacheRequests: number;
  readonly cacheHitRate: number | null;
  readonly forkUpdates: number;
  readonly forkReuseMean: number | null;
  readonly speedChanges: number;
  readonly seeks: number;
  readonly exports: number;
  readonly exportBytes: number;
};

export type ArmMetrics = {
  readonly arm: StudyArm;
  /** Number of assigned participants contributing to this arm. */
  readonly n: number;
  readonly render: RenderMetrics;
  readonly cinema: CinemaMetrics;
  readonly tests: Readonly<Record<StudyPhase, PhaseMetrics>>;
};

/** Targets and observed results are deliberately separate (evidence notes 10). */
export type StudyMetrics = {
  readonly targets: StudyTargets;
  readonly observed: {
    readonly generatedAt: string;
    readonly byArm: readonly ArmMetrics[];
  };
};
