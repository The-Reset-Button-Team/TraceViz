import {
  eventSignature,
  fnv1a64,
  type Trace,
  type TraceEvent,
} from "@traceviz/core";

export function buildPredictionOptions(
  expected: TraceEvent,
  trace: Trace,
): TraceEvent[] {
  const seen = new Set<string>([eventSignature(expected)]);
  const distractors: TraceEvent[] = [];

  for (const candidate of trace.events) {
    const sig = eventSignature(candidate);
    if (!seen.has(sig)) {
      seen.add(sig);
      distractors.push(candidate);
    }
    if (distractors.length >= 6) {
      break;
    }
  }

  let synthOffset = 1;
  while (distractors.length < 3 && synthOffset <= 10) {
    const synth: TraceEvent =
      expected.type === "compare"
        ? {
            ...expected,
            payload: {
              ...expected.payload,
              j: (expected.payload.j ?? expected.payload.i) + synthOffset,
            },
          }
        : expected.type === "swap"
          ? {
              ...expected,
              payload: {
                ...expected.payload,
                j: expected.payload.j + synthOffset,
              },
            }
          : expected.type === "set_var"
            ? {
                ...expected,
                payload: {
                  ...expected.payload,
                  name: `${expected.payload.name}_${String(synthOffset)}`,
                },
              }
            : {
                seq: expected.seq,
                line: expected.line,
                type: "set_var",
                payload: {
                  name: `step_${String(synthOffset)}`,
                  before: null,
                  after: synthOffset,
                },
              };
    const sig = eventSignature(synth);
    if (!seen.has(sig)) {
      seen.add(sig);
      distractors.push(synth);
    }
    synthOffset += 1;
  }

  const picked = [expected, ...distractors.slice(0, 3)];
  return picked.sort((a, b) =>
    fnv1a64(`${String(expected.seq)}:${eventSignature(a)}`).localeCompare(
      fnv1a64(`${String(expected.seq)}:${eventSignature(b)}`),
    ),
  );
}
