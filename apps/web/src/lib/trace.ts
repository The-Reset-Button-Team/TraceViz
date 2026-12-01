import {
  ALGORITHM_REGISTRY,
  type AlgorithmId,
} from "@traceviz/algos";
import {
  validateTrace,
  type Trace,
  type ValidatedTrace,
} from "@traceviz/core";

export type ParseInputResult =
  | { ok: true; value: unknown }
  | { ok: false; error: string };

export type RunTraceResult =
  | { ok: true; trace: Trace; validated: ValidatedTrace }
  | { ok: false; error: string };

export function parseInput(text: string): ParseInputResult {
  try {
    return { ok: true, value: JSON.parse(text) as unknown };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Invalid JSON",
    };
  }
}

export function exampleInputText(
  algorithmId: AlgorithmId,
  index: number,
): string {
  const algo = ALGORITHM_REGISTRY[algorithmId];
  const example = algo.examples[index] ?? algo.examples[0] ?? {};
  return JSON.stringify(example, null, 2);
}

export function initialInputText(algorithmId: AlgorithmId): string {
  return exampleInputText(algorithmId, 0);
}

export type GeneratedTraceResult =
  | { ok: true; trace: Trace }
  | { ok: false; error: string };

export function generateFromText(
  algorithmId: AlgorithmId,
  text: string,
): GeneratedTraceResult {
  const parsed = parseInput(text);
  if (!parsed.ok) {
    return parsed;
  }

  const algo = ALGORITHM_REGISTRY[algorithmId];
  try {
    return { ok: true, trace: algo.generate(parsed.value) };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Invalid algorithm input",
    };
  }
}

export function runFromTrace(
  algorithmId: AlgorithmId,
  trace: Trace,
): RunTraceResult {
  const algo = ALGORITHM_REGISTRY[algorithmId];
  const validated = validateTrace(trace, algo.invariants);
  if (!validated.ok) {
    return {
      ok: false,
      error: validated.errors.map((e) => e.message).join("; "),
    };
  }
  return { ok: true, trace, validated };
}

export function runFromText(
  algorithmId: AlgorithmId,
  text: string,
): RunTraceResult {
  const generated = generateFromText(algorithmId, text);
  if (!generated.ok) {
    return generated;
  }
  return runFromTrace(algorithmId, generated.trace);
}
