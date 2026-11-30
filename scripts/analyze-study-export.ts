/**
 * M6 C1 — Anonymized Study Export Analysis
 *
 * Reads an anonymized study CSV export (pseudonymous `study_id` only, no email/PII)
 * and computes learning-effects metrics per arm (`text`, `passive`, `predict_bughunt`)
 * for `pre_test`, `post_test`, and `delayed_test`:
 *   - n (sample size)
 *   - mean
 *   - 95% confidence interval (t-approximation / normal 1.96 * SE)
 *
 * Reported separately from trace-fidelity and corruption-rejection per Appendix C.
 * No LLM judge.
 *
 * Usage:
 *   node --import tsx/esm scripts/analyze-study-export.ts [path/to/export.csv]
 */

import { existsSync, readFileSync, writeFileSync } from "node:fs";

export type StudyArm = "text" | "passive" | "predict_bughunt";
export type TestPhase = "pre_test" | "post_test" | "delayed_test";

export type StudyRow = {
  studyId: string;
  arm: StudyArm;
  phase: TestPhase;
  score: number;
};

export type ArmPhaseStats = {
  arm: StudyArm;
  phase: TestPhase;
  n: number;
  mean: number | null;
  ci95Low: number | null;
  ci95High: number | null;
};

export type LearningEffectsReport = {
  generatedAt: string;
  inputRows: number;
  stats: ArmPhaseStats[];
};

const ARMS: readonly StudyArm[] = ["text", "passive", "predict_bughunt"];
const PHASES: readonly TestPhase[] = ["pre_test", "post_test", "delayed_test"];

export function parseCsv(content: string): StudyRow[] {
  const lines = content
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length < 2) {
    return [];
  }

  const headerLine = lines[0];
  if (headerLine === undefined) return [];
  const headers = headerLine.split(",").map((h) => h.trim().toLowerCase());

  const idIdx = headers.indexOf("study_id");
  const armIdx = headers.indexOf("arm");
  const phaseIdx = headers.indexOf("type") !== -1 ? headers.indexOf("type") : headers.indexOf("phase");
  const scoreIdx = headers.indexOf("score");

  if (idIdx === -1 || armIdx === -1 || phaseIdx === -1 || scoreIdx === -1) {
    throw new Error(
      "CSV must include study_id, arm, type (or phase), and score columns",
    );
  }

  const rows: StudyRow[] = [];
  for (let i = 1; i < lines.length; i += 1) {
    const line = lines[i];
    if (line === undefined) continue;
    const cols = line.split(",").map((c) => c.trim());
    const studyId = cols[idIdx] ?? "";
    const arm = cols[armIdx] as StudyArm;
    const phase = cols[phaseIdx] as TestPhase;
    const score = Number(cols[scoreIdx]);

    if (
      studyId.length > 0 &&
      ARMS.includes(arm) &&
      PHASES.includes(phase) &&
      Number.isFinite(score)
    ) {
      rows.push({ studyId, arm, phase, score });
    }
  }
  return rows;
}

export function computeStats(
  rows: readonly StudyRow[],
  arm: StudyArm,
  phase: TestPhase,
): ArmPhaseStats {
  const values = rows
    .filter((r) => r.arm === arm && r.phase === phase)
    .map((r) => r.score);
  const n = values.length;
  if (n === 0) {
    return { arm, phase, n: 0, mean: null, ci95Low: null, ci95High: null };
  }

  const mean = values.reduce((acc, v) => acc + v, 0) / n;
  if (n === 1) {
    const rounded = Math.round(mean * 1000) / 1000;
    return {
      arm,
      phase,
      n,
      mean: rounded,
      ci95Low: rounded,
      ci95High: rounded,
    };
  }

  const variance =
    values.reduce((acc, v) => acc + (v - mean) ** 2, 0) / (n - 1);
  const se = Math.sqrt(variance / n);
  const margin = 1.96 * se;

  return {
    arm,
    phase,
    n,
    mean: Math.round(mean * 1000) / 1000,
    ci95Low: Math.round((mean - margin) * 1000) / 1000,
    ci95High: Math.round((mean + margin) * 1000) / 1000,
  };
}

export function analyzeStudyRows(rows: readonly StudyRow[]): LearningEffectsReport {
  const stats: ArmPhaseStats[] = [];
  for (const arm of ARMS) {
    for (const phase of PHASES) {
      stats.push(computeStats(rows, arm, phase));
    }
  }
  return {
    generatedAt: new Date().toISOString(),
    inputRows: rows.length,
    stats,
  };
}

function renderMarkdown(report: LearningEffectsReport): string {
  const lines: string[] = [
    "# Study Learning-Effects Report",
    "",
    `Generated: ${report.generatedAt}`,
    `Input rows: ${String(report.inputRows)}`,
    "",
    "| Arm | Phase | n | Mean | 95% CI |",
    "|-----|-------|--:|-----:|--------|",
  ];

  for (const s of report.stats) {
    const meanStr = s.mean === null ? "—" : s.mean.toFixed(3);
    const ciStr =
      s.ci95Low === null || s.ci95High === null
        ? "—"
        : `[${s.ci95Low.toFixed(3)}, ${s.ci95High.toFixed(3)}]`;
    lines.push(
      `| ${s.arm} | ${s.phase} | ${String(s.n)} | ${meanStr} | ${ciStr} |`,
    );
  }
  lines.push("");
  return lines.join("\n");
}

function main(): void {
  const inputPath = process.argv[2] ?? "study-export.csv";
  let rows: StudyRow[] = [];

  if (existsSync(inputPath)) {
    const raw = readFileSync(inputPath, "utf8");
    rows = parseCsv(raw);
    console.log(`Loaded ${String(rows.length)} rows from ${inputPath}`);
  } else {
    console.log(`No export file at ${inputPath}; generating empty report.`);
  }

  const report = analyzeStudyRows(rows);
  writeFileSync(
    "learning-effects-report.json",
    JSON.stringify(report, null, 2),
    "utf8",
  );
  writeFileSync(
    "learning-effects-report.md",
    renderMarkdown(report),
    "utf8",
  );
  console.log("Wrote learning-effects-report.json and learning-effects-report.md");
}

main();
