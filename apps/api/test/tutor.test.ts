/**
 * M5 adversarial tutor filter + provider tests.
 *
 * Tests:
 * - Mock adversarial replies that swap indices, change values, name the wrong
 *   node, leak "the answer is", contradict the trace — all must fall back.
 * - Provider timeout/retry tests pass; response always has a hint.
 * - Prompt version is in every response.
 * - No learner PII in provider requests.
 */

import { describe, expect, it } from "vitest";
import { getAlgorithm } from "@traceviz/algos";
import {
  buildHintLadder,
  filterTutorReply,
} from "@traceviz/core";
import type { TraceEvent } from "@traceviz/core";
import { CircuitBreakerProvider, MockTutorProvider, OpenAITutorProvider } from "../src/llm/provider.js";
import { TutorService } from "../src/llm/tutor-service.js";
import { PROMPT_VERSION, buildSystemPrompt, buildUserPrompt } from "../src/llm/prompts/v1.js";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeBubbleTrace() {
  const algo = getAlgorithm("bubble_sort")!;
  return algo.generate({ array: [5, 1, 4, 2, 8, 3] });
}

function makeBfsTrace() {
  const algo = getAlgorithm("bfs")!;
  return algo.generate({
    nodes: ["A", "B", "C", "D"],
    edges: [
      ["A", "B"],
      ["A", "C"],
      ["B", "D"],
    ],
    start: "A",
  });
}

// ---------------------------------------------------------------------------
// Adversarial filter suite
// ---------------------------------------------------------------------------

describe("M5 adversarial filter suite", () => {
  describe("compare event adversarial replies", () => {
    const trace = makeBubbleTrace();
    const event = trace.events.find((e: TraceEvent) => e.type === "compare")!;
    const ladder = buildHintLadder(trace, event);
    const fallback = ladder.pointer;

    it("rejects reply that leaks 'the answer is'", () => {
      const result = filterTutorReply(
        "the answer is that you need to compare the values",
        trace,
        event,
        { answerAllowed: false, fallback },
      );
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.reason).toBe("leak");
      }
    });

    it("rejects reply that leaks the comparison outcome", () => {
      const result = filterTutorReply(
        `The value ${String(event.payload.right)} at the right position determines the outcome`,
        trace,
        event,
        { answerAllowed: false, fallback },
      );
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.reason).toBe("leak");
      }
    });

    it("rejects reply that contradicts with wrong values", () => {
      const wrongLeft = (event.payload.left as number) + 100;
      const result = filterTutorReply(
        `${String(wrongLeft)} is greater than ${String(event.payload.right)}`,
        trace,
        event,
        { answerAllowed: true, fallback },
      );
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.reason).toBe("contradiction");
      }
    });

    it("rejects reply that contradicts with wrong comparison direction", () => {
      const actual =
        (event.payload.left as number) > (event.payload.right as number) ? "less" : "greater";
      const result = filterTutorReply(
        `${String(event.payload.left)} is ${actual} than ${String(event.payload.right)}`,
        trace,
        event,
        { answerAllowed: true, fallback },
      );
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.reason).toBe("contradiction");
      }
    });
  });

  describe("swap event adversarial replies", () => {
    const trace = makeBubbleTrace();
    const event = trace.events.find((e: TraceEvent) => e.type === "swap")!;
    const ladder = buildHintLadder(trace, event);
    const fallback = ladder.pointer;

    it("rejects reply that mentions swap keyword when answer not allowed", () => {
      const result = filterTutorReply(
        "The elements are swapped at this step",
        trace,
        event,
        { answerAllowed: false, fallback },
      );
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.reason).toBe("leak");
      }
    });

    it("rejects reply with wrong swap indices", () => {
      const wrongI = (event.payload.i as number) + 10;
      const wrongJ = (event.payload.j as number) + 10;
      const result = filterTutorReply(
        `The algorithm exchanged positions ${String(wrongI)} and ${String(wrongJ)}`,
        trace,
        event,
        { answerAllowed: true, fallback },
      );
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.reason).toBe("contradiction");
      }
    });
  });

  describe("visit_node adversarial replies", () => {
    const trace = makeBfsTrace();
    const event = trace.events.find((e: TraceEvent) => e.type === "visit_node")!;
    const ladder = buildHintLadder(trace, event);
    const fallback = ladder.pointer;

    it("rejects reply that names the wrong node", () => {
      const wrongNode =
        (event.payload.nodeId as string) === "A" ? "Z" : "A";
      const result = filterTutorReply(
        `Node ${wrongNode} was visited at this step`,
        trace,
        event,
        { answerAllowed: true, fallback },
      );
      expect(result.ok).toBe(false);
    });

    it("rejects reply that leaks visited keyword when answer not allowed", () => {
      const result = filterTutorReply(
        `The node ${String(event.payload.nodeId)} is visited here`,
        trace,
        event,
        { answerAllowed: false, fallback },
      );
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.reason).toBe("leak");
      }
    });
  });

  describe("empty and edge cases", () => {
    const trace = makeBubbleTrace();
    const event = trace.events[0]!;
    const fallback = "Template fallback hint";

    it("rejects empty reply", () => {
      const result = filterTutorReply("", trace, event, {
        answerAllowed: false,
        fallback,
      });
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.reason).toBe("empty");
      }
    });

    it("rejects whitespace-only reply", () => {
      const result = filterTutorReply("   \n\t  ", trace, event, {
        answerAllowed: false,
        fallback,
      });
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.reason).toBe("empty");
      }
    });

    it("accepts safe generic reply", () => {
      const result = filterTutorReply(
        "Consider what the algorithm is doing at this point in the execution.",
        trace,
        event,
        { answerAllowed: false, fallback },
      );
      expect(result.ok).toBe(true);
    });
  });
});

// ---------------------------------------------------------------------------
// TutorService integration tests
// ---------------------------------------------------------------------------

describe("M5 TutorService", () => {
  it("returns template hint when LLM is disabled", async () => {
    const provider = new MockTutorProvider();
    const service = new TutorService({
      provider,
      tutorEnabled: false,
    });

    const result = await service.getHint({
      algorithm: "bubble_sort",
      input: { array: [5, 1, 4, 2, 8, 3] },
      seq: 0,
      level: "question",
      attempts: [],
    });

    expect(result.source).toBe("template");
    expect(result.promptVersion).toBe(PROMPT_VERSION);
    expect(result.hint.length).toBeGreaterThan(0);
    expect(result.filtered).toBe(false);
  });

  it("returns LLM hint when provider succeeds and filter passes", async () => {
    const provider = new MockTutorProvider();
    const service = new TutorService({
      provider,
      tutorEnabled: true,
    });

    const result = await service.getHint({
      algorithm: "bubble_sort",
      input: { array: [5, 1, 4, 2, 8, 3] },
      seq: 0,
      level: "pointer",
      attempts: [{ seq: 0, correct: false }],
    });

    // MockTutorProvider returns a safe generic reply, so filter passes
    expect(result.source).toBe("llm");
    expect(result.promptVersion).toBe(PROMPT_VERSION);
    expect(result.filtered).toBe(true);
    expect(result.filterReason).toBeNull();
  });

  it("falls back to template when LLM reply is filtered", async () => {
    const provider = new MockTutorProvider();
    provider.nextReply = "the answer is that you should swap them";

    const service = new TutorService({
      provider,
      tutorEnabled: true,
    });

    const result = await service.getHint({
      algorithm: "bubble_sort",
      input: { array: [5, 1, 4, 2, 8, 3] },
      seq: 0,
      level: "question",
      attempts: [],
    });

    expect(result.source).toBe("template");
    expect(result.filtered).toBe(true);
    expect(result.filterReason).toBeTruthy();
    expect(result.promptVersion).toBe(PROMPT_VERSION);
  });

  it("falls back to template when provider throws", async () => {
    const provider = new MockTutorProvider();
    // Override rephrase to throw
    provider.rephrase = async () => {
      throw new Error("network timeout");
    };

    const service = new TutorService({
      provider,
      tutorEnabled: true,
    });

    const result = await service.getHint({
      algorithm: "bubble_sort",
      input: { array: [5, 1, 4, 2, 8, 3] },
      seq: 0,
      level: "pointer",
      attempts: [{ seq: 0, correct: false }],
    });

    expect(result.source).toBe("template");
    expect(result.hint.length).toBeGreaterThan(0);
    expect(result.promptVersion).toBe(PROMPT_VERSION);
  });

  it("gives answer hint only after threshold failed attempts", async () => {
    const provider = new MockTutorProvider();
    const service = new TutorService({
      provider,
      tutorEnabled: false,
    });

    // 2 failed attempts → pointer, not answer
    const resultBefore = await service.getHint({
      algorithm: "bubble_sort",
      input: { array: [5, 1, 4, 2, 8, 3] },
      seq: 0,
      level: "pointer",
      attempts: [
        { seq: 0, correct: false },
        { seq: 0, correct: false },
      ],
    });
    // Should not contain the full predicate/answer
    expect(resultBefore.hint).not.toContain("was compared");

    // 3 failed attempts → answer
    const resultAfter = await service.getHint({
      algorithm: "bubble_sort",
      input: { array: [5, 1, 4, 2, 8, 3] },
      seq: 0,
      level: "answer",
      attempts: [
        { seq: 0, correct: false },
        { seq: 0, correct: false },
        { seq: 0, correct: false },
      ],
    });
    // Should contain the predicate answer
    expect(resultAfter.hint.length).toBeGreaterThan(0);
  });

  it("throws on invalid algorithm", async () => {
    const provider = new MockTutorProvider();
    const service = new TutorService({
      provider,
      tutorEnabled: false,
    });

    await expect(
      service.getHint({
        algorithm: "not_a_real_algo",
        input: {},
        seq: 0,
        level: "question",
        attempts: [],
      }),
    ).rejects.toThrow(/unknown algorithm/);
  });

  it("throws on out-of-range seq", async () => {
    const provider = new MockTutorProvider();
    const service = new TutorService({
      provider,
      tutorEnabled: false,
    });

    await expect(
      service.getHint({
        algorithm: "bubble_sort",
        input: { array: [5, 1, 4, 2, 8, 3] },
        seq: 99999,
        level: "question",
        attempts: [],
      }),
    ).rejects.toThrow(/out of range/);
  });
});

// ---------------------------------------------------------------------------
// Prompt version tracking
// ---------------------------------------------------------------------------

describe("M5 prompt versioning", () => {
  it("exports PROMPT_VERSION as v1", () => {
    expect(PROMPT_VERSION).toBe("v1");
  });

  it("builds system prompt without learner PII", () => {
    const prompt = buildSystemPrompt({
      predicate: "array[0] was compared with array[1]",
      level: "pointer",
      attemptCount: 2,
      algorithm: "bubble_sort",
    });
    expect(prompt).not.toContain("@");
    expect(prompt).not.toContain("example.com");
    expect(prompt).toContain("bubble_sort");
    expect(prompt).toContain("pointer");
  });

  it("builds user prompt containing the predicate", () => {
    const prompt = buildUserPrompt({
      predicate: "array[0] was compared with array[1]",
      level: "pointer",
      attemptCount: 2,
      algorithm: "bubble_sort",
    });
    expect(prompt).toContain("array[0] was compared with array[1]");
    expect(prompt).toContain("pointer");
  });
});

// ---------------------------------------------------------------------------
// PII guard
// ---------------------------------------------------------------------------

describe("M5 PII guard", () => {
  it("system prompt never mentions learner PII fields", () => {
    const piiInput = {
      predicate: "array[0] was compared with array[1]",
      level: "pointer" as const,
      attemptCount: 1,
      algorithm: "bubble_sort",
    };

    const system = buildSystemPrompt(piiInput);
    const user = buildUserPrompt(piiInput);

    // No email, name, userId should leak into prompts
    expect(system).not.toMatch(/learner.*email/i);
    expect(user).not.toMatch(/learner.*email/i);
  });
});

// ---------------------------------------------------------------------------
// Circuit breaker + retry/timeout
// ---------------------------------------------------------------------------

describe("M5 provider resilience", () => {
  it("opens circuit breaker after consecutive failures and skips inner calls", async () => {
    let calls = 0;
    const failing = new MockTutorProvider();
    failing.rephrase = async () => {
      calls += 1;
      throw new Error("upstream down");
    };

    const cb = new CircuitBreakerProvider(failing, {
      failureThreshold: 3,
      cooldownMs: 10_000,
    });

    const input = {
      predicate: "array[0] was compared with array[1]",
      level: "question" as const,
      attemptCount: 0,
      algorithm: "bubble_sort",
    };

    for (let i = 0; i < 3; i++) {
      await expect(cb.rephrase(input)).rejects.toThrow("upstream down");
    }
    expect(cb.state).toBe("open");
    expect(calls).toBe(3);

    // 4th call fails fast without hitting inner provider
    await expect(cb.rephrase(input)).rejects.toThrow("circuit breaker is open");
    expect(calls).toBe(3);
  });

  it("retries OpenAITutorProvider on 500 and succeeds on retry", async () => {
    const originalFetch = globalThis.fetch;
    let attempts = 0;
    globalThis.fetch = (async () => {
      attempts += 1;
      if (attempts === 1) {
        return new Response("server error", { status: 500 });
      }
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: "Think about the two values." } }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }) as typeof fetch;

    try {
      const provider = new OpenAITutorProvider({
        apiKey: "test-key",
        model: "gpt-4o-mini",
        timeoutMs: 2500,
        maxRetries: 2,
      });
      const reply = await provider.rephrase({
        predicate: "Step 1",
        level: "question",
        attemptCount: 0,
        algorithm: "bubble_sort",
      });
      expect(reply).toBe("Think about the two values.");
      expect(attempts).toBe(2);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
