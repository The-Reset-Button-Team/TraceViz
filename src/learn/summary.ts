/**
 * Weak-concept summary from the attempt log (docs/vta-spec.md section 9).
 *
 * Fixed templates only. A concept is named when at least one attempt of that
 * kind was wrong; the two kinds with the most wrong attempts are shown.
 */

import type { AttemptKind, AttemptLog } from "./attempts";

export type WeakConcept = {
  kind: AttemptKind;
  label: string;
  detail: string;
  attempts: number;
  incorrect: number;
};

type ConceptTemplate = {
  label: string;
  detail: (attempts: number, incorrect: number) => string;
};

const TEMPLATES: Record<AttemptKind, ConceptTemplate> = {
  predict: {
    label: "Predicting the result of a change",
    detail: (attempts, incorrect) =>
      `${incorrect} of ${attempts} predictions were off. Compare the two runs at the first step where they differ before answering.`,
  },
  fork: {
    label: "Choosing where to fork",
    detail: (attempts, incorrect) =>
      `${incorrect} of ${attempts} fork choices were off. Look for the last step where the two runs still agree.`,
  },
  code: {
    label: "Editing the program",
    detail: (attempts, incorrect) =>
      `${incorrect} of ${attempts} code edits were off. Compare the edited line with the reference before running.`,
  },
};

const KIND_ORDER: readonly AttemptKind[] = ["predict", "fork", "code"];

/** Up to two weak concepts, most wrong attempts first. */
export function weakConcepts(log: AttemptLog, limit = 2): readonly WeakConcept[] {
  const counts = new Map<AttemptKind, { attempts: number; incorrect: number }>();

  for (const entry of log.entries) {
    const current = counts.get(entry.kind) ?? { attempts: 0, incorrect: 0 };
    current.attempts += 1;
    if (!entry.correct) current.incorrect += 1;
    counts.set(entry.kind, current);
  }

  const concepts: WeakConcept[] = [];
  for (const kind of KIND_ORDER) {
    const count = counts.get(kind);
    if (count === undefined || count.incorrect === 0) continue;
    const template = TEMPLATES[kind];
    concepts.push({
      kind,
      label: template.label,
      detail: template.detail(count.attempts, count.incorrect),
      attempts: count.attempts,
      incorrect: count.incorrect,
    });
  }

  concepts.sort((left, right) => {
    if (right.incorrect !== left.incorrect) return right.incorrect - left.incorrect;
    if (right.attempts !== left.attempts) return right.attempts - left.attempts;
    return KIND_ORDER.indexOf(left.kind) - KIND_ORDER.indexOf(right.kind);
  });

  const max = Math.max(0, Math.min(2, Math.trunc(limit)));
  return concepts.slice(0, max);
}

export const summarizeAttempts = weakConcepts;
export const summarize = weakConcepts;
