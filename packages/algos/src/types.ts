import type { InvariantCheck, Trace } from "@traceviz/core";

export type AlgorithmModule = {
  id: string;
  title: string;
  version: string;
  pseudocode: readonly string[];
  generate: (input: unknown) => Trace;
  invariants: readonly InvariantCheck[];
  examples: readonly unknown[];
};
