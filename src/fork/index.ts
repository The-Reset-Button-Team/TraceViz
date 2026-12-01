/** Public surface of src/fork: run tree, forks, baseline, checks, labels. */

export type {
  Edit,
  ForkRunOptions,
  RunSetup,
  RunTree,
} from "./tree";
export {
  MAX_LIVE_BRANCHES,
  applyDataEdit,
  applyDataOverrides,
  createRoot,
  executeRun,
  fork,
  pinRun,
  rerun,
} from "./tree";

export type { ReferenceProgram } from "./baseline";
export {
  baselineDivergence,
  baselineInput,
  baselineRun,
  compareToBaseline,
  effectiveInput,
  referenceProgramFor,
} from "./baseline";

export type { ExplainedFailure, FailureLike } from "./explain";
export {
  explainFailure,
  explainSentence,
  formatValue,
  reasonFor,
} from "./explain";

export type {
  CheckFailure,
  CheckFailureKind,
  CheckFailing,
  CheckOptions,
  CheckResult,
  CheckSuccess,
  ShrunkFailure,
} from "./checks";
export { CHECK_INPUT_COUNT, checkRun, runChecks } from "./checks";

export type { LabelEvidence, RunLabelOptions } from "./labels";
export {
  checksLabel,
  combineLabels,
  errorLabel,
  failureLabel,
  labelFor,
  labelRun,
  limitLabel,
  referenceLabel,
} from "./labels";
