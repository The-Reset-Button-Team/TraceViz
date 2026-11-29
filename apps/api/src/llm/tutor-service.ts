/**
 * TutorService — the core orchestration layer for M5.
 *
 * Flow:
 * 1. Regenerate and validate the trace server-side (never trust client hash).
 * 2. Build a template hint via renderPredicate / buildHintLadder / hintForAttempt.
 * 3. If LLM is enabled, call the provider to rephrase the template predicate.
 * 4. Run filterTutorReply on the LLM reply; fall back to template on any rejection.
 * 5. Return result with source, promptVersion, filtered flag, and filterReason.
 */

import {
  buildHintLadder,
  filterTutorReply,
  hintForAttempt,
  renderPredicate,
  requireValidTrace,
} from "@traceviz/core";
import type { HintLevel, TutorFilterResult } from "@traceviz/core";
import { requireAlgorithm } from "@traceviz/algos";

import type { TutorProvider } from "./provider.js";
import { PROMPT_VERSION } from "./prompts/v1.js";

export interface TutorHintRequest {
  algorithm: string;
  input: unknown;
  seq: number;
  level: HintLevel;
  attempts: Array<{ seq: number; correct: boolean }>;
}

export interface TutorHintResult {
  hint: string;
  source: "template" | "llm";
  promptVersion: string;
  filtered: boolean;
  filterReason: string | null;
}

export interface TutorServiceDeps {
  provider: TutorProvider;
  tutorEnabled: boolean;
}

const ANSWER_THRESHOLD = 3;

export class TutorService {
  private readonly provider: TutorProvider;
  private readonly tutorEnabled: boolean;

  constructor(deps: TutorServiceDeps) {
    this.provider = deps.provider;
    this.tutorEnabled = deps.tutorEnabled;
  }

  async getHint(request: TutorHintRequest): Promise<TutorHintResult> {
    // 1. Regenerate and validate trace server-side
    const algo = requireAlgorithm(request.algorithm);
    const trace = algo.generate(request.input);
    const validated = requireValidTrace(trace, algo.invariants);

    // Verify seq is in range
    const event = validated.trace.events[request.seq];
    if (event === undefined) {
      throw new Error(
        `seq ${String(request.seq)} out of range [0, ${String(validated.trace.events.length)})`,
      );
    }

    // 2. Count failed attempts for this seq
    const failedAttempts = request.attempts.filter(
      (a) => a.seq === request.seq && !a.correct,
    ).length;

    // 3. Build template hint
    const ladder = buildHintLadder(validated.trace, event);
    const templateHint = hintForAttempt(ladder, failedAttempts, ANSWER_THRESHOLD);
    const predicate = renderPredicate(validated.trace, event);

    // Determine effective level based on attempt count
    const answerAllowed = failedAttempts >= ANSWER_THRESHOLD;

    // 4. If LLM is disabled, return template only
    if (!this.tutorEnabled) {
      return {
        hint: templateHint.text,
        source: "template",
        promptVersion: PROMPT_VERSION,
        filtered: false,
        filterReason: null,
      };
    }

    // 5. Call the provider for a rephrase
    let llmReply: string;
    try {
      llmReply = await this.provider.rephrase({
        predicate,
        level: templateHint.level,
        attemptCount: failedAttempts,
        algorithm: request.algorithm,
      });
    } catch {
      // Provider failure — fall back to template
      return {
        hint: templateHint.text,
        source: "template",
        promptVersion: PROMPT_VERSION,
        filtered: false,
        filterReason: null,
      };
    }

    // 6. Filter the LLM reply
    const filterResult: TutorFilterResult = filterTutorReply(
      llmReply,
      validated.trace,
      event,
      {
        answerAllowed,
        fallback: templateHint.text,
      },
    );

    if (filterResult.ok) {
      return {
        hint: filterResult.reply,
        source: "llm",
        promptVersion: PROMPT_VERSION,
        filtered: true,
        filterReason: null,
      };
    }

    // Filtered out — return template fallback
    return {
      hint: filterResult.fallback,
      source: "template",
      promptVersion: PROMPT_VERSION,
      filtered: true,
      filterReason: filterResult.reason,
    };
  }
}
