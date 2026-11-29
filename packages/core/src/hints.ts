import type { Trace, TraceEvent } from "./schema";

export type HintLevel = "question" | "pointer" | "answer";

export type HintLadder = {
  question: string;
  pointer: string;
  answer: string;
};

export type Hint = {
  level: HintLevel;
  text: string;
};

export function renderPredicate(trace: Trace, event: TraceEvent): string {
  const prefix = `Step ${String(event.seq + 1)} of ${trace.algorithm} (line ${String(event.line)})`;
  switch (event.type) {
    case "compare": {
      const { i, j, left, right } = event.payload;
      const other =
        j === undefined
          ? `the target (${String(right)})`
          : `array[${String(j)}] (${String(right)})`;
      return `${prefix}: array[${String(i)}] (${String(left)}) was compared with ${other}.`;
    }
    case "swap": {
      const { i, j, before, after } = event.payload;
      return `${prefix}: array[${String(i)}] and array[${String(j)}] were swapped from [${String(before[0])}, ${String(before[1])}] to [${String(after[0])}, ${String(after[1])}].`;
    }
    case "write": {
      const { index, oldValue, newValue } = event.payload;
      return `${prefix}: array[${String(index)}] changed from ${String(oldValue)} to ${String(newValue)}.`;
    }
    case "visit_node":
      return `${prefix}: node ${event.payload.nodeId} was visited.`;
    case "enqueue":
      return `${prefix}: ${String(event.payload.value)} was enqueued into ${event.payload.queueId}.`;
    case "dequeue":
      return `${prefix}: ${String(event.payload.value)} was dequeued from ${event.payload.queueId}.`;
    case "push":
      return `${prefix}: ${String(event.payload.value)} was pushed onto ${event.payload.stackId}.`;
    case "pop":
      return `${prefix}: ${String(event.payload.value)} was popped from ${event.payload.stackId}.`;
    case "set_var":
      return `${prefix}: ${event.payload.name} changed from ${String(event.payload.before)} to ${String(event.payload.after)}.`;
    default:
      return `${prefix}: unknown event.`;
  }
}

export function renderWhyNot(trace: Trace, event: TraceEvent): string {
  const next = trace.events[event.seq + 1];
  const nextType = next === undefined ? "the end of the trace" : next.type;
  switch (event.type) {
    case "compare": {
      const { i, j, left, right } = event.payload;
      if (j === undefined) {
        return `The trace compares a[${String(i)}] (${String(left)}) with the target (${String(right)}) and records no swap at this step. The next recorded event is ${nextType}.`;
      }
      const followedBySwap =
        next?.type === "swap" &&
        next.payload.i === i &&
        next.payload.j === j;
      return followedBySwap
        ? `The trace records a swap immediately after comparing a[${String(i)}] and a[${String(j)}], so the comparison was followed by an exchange. The comparison itself changed no array value.`
        : `The trace records no swap immediately after comparing a[${String(i)}] and a[${String(j)}]. The next recorded event is ${nextType}.`;
    }
    case "swap":
      return `Only a[${String(event.payload.i)}] and a[${String(event.payload.j)}] changed; no other array slot changed at this step.`;
    case "write":
      return `Only a[${String(event.payload.index)}] changed; no other array slot changed at this step.`;
    case "visit_node":
      return `Only the visited list changed by adding ${event.payload.nodeId}; no array or container state changed at this step.`;
    case "enqueue":
    case "dequeue":
      return `Only queue ${event.payload.queueId} changed; no other container changed at this step.`;
    case "push":
    case "pop":
      return `Only stack ${event.payload.stackId} changed; no other container changed at this step.`;
    case "set_var":
      return `Only variable ${event.payload.name} changed; no array or container state changed at this step.`;
  }
}

export function buildHintLadder(
  trace: Trace,
  event: TraceEvent,
): HintLadder {
  const question = `What happens at line ${String(event.line)}?`;
  const answer = renderPredicate(trace, event);
  switch (event.type) {
    case "compare":
      return {
        question,
        pointer: "Look at the two positions being compared and their values.",
        answer,
      };
    case "swap":
      return {
        question,
        pointer: "Look at which two array slots change and in what order.",
        answer,
      };
    case "write":
      return {
        question,
        pointer: "Look at which slot is overwritten and what was there before.",
        answer,
      };
    case "visit_node":
      return {
        question,
        pointer: "Look at which node is marked visited.",
        answer,
      };
    case "enqueue":
    case "dequeue":
      return {
        question,
        pointer: "Look at the queue operation and the value involved.",
        answer,
      };
    case "push":
    case "pop":
      return {
        question,
        pointer: "Look at the stack operation and the value involved.",
        answer,
      };
    case "set_var":
      return {
        question,
        pointer: "Look at which variable changes and its before/after values.",
        answer,
      };
  }
}

export function hintForAttempt(
  ladder: HintLadder,
  failedAttempts: number,
  answerThreshold = 3,
): Hint {
  const attempts = Math.max(0, Math.floor(failedAttempts));
  if (attempts <= 0) {
    return { level: "question", text: ladder.question };
  }
  if (attempts < answerThreshold) {
    return { level: "pointer", text: ladder.pointer };
  }
  return { level: "answer", text: ladder.answer };
}
