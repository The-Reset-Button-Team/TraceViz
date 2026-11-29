import { Readable } from "node:stream";
import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { asc, eq, sql } from "drizzle-orm";
import type { AppDb } from "../db/client.js";
import { attemptEvents, classes, users } from "../db/schema.js";
import { pseudonymizeLearnerId } from "../lib/crypto.js";
import { AppError } from "../lib/errors.js";
import { requireRole } from "../plugins/security.js";
import { classIdParamsSchema } from "../schemas/classes.js";
import type { AppConfig } from "../schemas/env.js";
import { errorEnvelopeSchema } from "../schemas/error.js";
import {
  classReportResponseSchema,
  type MisconceptionRow,
} from "../schemas/reports.js";

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

async function queryClassReport(
  db: AppDb,
  classId: string,
  teacherId: string,
  sessionSecret: string,
): Promise<{ className: string; rows: MisconceptionRow[] }> {
  const [cls] = await db
    .select()
    .from(classes)
    .where(eq(classes.id, classId));

  if (!cls) {
    throw new AppError(404, "NOT_FOUND", "Class not found");
  }
  if (cls.teacherId !== teacherId) {
    throw new AppError(403, "FORBIDDEN", "You do not own this class");
  }

  const aggregated = await db
    .select({
      learnerId: attemptEvents.learnerId,
      learnerEmail: users.email,
      algorithm: attemptEvents.algorithm,
      eventType: attemptEvents.eventType,
      seq: attemptEvents.seq,
      attempts: sql<number>`count(*)::int`,
      mispredictions: sql<number>`sum(case when ${attemptEvents.correct} = false then 1 else 0 end)::int`,
    })
    .from(attemptEvents)
    .innerJoin(users, eq(attemptEvents.learnerId, users.id))
    .where(eq(attemptEvents.classId, classId))
    .groupBy(
      attemptEvents.learnerId,
      users.email,
      attemptEvents.algorithm,
      attemptEvents.eventType,
      attemptEvents.seq,
    )
    .orderBy(
      asc(users.email),
      asc(attemptEvents.algorithm),
      asc(attemptEvents.seq),
      asc(attemptEvents.eventType),
    );

  const rows: MisconceptionRow[] = aggregated.map((r) => {
    const attempts = Number(r.attempts);
    const mispredictions = Number(r.mispredictions);
    const accuracy =
      attempts > 0 ? Number(((attempts - mispredictions) / attempts).toFixed(4)) : 0;
    return {
      learnerRef: pseudonymizeLearnerId(r.learnerId, sessionSecret),
      learnerEmail: r.learnerEmail,
      algorithm: r.algorithm,
      eventType: r.eventType,
      seq: r.seq,
      attempts,
      mispredictions,
      accuracy,
    };
  });

  return { className: cls.name, rows };
}

export function registerReportRoutes(
  app: FastifyInstance,
  deps: { db: AppDb; config: AppConfig },
): void {
  const { db, config } = deps;
  const typed = app.withTypeProvider<ZodTypeProvider>();

  typed.get(
    "/classes/:id/report",
    {
      schema: {
        params: classIdParamsSchema,
        response: {
          200: classReportResponseSchema,
          401: errorEnvelopeSchema,
          403: errorEnvelopeSchema,
          404: errorEnvelopeSchema,
          422: errorEnvelopeSchema,
        },
      },
    },
    async (request) => {
      const teacher = requireRole(request, "teacher");
      const { id } = request.params;
      const { className, rows } = await queryClassReport(
        db,
        id,
        teacher.id,
        config.sessionSecret,
      );

      return {
        classId: id,
        className,
        rows,
      };
    },
  );

  typed.get(
    "/classes/:id/report.csv",
    {
      schema: {
        params: classIdParamsSchema,
      },
    },
    async (request, reply) => {
      const teacher = requireRole(request, "teacher");
      const { id } = request.params;
      const { rows } = await queryClassReport(
        db,
        id,
        teacher.id,
        config.sessionSecret,
      );

      const header =
        "learner_ref,learner_email,algorithm,event_type,seq,attempts,mispredictions,accuracy\n";

      async function* csvLines(): AsyncGenerator<string> {
        yield header;
        for (const r of rows) {
          yield [
            escapeCsvCell(r.learnerRef),
            escapeCsvCell(r.learnerEmail ?? ""),
            escapeCsvCell(r.algorithm),
            escapeCsvCell(r.eventType),
            escapeCsvCell(r.seq),
            escapeCsvCell(r.attempts),
            escapeCsvCell(r.mispredictions),
            escapeCsvCell(r.accuracy),
          ].join(",") + "\n";
        }
      }

      reply
        .header("Content-Type", "text/csv; charset=utf-8")
        .header(
          "Content-Disposition",
          `attachment; filename="class-${id}-report.csv"`,
        );

      return reply.send(Readable.from(csvLines()));
    },
  );
}
