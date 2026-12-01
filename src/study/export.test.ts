import { describe, expect, it } from "vitest";
import {
  CSV_COLUMNS,
  STUDY_EXPORT_SCHEMA_VERSION,
  deleteStudy,
  exportCsv,
  exportJson,
  findPii,
  hasPii,
  resetStudy,
  scanExportPii,
  toExport,
} from "./export";
import {
  STUDY_STORAGE_KEY,
  appendEvent,
  assignStudy,
  createMemoryStorage,
  createStudyState,
  recordConsent,
  recordTelemetry,
  saveStudyState,
} from "./log";
import type { StudyState } from "./types";

const AT = "2026-12-01T09:00:00.000Z";
const SALT = "study-salt-alpha";

function sampleState(): StudyState {
  let state = createStudyState({ studyId: "study_export_0001" });
  state = recordConsent(state, true, AT);
  state = assignStudy(state, { salt: SALT, slotIndex: 0 }, AT);
  state = appendEvent(state, {
    type: "run",
    payload: { algorithm: "bubble_sort", traceFidelity: 100 },
    at: AT,
  });
  state = recordTelemetry(state, { kind: "ttff", ms: 250 }, AT, "video");
  return state;
}

describe("JSON export", () => {
  it("emits a stable schema with the pseudonymous id", () => {
    const state = sampleState();
    const parsed = JSON.parse(exportJson(state, AT)) as Record<string, unknown>;
    expect(parsed["schemaVersion"]).toBe(STUDY_EXPORT_SCHEMA_VERSION);
    expect(parsed["studyId"]).toBe("study_export_0001");
    expect(parsed["exportedAt"]).toBe(AT);
    const events = parsed["events"] as unknown[];
    expect(events).toHaveLength(state.events.length);
    expect(toExport(state, AT).studyId).toBe(state.studyId);
  });

  it("contains no email or personal fields", () => {
    const state = sampleState();
    expect(scanExportPii(state)).toEqual([]);
    expect(hasPii(JSON.parse(exportJson(state, AT)))).toBe(false);
  });
});

describe("CSV export", () => {
  it("uses the documented stable column order", () => {
    const csv = exportCsv(sampleState());
    const lines = csv.split("\n");
    expect(lines[0]).toBe(CSV_COLUMNS.join(","));
    expect(CSV_COLUMNS).toEqual([
      "study_id",
      "arm",
      "event_seq",
      "event_type",
      "event_at",
      "payload",
    ]);
  });

  it("emits one quoted row per event and only the study id identifies the learner", () => {
    const state = sampleState();
    const lines = exportCsv(state).split("\n");
    expect(lines).toHaveLength(state.events.length + 1);
    expect(state.events.map((event) => event.seq)).toEqual(
      state.events.map((_, index) => index),
    );
    expect(lines.slice(1).every((line) => line.startsWith('"study_export_0001"'))).toBe(
      true,
    );
    expect(exportCsv(state)).not.toContain("@");
  });

  it("quotes commas and quotes inside payloads", () => {
    const state = appendEvent(createStudyState({ studyId: "study_csv" }), {
      type: "prediction",
      payload: { note: 'a,b "quoted"' },
      at: AT,
    });
    const csv = exportCsv(state);
    // Embedded JSON quotes are doubled; the comma stays inside one quoted cell.
    expect(csv).toContain('""note""');
    expect(csv).toContain("a,b");
    expect(csv.split("\n")[1]).toBeDefined();
  });
});

describe("privacy scan", () => {
  it("finds emails and personal field names", () => {
    const findings = findPii({
      studyId: "study_ok",
      email: "learner@example.com",
      nested: { fullName: "Ada" },
    });
    expect(findings.some((finding) => finding.reason === "email")).toBe(true);
    expect(
      findings.some(
        (finding) => finding.reason === "personal-field" && finding.path.endsWith("fullName"),
      ),
    ).toBe(true);
  });

  it("does not flag the study id or event payload keys", () => {
    expect(findPii({ studyId: "study_ok", payload: { key: "cache-1" } })).toEqual([]);
  });
});

describe("delete and reset", () => {
  it("removes the stored record", () => {
    const storage = createMemoryStorage();
    saveStudyState(storage, sampleState());
    expect(storage.getItem(STUDY_STORAGE_KEY)).not.toBeNull();
    deleteStudy(storage);
    expect(storage.getItem(STUDY_STORAGE_KEY)).toBeNull();
  });

  it("reset deletes and starts a fresh pseudonymous record", () => {
    const storage = createMemoryStorage();
    saveStudyState(storage, sampleState());
    const fresh = resetStudy(storage, { studyId: "study_reset_0001" });
    expect(fresh.studyId).toBe("study_reset_0001");
    expect(fresh.events).toHaveLength(0);
    expect(fresh.consent).toBeNull();
    const stored = storage.getItem(STUDY_STORAGE_KEY);
    expect(stored).not.toBeNull();
    expect(JSON.parse(stored ?? "{}")).toMatchObject({
      studyId: "study_reset_0001",
    });
  });
});
