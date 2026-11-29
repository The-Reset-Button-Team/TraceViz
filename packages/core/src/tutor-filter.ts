import type { Trace, TraceEvent } from "./schema";

export type TutorFilterOptions = {
  answerAllowed: boolean;
  fallback: string;
};

export type TutorFilterResult =
  | { ok: true; reply: string }
  | {
      ok: false;
      reason: "empty" | "leak" | "contradiction";
      fallback: string;
    };

function containsNumber(text: string, value: number): boolean {
  const escaped = String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?:^|[^\\d.])${escaped}(?:[^\\d.]|$)`).test(text);
}

function leaksAnswer(reply: string, event: TraceEvent): boolean {
  switch (event.type) {
    case "compare":
      return (
        containsNumber(reply, event.payload.right) ||
        /\b(greater|less|smaller|larger|equal)\b/i.test(reply)
      );
    case "swap":
      return (
        /\bswap(?:ped|s)?\b/i.test(reply) ||
        (containsNumber(reply, event.payload.after[0]) &&
          containsNumber(reply, event.payload.after[1]))
      );
    case "write":
      return (
        /\b(?:wrote|write|overwrote|assign(?:ed)?)\b/i.test(reply) ||
        containsNumber(reply, event.payload.newValue)
      );
    case "visit_node":
      return (
        /\bvisit(?:ed|s)?\b/i.test(reply) ||
        reply.includes(event.payload.nodeId)
      );
    case "enqueue":
    case "dequeue":
      return (
        /\b(?:enqueue(?:d)?|dequeue(?:d)?)\b/i.test(reply) ||
        reply.includes(String(event.payload.value))
      );
    case "push":
    case "pop":
      return (
        /\b(?:push(?:ed)?|pop(?:ped)?)\b/i.test(reply) ||
        reply.includes(String(event.payload.value))
      );
    case "set_var":
      return (
        /\bchanged to\b/i.test(reply) ||
        reply.includes(String(event.payload.after))
      );
  }
}

function contradicts(reply: string, event: TraceEvent): boolean {
  switch (event.type) {
    case "compare": {
      const relation =
        /\b(-?\d+(?:\.\d+)?)\s+(?:is|was)\s+(greater|less|smaller|larger|equal)\s+(?:than\s+)?(-?\d+(?:\.\d+)?)/i.exec(
          reply,
        );
      if (relation === null) {
        return false;
      }
      const left = Number(relation[1]);
      const word = relation[2]?.toLowerCase();
      const right = Number(relation[3]);
      if (
        left !== event.payload.left ||
        right !== event.payload.right
      ) {
        return true;
      }
      const actual =
        event.payload.left === event.payload.right
          ? "equal"
          : event.payload.left > event.payload.right
            ? "greater"
            : "less";
      if (word === "smaller" || word === "larger") {
        return (word === "smaller") !== (actual === "less");
      }
      return word !== actual;
    }
    case "swap": {
      const swap =
        /\b(?:swap(?:ped|s)?|exchange(?:d)?)\b[^\d]{0,24}(\d+)[^\d]{0,24}(\d+)/i.exec(
          reply,
        );
      if (swap === null) {
        return false;
      }
      const first = Number(swap[1]);
      const second = Number(swap[2]);
      const expectedFirst = event.payload.i;
      const expectedSecond = event.payload.j;
      return !(
        (first === expectedFirst && second === expectedSecond) ||
        (first === expectedSecond && second === expectedFirst)
      );
    }
    case "write": {
      const write =
        /\b(?:wrote|write|set|assign(?:ed)?)\b[^\d]{0,24}(-?\d+(?:\.\d+)?)[^\d]{0,24}(?:to|into|at)\s*(?:index\s*)?(\d+)/i.exec(
          reply,
        );
      if (write !== null) {
        const value = Number(write[1]);
        const index = Number(write[2]);
        return (
          value !== event.payload.newValue ||
          index !== event.payload.index
        );
      }
      const became =
        /\bindex\s+(\d+)\b[^.]{0,40}\b(?:to|became|is now|changed to)\s+(-?\d+(?:\.\d+)?)/i.exec(
          reply,
        );
      if (became !== null) {
        return (
          Number(became[1]) !== event.payload.index ||
          Number(became[2]) !== event.payload.newValue
        );
      }
      return false;
    }
    case "visit_node": {
      const visited =
        /\bvisited\s+(?!nodes?\b)([A-Za-z0-9_-]+)/i.exec(reply) ??
        /\b(?:node\s+)?([A-Za-z0-9_-]+)\s+(?:was|is|has been)\s+visited\b/i.exec(
          reply,
        );
      return (
        visited !== null && visited[1] !== event.payload.nodeId
      );
    }
    case "enqueue":
    case "dequeue":
    case "push":
    case "pop": {
      const operation =
        /\b(?:enqueued|dequeued|pushed|popped)\s+(?!from\b|onto\b|into\b|the\b)([A-Za-z0-9_.-]+)/i.exec(
          reply,
        );
      return (
        operation !== null &&
        operation[1] !== String(event.payload.value)
      );
    }
    case "set_var": {
      const assignment =
        /\b(\w+)\s+(?:became|changed to|is now|was set to)\s+(-?\d+(?:\.\d+)?|true|false|null)/i.exec(
          reply,
        );
      if (assignment === null) {
        return false;
      }
      return (
        assignment[1] === event.payload.name &&
        assignment[2] !== String(event.payload.after)
      );
    }
  }
}

export function filterTutorReply(
  reply: string,
  trace: Trace,
  event: TraceEvent,
  options: TutorFilterOptions,
): TutorFilterResult {
  const text = reply.trim();
  if (text.length === 0) {
    return { ok: false, reason: "empty", fallback: options.fallback };
  }

  const traceEvent = trace.events[event.seq];
  if (traceEvent === undefined || traceEvent.type !== event.type) {
    return {
      ok: false,
      reason: "contradiction",
      fallback: options.fallback,
    };
  }

  if (
    !options.answerAllowed &&
    (/\bthe answer is\b/i.test(text) || leaksAnswer(text, event))
  ) {
    return { ok: false, reason: "leak", fallback: options.fallback };
  }

  if (contradicts(text, event)) {
    return {
      ok: false,
      reason: "contradiction",
      fallback: options.fallback,
    };
  }

  return { ok: true, reply: text };
}
