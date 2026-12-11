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

export type { BaselineLanes, ReferenceProgram } from "./baseline";
export {
  baselineDivergence,
  baselineInput,
  baselineLanes,
  baselineRun,
  compareToBaseline,
  effectiveInput,
  isDataFork,
  preEditBaseline,
  referenceProgramFor,
} from "./baseline";

export type { ExplainedFailure, FailureLike } from "./explain";
export {
  explainCheckFailure,
  explainFailure,
  explainSentence,
  formatCheckInput,
  formatValue,
  humanStep,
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
  NOT_CHECKED,
  checksLabel,
  combineLabels,
  errorLabel,
  failureLabel,
  labelFor,
  labelRun,
  limitLabel,
  notCheckedLabel,
  referenceLabel,
} from "./labels";
