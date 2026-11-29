export {
  TRACE_SCHEMA_VERSION,
  containerValueSchema,
  scalarSchema,
  traceEdgeSchema,
  traceEventSchema,
  traceSchema,
  traceStateSchema,
  traceSummarySchema,
} from "./schema";
export type {
  ComparePayload,
  ContainerValue,
  EventType,
  QueuePayload,
  Scalar,
  SetVarPayload,
  StackPayload,
  SwapPayload,
  Trace,
  TraceEdge,
  TraceEvent,
  TraceState,
  TraceSummary,
  WritePayload,
} from "./schema";

export { fnv1a64, hashTrace, stableStringify } from "./hash";
export { cloneEvent, cloneState, cloneTrace, deepEqual } from "./state";
export {
  ReplayError,
  applyEvent,
  isContainerValue,
  replayStates,
  replayTrace,
} from "./reducer";
export { requireValidTrace, validateTrace } from "./validator";
export type {
  InvariantCheck,
  InvariantResult,
  ValidatedTrace,
  ValidationError,
  ValidationResult,
} from "./validator";
export { CORRUPTION_KINDS, corruptTrace, mulberry32 } from "./corrupt";
export type { CorruptionKind, CorruptedTrace } from "./corrupt";
export {
  eventSignature,
  gradeBugStep,
  gradeMove,
  gradePrediction,
} from "./grader";
export type { GradeResult, MoveResult } from "./grader";
export {
  buildHintLadder,
  hintForAttempt,
  renderPredicate,
  renderWhyNot,
} from "./hints";
export type { Hint, HintLadder, HintLevel } from "./hints";
export { filterTutorReply } from "./tutor-filter";
export type {
  TutorFilterOptions,
  TutorFilterResult,
} from "./tutor-filter";
export {
  corruptionRejectionRate,
  predictionAccuracy,
  traceFidelity,
} from "./metrics";
export type {
  CorruptionObservation,
  PredictionAttempt,
} from "./metrics";
