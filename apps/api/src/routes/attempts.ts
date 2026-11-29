import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { and, desc, eq, gte, inArray } from "drizzle-orm";
import { getAlgorithm } from "@traceviz/algos";
import type { AppDb } from "../db/client.js";
import { attemptEvents, classMembers } from "../db/schema.js";
import { AppError } from "../lib/errors.js";
import { requireAuth } from "../plugins/security.js";
import {
  batchAttemptsBodySchema,
  batchAttemptsResponseSchema,
  listAttemptsQuerySchema,
  listAttemptsResponseSchema,
  type AttemptMode,
} from "../schemas/attempts.js";
import { errorEnvelopeSchema } from "../schemas/error.js";

export function registerAttemptRoutes(
  app: FastifyInstance,
  deps: { db: AppDb },
): void {
  const { db } = deps;
  const typed = app.withTypeProvider<ZodTypeProvider>();

  typed.post(
    "/attempts",
    {
      schema: {
        body: batchAttemptsBodySchema,
        response: {
          200: batchAttemptsResponseSchema,
          401: errorEnvelopeSchema,
          403: errorEnvelopeSchema,
          422: errorEnvelopeSchema,
        },
      },
    },
    async (request) => {
      const user = requireAuth(request);
      const { attempts } = request.body;

      const classIds = new Set<string>();
      for (const item of attempts) {
        if (!getAlgorithm(item.algorithm)) {
          throw new AppError(
            422,
            "VALIDATION_ERROR",
            `Unknown algorithm: ${item.algorithm}`,
          );
        }
        if (item.seq < 0 || item.seq >= item.traceEventCount) {
          throw new AppError(
            422,
            "VALIDATION_ERROR",
            `seq ${String(item.seq)} out of trace range [0, ${String(item.traceEventCount)})`,
          );
        }
        if (item.classId) {
          classIds.add(item.classId);
        }
      }

      if (classIds.size > 0) {
        const ids = [...classIds];
        const memberships = await db
          .select({ classId: classMembers.classId })
          .from(classMembers)
          .where(
            and(
              eq(classMembers.learnerId, user.id),
              inArray(classMembers.classId, ids),
            ),
          );
        const joinedSet = new Set(memberships.map((m) => m.classId));
        for (const cid of ids) {
          if (!joinedSet.has(cid)) {
            throw new AppError(
              403,
              "FORBIDDEN",
              "Learner is not a member of the target class",
            );
          }
        }
      }

      const values = attempts.map((item) => ({
        learnerId: user.id,
        classId: item.classId ?? null,
        algorithm: item.algorithm,
        traceHash: item.traceHash,
        mode: item.mode,
        seq: item.seq,
        eventType: item.eventType,
        chosen: item.chosen ?? null,
        correct: item.correct,
        latencyMs: item.latencyMs,
        clientAttemptId: item.clientAttemptId,
      }));

      const inserted = await db
        .insert(attemptEvents)
        .values(values)
        .onConflictDoNothing({
          target: [attemptEvents.learnerId, attemptEvents.clientAttemptId],
        })
        .returning({ id: attemptEvents.id });

      return {
        accepted: inserted.length,
        duplicates: attempts.length - inserted.length,
      };
    },
  );

  typed.get(
    "/me/attempts",
    {
      schema: {
        querystring: listAttemptsQuerySchema,
        response: {
          200: listAttemptsResponseSchema,
          401: errorEnvelopeSchema,
          422: errorEnvelopeSchema,
        },
      },
    },
    async (request) => {
      const user = requireAuth(request);
      const { algorithm, since } = request.query;

      const conditions = [eq(attemptEvents.learnerId, user.id)];
      if (algorithm) {
        conditions.push(eq(attemptEvents.algorithm, algorithm));
      }
      if (since) {
        conditions.push(gte(attemptEvents.createdAt, new Date(since)));
      }

      const rows = await db
        .select()
        .from(attemptEvents)
        .where(and(...conditions))
        .orderBy(desc(attemptEvents.createdAt))
        .limit(200);

      return {
        attempts: rows.map((r) => ({
          id: r.id,
          classId: r.classId,
          algorithm: r.algorithm,
          traceHash: r.traceHash,
          mode: r.mode as AttemptMode,
          seq: r.seq,
          eventType: r.eventType,
          chosen: r.chosen,
          correct: r.correct,
          latencyMs: r.latencyMs,
          clientAttemptId: r.clientAttemptId,
          createdAt: r.createdAt.toISOString(),
        })),
      };
    },
  );
}
