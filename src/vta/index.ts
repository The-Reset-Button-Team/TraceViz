/** Public surface of src/vta. Source of truth: docs/vta-spec.md. */

export type {
  Algo,
  CallFrame,
  CoreAlgo,
  CoreState,
  EventType,
  Failure,
  Input,
  JsonScalar,
  LinkedNode,
  NodeRef,
  OracleResult,
  Override,
  Run,
  RunStatus,
  RunTree,
  SourceRef,
  State,
  TraceEvent,
  TrustLabel,
  ValidationError,
  ValidationResult,
  ValidationStage,
} from "./types";

export {
  canonicalHash,
  canonicalHashSync,
  canonicalJson,
  canonicalize,
  runId,
  runIdSync,
  sha256Hex,
  sha256HexSync,
} from "./canonical";

export {
  applyEvent,
  clearRegisteredReducers,
  cloneState,
  registerReducer,
  registeredReducer,
  replayEvents,
  VtaError,
} from "./reducer";
export type {
  EventReducer,
  ReducerMap,
  VtaErrorCode,
  VtaErrorDetails,
} from "./reducer";

export {
  bfsDistances,
  binarySearchOracle,
  checkBfsDistances,
  checkBinarySearch,
  checkSortedPermutation,
  isSortedPermutation,
} from "./oracles";
export type {
  GraphEdge,
  GraphInput,
  NodeId,
  ReportedDistances,
} from "./oracles";

export { EVENT_TYPES, LIMITS, validateRun } from "./validator";
export type {
  InvariantCheck,
  InvariantContext,
  Limits,
  PostconditionOracle,
  ValidateRunOptions,
} from "./validator";

export { CHECKPOINT_INTERVAL, stateAt } from "./snapshot";

export { firstDivergence } from "./diff";
export type { Divergence, DivergenceKind } from "./diff";
