/**
 * POST /tutor/hint — M5 Socratic tutor route.
 *
 * A1: authenticated, rate-limited, validates algorithm/input/seq server-side,
 * never sends learner PII to the provider, logs promptVersion and source.
 */

import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { getAlgorithm } from "@traceviz/algos";
import { createHash } from "node:crypto";
import type { AppConfig } from "../schemas/env.js";
import { requireAuth } from "../plugins/security.js";
import { AppError } from "../lib/errors.js";
import { errorEnvelopeSchema } from "../schemas/error.js";
import { tutorHintBodySchema, tutorHintResponseSchema } from "../schemas/tutor.js";
import { TutorService } from "../llm/tutor-service.js";
import { CircuitBreakerProvider, createTutorProvider } from "../llm/provider.js";

export interface TutorRouteDeps {
  config: AppConfig;
}

export function registerTutorRoutes(
  app: FastifyInstance,
  deps: TutorRouteDeps,
): void {
  const { config } = deps;
  const typed = app.withTypeProvider<ZodTypeProvider>();

  const rawProvider = createTutorProvider({
    provider: config.llmProvider,
    apiKey: config.llmApiKey,
    model: config.llmModel,
    timeoutMs: config.llmTimeoutMs,
    maxRetries: config.llmMaxRetries,
  });

  const provider = new CircuitBreakerProvider(rawProvider);

  const tutorService = new TutorService({
    provider,
    tutorEnabled: config.tutorEnabled,
  });

  typed.post(
    "/tutor/hint",
    {
      config: {
        rateLimit: {
          max: Math.min(config.rateLimitMax, 30),
          timeWindow: config.rateLimitWindowMs,
          keyGenerator: (request) => request.authUser?.id ?? request.ip,
        },
      },
      schema: {
        body: tutorHintBodySchema,
        response: {
          200: tutorHintResponseSchema,
          401: errorEnvelopeSchema,
          403: errorEnvelopeSchema,
          422: errorEnvelopeSchema,
          429: errorEnvelopeSchema,
        },
      },
    },
    async (request, _reply) => {
      const user = requireAuth(request);

      // Validate algorithm exists
      const algo = getAlgorithm(request.body.algorithm);
      if (!algo) {
        throw new AppError(
          422,
          "VALIDATION_ERROR",
          `Unknown algorithm: ${request.body.algorithm}`,
        );
      }

      // Hash the userId for structured logging — never log PII
      const userIdHash = createHash("sha256")
        .update(user.id)
        .digest("hex")
        .slice(0, 12);

      try {
        const result = await tutorService.getHint({
          algorithm: request.body.algorithm,
          input: request.body.input,
          seq: request.body.seq,
          level: request.body.level,
          attempts: request.body.attempts,
        });

        // Structured log entry — no raw predicate at info level, no learner PII
        request.log.info(
          {
            requestId: request.id,
            userIdHash,
            algorithm: request.body.algorithm,
            seq: request.body.seq,
            promptVersion: result.promptVersion,
            source: result.source,
            filtered: result.filtered,
            filterReason: result.filterReason,
          },
          "tutor hint served",
        );

        return result;
      } catch (err) {
        // Trace validation or seq-out-of-range errors
        const message =
          err instanceof Error ? err.message : "Internal tutor error";

        request.log.warn(
          {
            requestId: request.id,
            userIdHash,
            algorithm: request.body.algorithm,
            seq: request.body.seq,
            error: message,
          },
          "tutor hint failed",
        );

        throw new AppError(422, "VALIDATION_ERROR", message);
      }
    },
  );
}
