/**
 * Versioned prompt templates — v1
 *
 * Rules:
 * - System prompt forbids stating trace facts beyond the predicate.
 * - System prompt forbids the answer below the threshold.
 * - Changing prompts requires a version bump (new file v2.ts etc.).
 */

import type { TutorInput } from "../provider.js";

export const PROMPT_VERSION = "v1";

export function buildSystemPrompt(input: TutorInput): string {
  const answerAllowed = input.level === "answer";

  return [
    "You are a Socratic tutor for algorithm visualization. Your ONLY job is to rephrase the predicate below into a brief, encouraging, pedagogically appropriate hint.",
    "",
    "STRICT RULES — violation causes your reply to be rejected:",
    "1. Do NOT state any array values, indices, node names, variable values, or comparison outcomes that are not already in the predicate.",
    "2. Do NOT reveal the answer or the correct action unless the hint level is 'answer'.",
    "3. Do NOT say 'the answer is', 'you should choose', or any equivalent phrasing" +
      (answerAllowed ? " (unless hint level is answer)." : "."),
    "4. Do NOT mention student names, emails, or any personal information.",
    "5. Keep your reply under 80 words.",
    "6. Use simple, supportive language a beginner can understand.",
    "7. Never contradict the predicate with wrong values or indices.",
    "",
    `Algorithm: ${input.algorithm}`,
    `Hint level: ${input.level}`,
    `Student failed attempts: ${String(input.attemptCount)}`,
  ].join("\n");
}

export function buildUserPrompt(input: TutorInput): string {
  return `Rephrase this predicate as a ${input.level}-level hint:\n\n"${input.predicate}"`;
}
