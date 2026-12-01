/**
 * Local study export, reset and privacy scan.
 *
 * JSON and CSV are stable, deterministic formats. The only participant
 * identifier is the pseudonymous `study_id`; there is no email, name or account
 * field anywhere in the export.
 */

import {
  createStudyState,
  loadStudyState,
  saveStudyState,
  STUDY_STORAGE_KEY,
  type CreateStudyStateOptions,
} from "./log";
import type {
  ConsentRecord,
  KeyValueStorage,
  StudyAssignment,
  StudyEvent,
  StudyState,
} from "./types";

export const STUDY_EXPORT_SCHEMA_VERSION = "study-export/v1" as const;

/** Stable column order. Changing this is a deliberate export-format change. */
export const CSV_COLUMNS = [
  "study_id",
  "arm",
  "event_seq",
  "event_type",
  "event_at",
  "payload",
] as const;

export type StudyExport = {
  readonly schemaVersion: typeof STUDY_EXPORT_SCHEMA_VERSION;
  readonly exportedAt: string;
  readonly studyId: string;
  readonly consent: ConsentRecord | null;
  readonly assignment: StudyAssignment | null;
  readonly events: readonly StudyEvent[];
};

function toIso(value: string | number | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) throw new RangeError(`Invalid time: ${String(value)}`);
  return date.toISOString();
}

export function toExport(
  state: StudyState,
  now: string | number | Date = Date.now(),
): StudyExport {
  return Object.freeze({
    schemaVersion: STUDY_EXPORT_SCHEMA_VERSION,
    exportedAt: toIso(now),
    studyId: state.studyId,
    consent: state.consent,
    assignment: state.assignment,
    events: state.events,
  });
}

export function exportJson(
  state: StudyState,
  now: string | number | Date = Date.now(),
): string {
  return `${JSON.stringify(toExport(state, now), null, 2)}\n`;
}

function csvCell(value: unknown): string {
  const raw =
    typeof value === "string"
      ? value
      : value === null || value === undefined
        ? ""
        : JSON.stringify(value);
  return `"${raw.replace(/"/g, '""')}"`;
}

/**
 * One row per event. `arm` is repeated for convenience; it is study data, not
 * personal data. An unassigned participant has an empty arm.
 */
export function exportCsv(state: StudyState): string {
  const arm = state.assignment?.arm ?? "";
  const header = CSV_COLUMNS.join(",");
  const rows = state.events.map((event) =>
    [
      state.studyId,
      arm,
      event.seq,
      event.type,
      event.at,
      event.payload,
    ]
      .map(csvCell)
      .join(","),
  );
  return [header, ...rows].join("\n");
}

/** Remove the local record. Safe when the key is absent. */
export function deleteStudy(storage: KeyValueStorage): void {
  storage.removeItem(STUDY_STORAGE_KEY);
}

/** Delete and start a fresh pseudonymous record. */
export function resetStudy(
  storage: KeyValueStorage,
  options: CreateStudyStateOptions = {},
): StudyState {
  deleteStudy(storage);
  const fresh = createStudyState(options);
  saveStudyState(storage, fresh);
  return fresh;
}

/** Load-or-create used by UI entry points that just need a current state. */
export function currentStudyState(
  storage: KeyValueStorage,
  options: CreateStudyStateOptions = {},
): StudyState {
  return loadStudyState(storage, options);
}

const EMAIL_PATTERN = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
const PERSONAL_FIELDS = new Set([
  "email",
  "name",
  "firstname",
  "lastname",
  "fullname",
  "phone",
  "address",
]);

export type PiiFinding = {
  readonly path: string;
  readonly reason: "email" | "personal-field";
  readonly value: string;
};

function normaliseKey(key: string): string {
  return key.replace(/[^a-z0-9]/gi, "").toLowerCase();
}

/**
 * Recursively scan an export payload for an email-like value or a field named
 * like personal data. Deterministic and dependency-free.
 */
export function findPii(value: unknown, path = "$"): readonly PiiFinding[] {
  const findings: PiiFinding[] = [];

  const walk = (node: unknown, at: string): void => {
    if (typeof node === "string") {
      if (EMAIL_PATTERN.test(node)) {
        findings.push({ path: at, reason: "email", value: node });
      }
      return;
    }
    if (Array.isArray(node)) {
      node.forEach((child, index) => walk(child, `${at}[${String(index)}]`));
      return;
    }
    if (typeof node === "object" && node !== null) {
      for (const [key, child] of Object.entries(node)) {
        const childPath = `${at}.${key}`;
        if (PERSONAL_FIELDS.has(normaliseKey(key))) {
          findings.push({
            path: childPath,
            reason: "personal-field",
            value: typeof child === "string" ? child : JSON.stringify(child),
          });
        }
        walk(child, childPath);
      }
    }
  };

  walk(value, path);
  return Object.freeze(findings);
}

export function hasPii(value: unknown): boolean {
  return findPii(value).length > 0;
}

/** Scan exactly what `exportJson` would emit. */
export function scanExportPii(state: StudyState): readonly PiiFinding[] {
  return findPii(toExport(state));
}
