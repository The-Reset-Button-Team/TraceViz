/**
 * Paper metrics from shipped reference runs. This script measures observable
 * properties only; it does not invent learning outcomes. Output:
 *   metrics-results.json
 *
 * Definitions are in docs/METRICS.md.
 */

import { performance } from "node:perf_hooks";
import { writeFileSync } from "node:fs";
import { PACKS } from "../src/packs/registry";
import { executeRun } from "../src/fork";
import { validateRun } from "../src/vta";
import type { Run } from "../src/vta/types";

const SEEDS = Number(process.env.METRICS_SEEDS ?? 50);

type ProgramMetrics = {
  packId: string;
  programId: string;
  template: string;
  runs: number;
  completed: number;
  replayValid: number;
  oracleAccepted: number;
  oracleAccuracy: number;
  meanEvents: number;
  meanRunMs: number;
  p95RunMs: number;
};

type PackMetrics = {
  packId: string;
  title: string;
  template: string;
  programs: number;
  oracleAccepted: number;
  totalRuns: number;
};

function percentile(values: readonly number[], fraction: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil(sorted.length * fraction) - 1),
  );
  return sorted[index] ?? 0;
}

const programs: ProgramMetrics[] = [];
const packs: PackMetrics[] = [];

for (const pack of PACKS) {
  let packAccepted = 0;
  let packRuns = 0;
  for (const program of pack.programs) {
    const durations: number[] = [];
    let completed = 0;
    let replayValid = 0;
    let accepted = 0;
    let events = 0;
    for (let seed = 0; seed < SEEDS; seed += 1) {
      const input = pack.inputSchema.parse(pack.generateInput(seed));
      const started = performance.now();
      const run: Run = executeRun(program.source, input, {
        pack,
        algo: program.id,
        builtins: pack.builtins,
        reducers: pack.reducers,
        ...(program.rangeParams === undefined
          ? {}
          : { rangeParams: program.rangeParams }),
      });
      durations.push(performance.now() - started);
      events += run.events.length;
      if (run.status === "completed") completed += 1;
      const replay = validateRun(run, {
        reducers: pack.reducers,
      });
      if (replay.ok) replayValid += 1;
      const judged = validateRun(run, {
        oracle: pack.oracle,
        reducers: pack.reducers,
      });
      if (judged.ok) accepted += 1;
    }
    packAccepted += accepted;
    packRuns += SEEDS;
    programs.push({
      packId: pack.id,
      programId: program.id,
      template: pack.template,
      runs: SEEDS,
      completed,
      replayValid,
      oracleAccepted: accepted,
      oracleAccuracy: accepted / SEEDS,
      meanEvents: events / SEEDS,
      meanRunMs: durations.reduce((sum, value) => sum + value, 0) / SEEDS,
      p95RunMs: percentile(durations, 0.95),
    });
  }
  packs.push({
    packId: pack.id,
    title: pack.title,
    template: pack.template,
    programs: pack.programs.length,
    oracleAccepted: packAccepted,
    totalRuns: packRuns,
  });
}

const totalRuns = programs.reduce((sum, entry) => sum + entry.runs, 0);
const totalAccepted = programs.reduce(
  (sum, entry) => sum + entry.oracleAccepted,
  0,
);
const totalReplay = programs.reduce((sum, entry) => sum + entry.replayValid, 0);
const totalCompleted = programs.reduce(
  (sum, entry) => sum + entry.completed,
  0,
);

const result = {
  generatedAt: new Date().toISOString(),
  seedCount: SEEDS,
  packCount: packs.length,
  programCount: programs.length,
  totals: {
    runs: totalRuns,
    completed: totalCompleted,
    replayValid: totalReplay,
    oracleAccepted: totalAccepted,
    completionRate: totalCompleted / totalRuns,
    replayValidityRate: totalReplay / totalRuns,
    oracleAcceptanceRate: totalAccepted / totalRuns,
  },
  packs,
  programs,
  notes: {
    accuracy:
      "Reference oracle acceptance is per shipped program on generated inputs; it is not learner learning gain.",
    lostUpdate:
      "txn_lost_update is accepted because the pack oracle expects the lost-update anomaly; serializability is reported separately by the scene/inspector.",
    performance:
      "Timings are a local Node measurement, not a browser frame-rate or Manim render benchmark.",
  },
};

writeFileSync("metrics-results.json", `${JSON.stringify(result, null, 2)}\n`);

console.log(
  `TraceViz metrics: ${packs.length} packs, ${programs.length} programs, ${totalRuns} runs`,
);
console.log(
  `completion ${(result.totals.completionRate * 100).toFixed(2)}%  ` +
    `replay ${(result.totals.replayValidityRate * 100).toFixed(2)}%  ` +
    `oracle ${(result.totals.oracleAcceptanceRate * 100).toFixed(2)}%`,
);
for (const pack of packs) {
  console.log(
    `${pack.packId.padEnd(18)} programs=${String(pack.programs)}  ` +
      `oracle=${pack.oracleAccepted}/${pack.totalRuns}`,
  );
}
