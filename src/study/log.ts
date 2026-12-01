/**
 * Pseudonymous append-only study log.
 *
 * The study id is a random `study_` identifier — never an email, name or any
 * other account field. Events are appended with contiguous `seq` values and are
 * never edited or removed by normal operations. Storage is a small injectable
 * key/value adapter: `localStorage` in the browser, memory in tests.
 */

import {
  createAssignment,
  type ArmCounts,
  armCounts,
} from "./assign";
import {
  assertConsented,
  grantConsent,
  isConsented,
  revokeConsent,
  STUDY_CONSENT_VERSION,
} from "./consent";
import { isDelayedDue } from "./items";
import {
  STUDY_ARMS,
  STUDY_EVENT_TYPES,
  STUDY_SCHEMA_VERSION,
  STUDY_TELEMETRY_KINDS,
  type ConsentRecord,
  type KeyValueStorage,
  type StudyArm,
  type StudyAssignment,
  type StudyEvent,
  type StudyEventType,
  type StudyPhase,
  type StudyState,
  type StudyTelemetry,
  type StudyTelemetryKind,
  type StudyTestResult,
} from "./types";

export const STUDY_STORAGE_KEY = "traceviz.study.v1";

/** Random hex without node:crypto so the module is browser-safe. */
function randomHex(byteLength: number): string {
  const bytes = new Uint8Array(byteLength);
  const cryptoObject = globalThis.crypto;
  if (cryptoObject !== undefined && typeof cryptoObject.getRandomValues === "function") {
    cryptoObject.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** Pseudonymous participant id. Contains no account or personal data. */
export function createStudyId(): string {
  return `study_${randomHex(12)}`;
}

export function createMemoryStorage(): KeyValueStorage {
  const data = new Map<string, string>();
  return {
    getItem(key) {
      return data.get(key) ?? null;
    },
    setItem(key, value) {
      data.set(key, value);
    },
    removeItem(key) {
      data.delete(key);
    },
  };
}

/** `localStorage` when present and usable; otherwise null (private mode, SSR). */
export function browserStorage(): KeyValueStorage | null {
  try {
    const storage = (globalThis as { localStorage?: KeyValueStorage }).localStorage;
    if (storage === undefined) return null;
    const probe = "__traceviz_study_probe__";
    storage.setItem(probe, "1");
    storage.removeItem(probe);
    return storage;
  } catch {
    return null;
  }
}

/** Default adapter: browser storage when possible, in-memory otherwise. */
export function defaultStorage(): KeyValueStorage {
  return browserStorage() ?? createMemoryStorage();
}

export type CreateStudyStateOptions = {
  readonly studyId?: string;
  readonly studyIdFactory?: () => string;
};

export function createStudyState(
  options: CreateStudyStateOptions = {},
): StudyState {
  const studyId = options.studyId ?? options.studyIdFactory?.() ?? createStudyId();
  if (studyId.trim().length === 0) throw new Error("studyId must not be empty");
  return Object.freeze({
    schemaVersion: STUDY_SCHEMA_VERSION,
    studyId,
    consent: null,
    assignment: null,
    events: Object.freeze([]),
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isEventType(value: unknown): value is StudyEventType {
  return (
    typeof value === "string" &&
    (STUDY_EVENT_TYPES as readonly string[]).includes(value)
  );
}

function isArm(value: unknown): value is StudyArm {
  return typeof value === "string" && (STUDY_ARMS as readonly string[]).includes(value);
}

function parseConsent(value: unknown): ConsentRecord | null {
  if (!isRecord(value)) return null;
  const { version, granted, grantedAt, revokedAt } = value;
  if (
    typeof version !== "string" ||
    typeof granted !== "boolean" ||
    (grantedAt !== null && typeof grantedAt !== "string") ||
    (revokedAt !== null && typeof revokedAt !== "string")
  ) {
    return null;
  }
  return Object.freeze({ version, granted, grantedAt, revokedAt });
}

function parseAssignment(value: unknown): StudyAssignment | null {
  if (!isRecord(value)) return null;
  const { studyId, arm, blockIndex, slotIndex, assignedAt, delayedDueAt } = value;
  if (
    typeof studyId !== "string" ||
    !isArm(arm) ||
    typeof blockIndex !== "number" ||
    typeof slotIndex !== "number" ||
    typeof assignedAt !== "string" ||
    typeof delayedDueAt !== "string"
  ) {
    return null;
  }
  return Object.freeze({
    studyId,
    arm,
    blockIndex,
    slotIndex,
    assignedAt,
    delayedDueAt,
  });
}

function parseEvent(value: unknown, index: number): StudyEvent | null {
  if (!isRecord(value)) return null;
  const { seq, type, at, payload } = value;
  if (
    typeof seq !== "number" ||
    seq !== index ||
    !isEventType(type) ||
    typeof at !== "string" ||
    !isRecord(payload)
  ) {
    return null;
  }
  return Object.freeze({ seq, type, at, payload: Object.freeze({ ...payload }) });
}

/** Parse stored JSON; null when absent or not a valid v1 record. */
export function parseStudyState(raw: string | null): StudyState | null {
  if (raw === null) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(parsed)) return null;
  const { schemaVersion, studyId, events } = parsed;
  if (
    schemaVersion !== STUDY_SCHEMA_VERSION ||
    typeof studyId !== "string" ||
    studyId.trim().length === 0 ||
    !Array.isArray(events)
  ) {
    return null;
  }
  const parsedEvents: StudyEvent[] = [];
  for (let i = 0; i < events.length; i += 1) {
    const event = parseEvent(events[i], i);
    if (event === null) return null;
    parsedEvents.push(event);
  }
  return Object.freeze({
    schemaVersion: STUDY_SCHEMA_VERSION,
    studyId,
    consent: parseConsent(parsed["consent"]),
    assignment: parseAssignment(parsed["assignment"]),
    events: Object.freeze(parsedEvents),
  });
}

export function loadStudyState(
  storage: KeyValueStorage = defaultStorage(),
  options: CreateStudyStateOptions = {},
): StudyState {
  const stored = parseStudyState(storage.getItem(STUDY_STORAGE_KEY));
  if (stored !== null) return stored;
  const created = createStudyState(options);
  saveStudyState(storage, created);
  return created;
}

export function saveStudyState(
  storage: KeyValueStorage,
  state: StudyState,
): void {
  storage.setItem(STUDY_STORAGE_KEY, JSON.stringify(state));
}

function toIso(value: string | number | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) throw new RangeError(`Invalid time: ${String(value)}`);
  return date.toISOString();
}

export type StudyEventInput = {
  readonly type: StudyEventType;
  readonly payload?: Readonly<Record<string, unknown>>;
  readonly at?: string;
};

/**
 * Append one event. `seq` is always `events.length`, so the log stays
 * contiguous; the previous state is not mutated.
 */
export function appendEvent(
  state: StudyState,
  input: StudyEventInput,
  now: string | number | Date = new Date(),
): StudyState {
  const event: StudyEvent = Object.freeze({
    seq: state.events.length,
    type: input.type,
    at: input.at ?? toIso(now),
    payload: Object.freeze({ ...(input.payload ?? {}) }),
  });
  return Object.freeze({
    ...state,
    events: Object.freeze([...state.events, event]),
  });
}

export function lastEvent(state: StudyState): StudyEvent | null {
  return state.events[state.events.length - 1] ?? null;
}

export function eventsOfType(
  state: StudyState,
  type: StudyEventType,
): readonly StudyEvent[] {
  return state.events.filter((event) => event.type === type);
}

export function hasEvent(state: StudyState, type: StudyEventType): boolean {
  return state.events.some((event) => event.type === type);
}

export function isPhaseComplete(state: StudyState, phase: StudyPhase): boolean {
  return hasEvent(state, `${phase}_test` as StudyEventType);
}

/**
 * Phase ordering and delayed scheduling: pre -> activity -> post -> delayed,
 * and the delayed test only once its due time has passed.
 */
export function isPhaseAvailable(
  state: StudyState,
  phase: StudyPhase,
  now: string | number | Date = Date.now(),
): boolean {
  if (state.assignment === null) return false;
  if (isPhaseComplete(state, phase)) return false;
  switch (phase) {
    case "pre":
      return true;
    case "post":
      return isPhaseComplete(state, "pre") && hasEvent(state, "arm_exposed");
    case "delayed":
      return (
        isPhaseComplete(state, "post") &&
        isDelayedDue(state.assignment.delayedDueAt, now)
      );
  }
}

/** Record a consent grant or revocation and append the audit event. */
export function recordConsent(
  state: StudyState,
  granted: boolean,
  at: string | number | Date,
  version: string = STUDY_CONSENT_VERSION,
): StudyState {
  const iso = toIso(at);
  const consent = granted
    ? grantConsent(version, iso)
    : state.consent !== null
      ? revokeConsent(state.consent, iso)
      : Object.freeze({
          version,
          granted: false,
          grantedAt: null,
          revokedAt: iso,
        });
  const next: StudyState = Object.freeze({ ...state, consent });
  return appendEvent(
    next,
    { type: "consent", payload: { version, granted }, at: iso },
    iso,
  );
}

export type AssignStudyInput = {
  readonly salt: string;
  readonly slotIndex: number;
  readonly delayedDays?: number;
};

/**
 * Assign an arm once consent is valid. The first assignment is immutable:
 * calling again returns the same state without appending anything.
 */
export function assignStudy(
  state: StudyState,
  input: AssignStudyInput,
  at: string | number | Date = new Date(),
): StudyState {
  if (!isConsented(state.consent)) {
    assertConsented(state.consent); // throws ConsentRequiredError
  }
  if (state.assignment !== null) return state;

  const base = {
    studyId: state.studyId,
    salt: input.salt,
    slotIndex: input.slotIndex,
    assignedAt: toIso(at),
  };
  const assignment =
    input.delayedDays === undefined
      ? createAssignment(base)
      : createAssignment({ ...base, delayedDays: input.delayedDays });
  const next: StudyState = Object.freeze({ ...state, assignment });
  return appendEvent(
    next,
    {
      type: "assignment",
      at: assignment.assignedAt,
      payload: {
        arm: assignment.arm,
        blockIndex: assignment.blockIndex,
        slotIndex: assignment.slotIndex,
        delayedDueAt: assignment.delayedDueAt,
      },
    },
    assignment.assignedAt,
  );
}

/** Mark the first exposure to the assigned activity. */
export function exposeArm(
  state: StudyState,
  at: string | number | Date = new Date(),
): StudyState {
  if (state.assignment === null) {
    throw new Error("Cannot expose an arm before assignment");
  }
  return appendEvent(
    state,
    { type: "arm_exposed", payload: { arm: state.assignment.arm }, at: toIso(at) },
    at,
  );
}

/** Record a deterministically graded test. */
export function recordTest(
  state: StudyState,
  result: StudyTestResult,
  at: string | number | Date = new Date(),
): StudyState {
  return appendEvent(
    state,
    {
      type: `${result.phase}_test` as StudyEventType,
      at: toIso(at),
      payload: {
        phase: result.phase,
        correct: result.correct,
        total: result.total,
        score: result.score,
        answers: result.items.map((item) => ({
          itemId: item.itemId,
          chosen: item.chosen,
          correct: item.correct,
        })),
      },
    },
    at,
  );
}

function isTelemetryKind(value: unknown): value is StudyTelemetryKind {
  return (
    typeof value === "string" &&
    (STUDY_TELEMETRY_KINDS as readonly string[]).includes(value)
  );
}

/**
 * Record cinema/render telemetry. TTFF (time to first frame), cache hits,
 * fork reuse, playback speed changes, seeks and exports.
 */
export function recordTelemetry(
  state: StudyState,
  telemetry: StudyTelemetry,
  at: string | number | Date = new Date(),
  channel: "video" | "telemetry" = "telemetry",
): StudyState {
  if (!isTelemetryKind(telemetry.kind)) {
    throw new Error(`Unknown telemetry kind: ${String(telemetry.kind)}`);
  }
  const payload: Record<string, unknown> = { kind: telemetry.kind };
  for (const [key, value] of Object.entries(telemetry)) {
    if (key !== "kind" && value !== undefined) payload[key] = value;
  }
  return appendEvent(state, { type: channel, payload, at: toIso(at) }, at);
}

export function assignmentCounts(states: readonly StudyState[]): ArmCounts {
  const assignments = states
    .map((state) => state.assignment)
    .filter((assignment): assignment is StudyAssignment => assignment !== null);
  return armCounts(assignments);
}
