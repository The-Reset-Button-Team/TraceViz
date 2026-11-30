/**
 * M6 C1 — Benchmark script
 *
 * Measures three metrics defined in docs/m4-m7-plan.md Appendix C:
 *   1. Trace-Fidelity          — 1 - mismatchedFrames / shownFrames (target 100%)
 *   2. Corruption rejection rate — rejected / total per kind and algorithm (target 100%)
 *   3. Validator latency        — ms to validateTrace a ≥500-event trace
 *
 * Learning-effects (pre/post/delayed scores per arm) are NOT included here;
 * they come from the study DB and are reported separately per the plan.
 *
 * Outputs:
 *   benchmark-results.json   — machine-readable, for CI artifact upload
 *   benchmark-results.md     — human-readable Markdown summary
 *
 * Usage:
 *   node --import tsx/esm scripts/benchmark.ts
 *   # or via the pnpm script added in package.json:
 *   corepack pnpm benchmark
 */

import { writeFileSync } from "node:fs";
import { performance } from "node:perf_hooks";
import {
  CORRUPTION_KINDS,
  corruptTrace,
  replayStates,
  traceFidelity,
  validateTrace,
  type CorruptionKind,
} from "@traceviz/core";
import {
  ALGORITHM_IDS,
  ALGORITHM_REGISTRY,
  type AlgorithmId,
} from "@traceviz/algos";

// ---------------------------------------------------------------------------
// Representative inputs (mirrors packages/algos/test/helpers.ts)
// ---------------------------------------------------------------------------

const REPRESENTATIVE_INPUTS: Record<AlgorithmId, unknown> = {
  bubble_sort: { array: [5, 1, 4, 2, 8, 3] },
  selection_sort: { array: [5, 1, 4, 2, 8, 3] },
  insertion_sort: { array: [5, 1, 4, 2, 8, 3] },
  merge_sort: { array: [5, 1, 4, 2, 8, 3] },
  quick_sort: { array: [5, 1, 4, 2, 8, 3] },
  binary_search: { array: [1, 3, 5, 7, 9, 11], target: 7 },
  bfs: {
    nodes: ["A", "B", "C", "D", "E"],
    edges: [
      ["A", "B"],
      ["A", "C"],
      ["B", "D"],
      ["C", "D"],
      ["D", "E"],
    ],
    start: "A",
  },
  dfs: {
    nodes: ["A", "B", "C", "D", "E"],
    edges: [
      ["A", "B"],
      ["A", "C"],
      ["B", "D"],
      ["C", "D"],
      ["D", "E"],
    ],
    start: "A",
  },
  stack_queue: {
    kind: "stack",
    ops: [
      { op: "push", value: 1 },
      { op: "push", value: 2 },
      { op: "pop" },
      { op: "push", value: 3 },
      { op: "pop" },
    ],
  },
};

// ---------------------------------------------------------------------------
// Types for the output record
// ---------------------------------------------------------------------------

type FidelityRow = {
  algorithm: AlgorithmId;
  eventCount: number;
  fidelityPercent: number;
};

type CorruptionRow = {
  algorithm: AlgorithmId;
  kind: CorruptionKind;
  seeds: number;
  rejected: number;
  rejectionRatePercent: number;
};

type LatencyRow = {
  algorithm: AlgorithmId;
  eventCount: number;
  latencyMs: number;
  passedThreshold: boolean; // threshold: 50ms
};

type BenchmarkResults = {
  generatedAt: string;
  fidelity: FidelityRow[];
  corruptionRejection: CorruptionRow[];
  validatorLatency: LatencyRow[];
};

// ---------------------------------------------------------------------------
// 1. Trace fidelity
// ---------------------------------------------------------------------------

const LATENCY_THRESHOLD_MS = 50;
const CORRUPTION_SEEDS = 1_000;

function runFidelity(): FidelityRow[] {
  const rows: FidelityRow[] = [];
  for (const id of ALGORITHM_IDS) {
    const module = ALGORITHM_REGISTRY[id];
    const trace = module.generate(REPRESENTATIVE_INPUTS[id]);
    const frames = replayStates(trace);
    const fidelityPercent = traceFidelity(trace, frames);
    rows.push({
      algorithm: id,
      eventCount: trace.events.length,
      fidelityPercent,
    });
  }
  return rows;
}

// ---------------------------------------------------------------------------
// 2. Corruption rejection rate
// ---------------------------------------------------------------------------

function runCorruptionRejection(): CorruptionRow[] {
  const rows: CorruptionRow[] = [];
  for (const id of ALGORITHM_IDS) {
    const module = ALGORITHM_REGISTRY[id];
    const trace = module.generate(REPRESENTATIVE_INPUTS[id]);
    for (const kind of CORRUPTION_KINDS) {
      let rejected = 0;
      for (let seed = 0; seed < CORRUPTION_SEEDS; seed += 1) {
        const corrupted = corruptTrace(trace, kind, seed);
        const result = validateTrace(corrupted.trace, module.invariants);
        if (!result.ok) {
          rejected += 1;
        }
      }
      rows.push({
        algorithm: id,
        kind,
        seeds: CORRUPTION_SEEDS,
        rejected,
        rejectionRatePercent: (rejected / CORRUPTION_SEEDS) * 100,
      });
    }
  }
  return rows;
}

// ---------------------------------------------------------------------------
// 3. Validator latency (500-event trace)
// ---------------------------------------------------------------------------

function runValidatorLatency(): LatencyRow[] {
  const rows: LatencyRow[] = [];
  // Use the largest-event trace we can get per algorithm.
  // For sorting algorithms, a reversed 32-element array gives ≥500 events.
  const largeInputs: Record<AlgorithmId, unknown> = {
    bubble_sort: { array: Array.from({ length: 32 }, (_, i) => 32 - i) },
    selection_sort: { array: Array.from({ length: 32 }, (_, i) => 32 - i) },
    insertion_sort: { array: Array.from({ length: 32 }, (_, i) => 32 - i) },
    merge_sort: { array: Array.from({ length: 64 }, (_, i) => 64 - i) },
    quick_sort: { array: Array.from({ length: 32 }, (_, i) => 32 - i) },
    binary_search: { array: [1, 3, 5, 7, 9, 11], target: 7 },
    bfs: {
      nodes: ["A", "B", "C", "D", "E"],
      edges: [
        ["A", "B"],
        ["A", "C"],
        ["B", "D"],
        ["C", "D"],
        ["D", "E"],
      ],
      start: "A",
    },
    dfs: {
      nodes: ["A", "B", "C", "D", "E"],
      edges: [
        ["A", "B"],
        ["A", "C"],
        ["B", "D"],
        ["C", "D"],
        ["D", "E"],
      ],
      start: "A",
    },
    stack_queue: {
      kind: "stack",
      ops: Array.from({ length: 200 }, (_, i) =>
        i % 2 === 0
          ? { op: "push" as const, value: i }
          : { op: "pop" as const },
      ),
    },
  };

  for (const id of ALGORITHM_IDS) {
    const module = ALGORITHM_REGISTRY[id];
    const trace = module.generate(largeInputs[id]);
    const start = performance.now();
    const result = validateTrace(trace, module.invariants);
    const latencyMs = performance.now() - start;
    if (!result.ok) {
      throw new Error(
        `${id} large trace failed validation: ${result.errors.map((e) => e.message).join("; ")}`,
      );
    }
    rows.push({
      algorithm: id,
      eventCount: trace.events.length,
      latencyMs: Math.round(latencyMs * 100) / 100,
      passedThreshold: latencyMs < LATENCY_THRESHOLD_MS,
    });
  }
  return rows;
}

// ---------------------------------------------------------------------------
// Markdown rendering
// ---------------------------------------------------------------------------

function renderMarkdown(results: BenchmarkResults): string {
  const lines: string[] = [];

  lines.push("# TraceViz Benchmark Results");
  lines.push("");
  lines.push(`Generated: ${results.generatedAt}`);
  lines.push("");

  // --- Fidelity ---
  lines.push("## 1. Trace Fidelity");
  lines.push("");
  lines.push(
    "Fidelity = percentage of displayed frames whose state hash equals the replayed state hash. Target: **100%**.",
  );
  lines.push("");
  lines.push("| Algorithm | Events | Fidelity (%) |");
  lines.push("|-----------|-------:|-------------:|");
  for (const row of results.fidelity) {
    const icon = row.fidelityPercent === 100 ? "✅" : "❌";
    lines.push(
      `| ${row.algorithm} | ${String(row.eventCount)} | ${icon} ${row.fidelityPercent.toFixed(1)} |`,
    );
  }
  lines.push("");

  // --- Corruption rejection ---
  lines.push("## 2. Corruption Rejection Rate");
  lines.push("");
  lines.push(
    "Rejection rate = rejected corrupted traces / total, per algorithm and kind. Target: **100%** for every cell.",
  );
  lines.push("");
  lines.push(`Seeds per cell: ${String(CORRUPTION_SEEDS)}`);
  lines.push("");

  // Build a pivot: rows = algorithms, columns = corruption kinds
  const kinds = [...CORRUPTION_KINDS];
  lines.push(`| Algorithm | ${kinds.join(" | ")} |`);
  lines.push(`|-----------|${kinds.map(() => "------:").join("|")}|`);

  for (const id of ALGORITHM_IDS) {
    const cells = kinds.map((kind) => {
      const row = results.corruptionRejection.find(
        (r) => r.algorithm === id && r.kind === kind,
      );
      if (row === undefined) return "—";
      const icon = row.rejectionRatePercent === 100 ? "✅" : "❌";
      return `${icon} ${row.rejectionRatePercent.toFixed(0)}%`;
    });
    lines.push(`| ${id} | ${cells.join(" | ")} |`);
  }
  lines.push("");

  // --- Latency ---
  lines.push("## 3. Validator Latency");
  lines.push("");
  lines.push(
    `Threshold: **${String(LATENCY_THRESHOLD_MS)} ms** for the largest generated trace per algorithm.`,
  );
  lines.push("");
  lines.push("| Algorithm | Events | Latency (ms) | Pass |");
  lines.push("|-----------|-------:|-------------:|------|");
  for (const row of results.validatorLatency) {
    const icon = row.passedThreshold ? "✅" : "❌";
    lines.push(
      `| ${row.algorithm} | ${String(row.eventCount)} | ${row.latencyMs.toFixed(2)} | ${icon} |`,
    );
  }
  lines.push("");

  // --- Summary ---
  const fidelityPassed = results.fidelity.every((r) => r.fidelityPercent === 100);
  const corruptionPassed = results.corruptionRejection.every(
    (r) => r.rejectionRatePercent === 100,
  );
  const latencyPassed = results.validatorLatency.every((r) => r.passedThreshold);

  lines.push("## Summary");
  lines.push("");
  lines.push(`| Metric | Status |`);
  lines.push(`|--------|--------|`);
  lines.push(
    `| Trace Fidelity (all algorithms 100%) | ${fidelityPassed ? "✅ PASS" : "❌ FAIL"} |`,
  );
  lines.push(
    `| Corruption Rejection (all kinds/algos 100%) | ${corruptionPassed ? "✅ PASS" : "❌ FAIL"} |`,
  );
  lines.push(
    `| Validator Latency (< ${String(LATENCY_THRESHOLD_MS)} ms) | ${latencyPassed ? "✅ PASS" : "❌ FAIL"} |`,
  );
  lines.push("");

  const allPassed = fidelityPassed && corruptionPassed && latencyPassed;
  lines.push(`**Overall: ${allPassed ? "✅ PASS" : "❌ FAIL"}**`);
  lines.push("");

  return lines.join("\n");
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

function main(): void {
  console.log("Running TraceViz benchmark…");

  console.log("  [1/3] Trace fidelity…");
  const fidelity = runFidelity();

  console.log("  [2/3] Corruption rejection (this may take a few seconds)…");
  const corruptionRejection = runCorruptionRejection();

  console.log("  [3/3] Validator latency…");
  const validatorLatency = runValidatorLatency();

  const results: BenchmarkResults = {
    generatedAt: new Date().toISOString(),
    fidelity,
    corruptionRejection,
    validatorLatency,
  };

  const jsonPath = "benchmark-results.json";
  const mdPath = "benchmark-results.md";

  writeFileSync(jsonPath, JSON.stringify(results, null, 2), "utf8");
  writeFileSync(mdPath, renderMarkdown(results), "utf8");

  console.log(`\nOutput written:`);
  console.log(`  ${jsonPath}`);
  console.log(`  ${mdPath}`);
  console.log("");

  // Print summary
  const fidelityPassed = fidelity.every((r) => r.fidelityPercent === 100);
  const corruptionPassed = corruptionRejection.every(
    (r) => r.rejectionRatePercent === 100,
  );
  const latencyPassed = validatorLatency.every((r) => r.passedThreshold);
  const allPassed = fidelityPassed && corruptionPassed && latencyPassed;

  console.log(
    `Fidelity:    ${fidelityPassed ? "PASS" : "FAIL"} (${String(fidelity.length)} algorithms)`,
  );
  console.log(
    `Corruption:  ${corruptionPassed ? "PASS" : "FAIL"} (${String(corruptionRejection.length)} cells)`,
  );
  console.log(
    `Latency:     ${latencyPassed ? "PASS" : "FAIL"} (${String(validatorLatency.length)} algorithms)`,
  );
  console.log(`Overall:     ${allPassed ? "PASS" : "FAIL"}`);

  if (!allPassed) {
    process.exit(1);
  }
}

main();
