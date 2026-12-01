export type ReferenceProgram = {
  readonly id: string;
  readonly title: string;
  /** TraceScript source, readable and safe for learners to edit. */
  readonly source: string;
  /** [startParam, endParam] for programs that render range brackets. */
  readonly rangeParams: readonly [string, string] | null;
};
