/**
 * Local-first study harness public surface. No LLM, no network, no PII.
 */

export {
  hashSeed,
  armCounts,
  armForSlot,
  blockArms,
  createAssignment,
  isBalanced,
  mulberry32,
  seedFor,
} from "./assign";
export type { ArmCounts, AssignmentInput } from "./assign";

export {
  ConsentRequiredError,
  STUDY_CONSENT_VERSION,
  assertConsented,
  createConsentedAssignment,
  grantConsent,
  isConsented,
  revokeConsent,
} from "./consent";
export type { ConsentedAssignmentInput } from "./consent";

export {
  ITEM_BANK,
  STUDY_DELAYED_DAYS,
  STUDY_TOPICS,
  daysUntilDelayed,
  delayedDueAt,
  getItem,
  gradeTest,
  isDelayedDue,
  itemsForPhase,
} from "./items";
export type { StudyChoice, StudyItem, StudyTopic } from "./items";

export {
  STUDY_STORAGE_KEY,
  appendEvent,
  assignStudy,
  assignmentCounts,
  browserStorage,
  createMemoryStorage,
  createStudyId,
  createStudyState,
  defaultStorage,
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
export type {
  AssignStudyInput,
  CreateStudyStateOptions,
  StudyEventInput,
} from "./log";

export {
  CSV_COLUMNS,
  STUDY_EXPORT_SCHEMA_VERSION,
  currentStudyState,
  deleteStudy,
  exportCsv,
  exportJson,
  findPii,
  hasPii,
  resetStudy,
  scanExportPii,
  toExport,
} from "./export";
export type { PiiFinding, StudyExport } from "./export";

export {
  STUDY_TARGETS,
  completedPhaseCount,
  summarizeStates,
  summarizeStudy,
} from "./metrics";

export {
  ARMS_PER_BLOCK,
  MS_PER_DAY,
  STUDY_ARMS,
  STUDY_BLOCK_SIZE,
  STUDY_EVENT_TYPES,
  STUDY_PHASES,
  STUDY_SCHEMA_VERSION,
  STUDY_TELEMETRY_KINDS,
} from "./types";
export type {
  ArmMetrics,
  CinemaMetrics,
  ConsentRecord,
  KeyValueStorage,
  PhaseMetrics,
  RenderMetrics,
  StudyArm,
  StudyAssignment,
  StudyEvent,
  StudyEventType,
  StudyMetrics,
  StudyPhase,
  StudyState,
  StudyTargets,
  StudyTelemetry,
  StudyTelemetryKind,
  StudyTestResult,
  TestItemResult,
} from "./types";
