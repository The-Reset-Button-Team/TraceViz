import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import type { AppDb } from "../db/client.js";
import {
  attemptEvents,
  classMembers,
  classes,
  studyAssignments,
  studyConsents,
  studyEvents,
  users,
} from "../db/schema.js";
import { AppError } from "../lib/errors.js";
import { requireAuth, requireRole } from "../plugins/security.js";
import type { AppConfig } from "../schemas/env.js";
import { errorEnvelopeSchema } from "../schemas/error.js";
import {
  consentBodySchema,
  consentResponseSchema,
  deleteMeResponseSchema,
  meExportResponseSchema,
  studyAssignmentResponseSchema,
  studyEventBodySchema,
  studyEventResponseSchema,
  studyExportResponseSchema,
  studyStatusResponseSchema,
  studyTestBodySchema,
  studyTestResponseSchema,
} from "../schemas/study.js";
import { armForSlot, nextSlotIndex } from "../services/study.js";

type StudyAssignmentRow = typeof studyAssignments.$inferSelect;

function assignmentDto(row: StudyAssignmentRow) {
  return {
    studyId: row.studyId,
    arm: row.arm as "text" | "passive" | "predict_bughunt",
    assignedAt: row.assignedAt.toISOString(),
    preTestAt: row.preTestAt?.toISOString() ?? null,
    postTestAt: row.postTestAt?.toISOString() ?? null,
    delayedDueAt: row.delayedDueAt.toISOString(),
    completedAt: row.completedAt?.toISOString() ?? null,
  };
}

function csvCell(value: unknown): string {
  const raw =
    typeof value === "string"
      ? value
      : value === null || value === undefined
        ? ""
        : JSON.stringify(value);
  return `"${raw.replace(/"/g, '""')}"`;
}

function toCsv(
  rows: Array<{
    studyId: string;
    arm: string;
    assignedAt: Date;
    eventId: string | null;
    type: string | null;
    payload: unknown;
    createdAt: Date | null;
  }>,
): string {
  const header = [
    "study_id",
    "arm",
    "assigned_at",
    "event_id",
    "type",
    "payload",
    "created_at",
  ];
  const body = rows.map((row) =>
    [
      row.studyId,
      row.arm,
      row.assignedAt.toISOString(),
      row.eventId ?? "",
      row.type ?? "",
      row.payload ?? "",
      row.createdAt?.toISOString() ?? "",
    ]
      .map(csvCell)
      .join(","),
  );
  return [header.join(","), ...body].join("\n");
}

export function registerStudyRoutes(
  app: FastifyInstance,
  deps: { db: AppDb; config: AppConfig },
): void {
  const { db, config } = deps;
  const typed = app.withTypeProvider<ZodTypeProvider>();

  function requireStudyMode(): void {
    if (!config.studyMode) {
      throw new AppError(404, "STUDY_DISABLED", "Study mode is disabled");
    }
  }

  async function loadAssignment(
    userId: string,
  ): Promise<StudyAssignmentRow | undefined> {
    const [assignment] = await db
      .select()
      .from(studyAssignments)
      .where(eq(studyAssignments.userId, userId));
    return assignment;
  }

  typed.get(
    "/study/status",
    {
      schema: {
        response: {
          200: studyStatusResponseSchema,
          401: errorEnvelopeSchema,
        },
      },
    },
    async (request) => {
      const user = requireAuth(request);
      const [consent] = await db
        .select()
        .from(studyConsents)
        .where(eq(studyConsents.userId, user.id));
      const assignment = await loadAssignment(user.id);
      return {
        enabled: config.studyMode,
        consented: Boolean(consent && consent.revokedAt === null),
        assigned: Boolean(assignment),
      };
    },
  );

  typed.post(
    "/study/consent",
    {
      schema: {
        body: consentBodySchema,
        response: {
          200: consentResponseSchema,
          401: errorEnvelopeSchema,
          404: errorEnvelopeSchema,
          422: errorEnvelopeSchema,
        },
      },
    },
    async (request) => {
      requireStudyMode();
      const user = requireAuth(request);
      const { version, granted } = request.body;
      const now = new Date();

      await db
        .insert(studyConsents)
        .values({
          userId: user.id,
          version,
          grantedAt: now,
          revokedAt: granted ? null : now,
        })
        .onConflictDoUpdate({
          target: studyConsents.userId,
          set: {
            version,
            grantedAt: granted ? now : sql`${studyConsents.grantedAt}`,
            revokedAt: granted ? null : now,
          },
        });

      const [consent] = await db
        .select()
        .from(studyConsents)
        .where(eq(studyConsents.userId, user.id));
      if (!consent) {
        throw new AppError(
          500,
          "INTERNAL_ERROR",
          "Could not record study consent",
        );
      }

      return {
        consented: consent.revokedAt === null,
        version: consent.version,
        grantedAt: consent.grantedAt.toISOString(),
        revokedAt: consent.revokedAt?.toISOString() ?? null,
      };
    },
  );

  typed.get(
    "/study/assignment",
    {
      schema: {
        response: {
          200: studyAssignmentResponseSchema,
          401: errorEnvelopeSchema,
          404: errorEnvelopeSchema,
          409: errorEnvelopeSchema,
        },
      },
    },
    async (request) => {
      requireStudyMode();
      const user = requireAuth(request);

      const [consent] = await db
        .select()
        .from(studyConsents)
        .where(eq(studyConsents.userId, user.id));
      if (!consent || consent.revokedAt !== null) {
        throw new AppError(
          409,
          "CONSENT_REQUIRED",
          "Study consent is required before assignment",
        );
      }

      let assignment = await loadAssignment(user.id);
      if (!assignment) {
        const slotIndex = await nextSlotIndex(db);
        const arm = armForSlot(config.studySalt, slotIndex);
        const now = new Date();
        const delayedDueAt = new Date(
          now.getTime() + config.studyDelayedDays * 24 * 60 * 60 * 1000,
        );

        await db
          .insert(studyAssignments)
          .values({
            userId: user.id,
            arm,
            assignedAt: now,
            delayedDueAt,
          })
          .onConflictDoNothing();

        assignment = await loadAssignment(user.id);
        if (assignment) {
          const existing = await db
            .select({ id: studyEvents.id })
            .from(studyEvents)
            .where(
              and(
                eq(studyEvents.studyId, assignment.studyId),
                eq(studyEvents.type, "assignment"),
              ),
            );
          if (existing.length === 0) {
            await db.insert(studyEvents).values([
              {
                studyId: assignment.studyId,
                type: "consent",
                payload: { version: consent.version },
              },
              {
                studyId: assignment.studyId,
                type: "assignment",
                payload: { arm: assignment.arm },
              },
            ]);
          }
        }
      }

      if (!assignment) {
        throw new AppError(
          500,
          "INTERNAL_ERROR",
          "Could not assign study arm",
        );
      }

      return { assignment: assignmentDto(assignment) };
    },
  );

  typed.post(
    "/study/test",
    {
      schema: {
        body: studyTestBodySchema,
        response: {
          200: studyTestResponseSchema,
          401: errorEnvelopeSchema,
          404: errorEnvelopeSchema,
          409: errorEnvelopeSchema,
          422: errorEnvelopeSchema,
        },
      },
    },
    async (request) => {
      requireStudyMode();
      const user = requireAuth(request);
      const { phase, answers } = request.body;

      const assignment = await loadAssignment(user.id);
      if (!assignment) {
        throw new AppError(
          409,
          "STUDY_SEQUENCE",
          "Study assignment required before tests",
        );
      }

      const now = new Date();
      if (phase === "pre") {
        if (assignment.preTestAt) {
          throw new AppError(
            409,
            "STUDY_SEQUENCE",
            "Pre-test already recorded",
          );
        }
        await db
          .update(studyAssignments)
          .set({ preTestAt: now })
          .where(eq(studyAssignments.userId, user.id));
      } else if (phase === "post") {
        if (!assignment.preTestAt) {
          throw new AppError(
            409,
            "STUDY_SEQUENCE",
            "Pre-test must be completed before the post-test",
          );
        }
        if (assignment.postTestAt) {
          throw new AppError(
            409,
            "STUDY_SEQUENCE",
            "Post-test already recorded",
          );
        }
        await db
          .update(studyAssignments)
          .set({ postTestAt: now, completedAt: now })
          .where(eq(studyAssignments.userId, user.id));
      } else {
        if (!assignment.postTestAt) {
          throw new AppError(
            409,
            "STUDY_SEQUENCE",
            "Post-test must be completed before the delayed test",
          );
        }
        if (now.getTime() < assignment.delayedDueAt.getTime()) {
          throw new AppError(
            409,
            "STUDY_SEQUENCE",
            "Delayed test is not due yet",
          );
        }
        const [existing] = await db
          .select({ id: studyEvents.id })
          .from(studyEvents)
          .where(
            and(
              eq(studyEvents.studyId, assignment.studyId),
              eq(studyEvents.type, "delayed_test"),
            ),
          );
        if (existing) {
          throw new AppError(
            409,
            "STUDY_SEQUENCE",
            "Delayed test already recorded",
          );
        }
      }

      await db.insert(studyEvents).values({
        studyId: assignment.studyId,
        type: `${phase}_test`,
        payload: { answers },
      });

      return { phase, recordedAt: now.toISOString() };
    },
  );

  typed.post(
    "/study/events",
    {
      schema: {
        body: studyEventBodySchema,
        response: {
          201: studyEventResponseSchema,
          401: errorEnvelopeSchema,
          404: errorEnvelopeSchema,
          409: errorEnvelopeSchema,
          422: errorEnvelopeSchema,
        },
      },
    },
    async (request, reply) => {
      requireStudyMode();
      const user = requireAuth(request);
      const assignment = await loadAssignment(user.id);
      if (!assignment) {
        throw new AppError(
          409,
          "STUDY_SEQUENCE",
          "Study assignment required before recording events",
        );
      }

      const [row] = await db
        .insert(studyEvents)
        .values({
          studyId: assignment.studyId,
          type: request.body.type,
          payload: request.body.payload,
        })
        .returning({ id: studyEvents.id, createdAt: studyEvents.createdAt });
      if (!row) {
        throw new AppError(
          500,
          "INTERNAL_ERROR",
          "Could not record study event",
        );
      }

      return reply.status(201).send({
        id: row.id,
        recordedAt: row.createdAt.toISOString(),
      });
    },
  );

  async function exportRows(): Promise<
    Array<{
      studyId: string;
      arm: string;
      assignedAt: Date;
      eventId: string | null;
      type: string | null;
      payload: unknown;
      createdAt: Date | null;
    }>
  > {
    const rows = await db
      .select({
        studyId: studyAssignments.studyId,
        arm: studyAssignments.arm,
        assignedAt: studyAssignments.assignedAt,
        eventId: studyEvents.id,
        type: studyEvents.type,
        payload: studyEvents.payload,
        createdAt: studyEvents.createdAt,
      })
      .from(studyAssignments)
      .leftJoin(
        studyEvents,
        eq(studyAssignments.studyId, studyEvents.studyId),
      )
      .orderBy(asc(studyAssignments.assignedAt), asc(studyEvents.createdAt));
    return rows;
  }

  typed.get(
    "/study/export",
    {
      schema: {
        response: {
          200: studyExportResponseSchema,
          401: errorEnvelopeSchema,
          403: errorEnvelopeSchema,
          404: errorEnvelopeSchema,
        },
      },
    },
    async (request) => {
      requireStudyMode();
      requireRole(request, "teacher");
      const rows = await exportRows();
      return {
        rows: rows.map((row) => ({
          studyId: row.studyId,
          arm: row.arm as "text" | "passive" | "predict_bughunt",
          assignedAt: row.assignedAt.toISOString(),
          eventId: row.eventId,
          type: row.type,
          payload: row.payload,
          createdAt: row.createdAt?.toISOString() ?? null,
        })),
      };
    },
  );

  typed.get("/study/export.csv", async (request, reply) => {
    requireStudyMode();
    requireRole(request, "teacher");
    const rows = await exportRows();
    return reply
      .type("text/csv; charset=utf-8")
      .header("content-disposition", 'attachment; filename="study-export.csv"')
      .send(toCsv(rows));
  });

  typed.get(
    "/me/export",
    {
      schema: {
        response: {
          200: meExportResponseSchema,
          401: errorEnvelopeSchema,
        },
      },
    },
    async (request) => {
      const user = requireAuth(request);

      const [consent] = await db
        .select()
        .from(studyConsents)
        .where(eq(studyConsents.userId, user.id));
      const assignment = await loadAssignment(user.id);

      const membershipRows = await db
        .select({
          id: classes.id,
          name: classes.name,
          joinCode: classes.joinCode,
          teacherId: classes.teacherId,
          createdAt: classes.createdAt,
        })
        .from(classMembers)
        .innerJoin(classes, eq(classMembers.classId, classes.id))
        .where(eq(classMembers.learnerId, user.id));

      const ownedRows =
        user.role === "teacher"
          ? await db
              .select({
                id: classes.id,
                name: classes.name,
                joinCode: classes.joinCode,
                teacherId: classes.teacherId,
                createdAt: classes.createdAt,
              })
              .from(classes)
              .where(eq(classes.teacherId, user.id))
          : [];

      const attempts = await db
        .select()
        .from(attemptEvents)
        .where(eq(attemptEvents.learnerId, user.id))
        .orderBy(desc(attemptEvents.createdAt));

      const events = assignment
        ? await db
            .select()
            .from(studyEvents)
            .where(eq(studyEvents.studyId, assignment.studyId))
            .orderBy(asc(studyEvents.createdAt))
        : [];

      return {
        user: {
          id: user.id,
          email: user.email,
          role: user.role,
          createdAt: user.createdAt,
        },
        classes: [
          ...ownedRows.map((row) => ({
            id: row.id,
            name: row.name,
            joinCode: row.joinCode,
            teacherId: row.teacherId,
            relation: "owner" as const,
            createdAt: row.createdAt.toISOString(),
          })),
          ...membershipRows.map((row) => ({
            id: row.id,
            name: row.name,
            joinCode: row.joinCode,
            teacherId: row.teacherId,
            relation: "member" as const,
            createdAt: row.createdAt.toISOString(),
          })),
        ],
        attempts: attempts.map((row) => ({
          id: row.id,
          classId: row.classId,
          algorithm: row.algorithm,
          traceHash: row.traceHash,
          mode: row.mode,
          seq: row.seq,
          eventType: row.eventType,
          chosen: row.chosen,
          correct: row.correct,
          latencyMs: row.latencyMs,
          createdAt: row.createdAt.toISOString(),
        })),
        consent: consent
          ? {
              version: consent.version,
              grantedAt: consent.grantedAt.toISOString(),
              revokedAt: consent.revokedAt?.toISOString() ?? null,
            }
          : null,
        assignment: assignment ? assignmentDto(assignment) : null,
        studyEvents: events.map((row) => ({
          type: row.type,
          payload: row.payload,
          createdAt: row.createdAt.toISOString(),
        })),
      };
    },
  );

  typed.delete(
    "/me",
    {
      schema: {
        response: {
          200: deleteMeResponseSchema,
          401: errorEnvelopeSchema,
          403: errorEnvelopeSchema,
        },
      },
    },
    async (request) => {
      const user = requireAuth(request);
      // Teacher-owned classes cascade with the account; document this in
      // docs/m4-m7-plan.md (delete policy: classes are removed, learners keep
      // their own attempts because attempt rows reference the learner too).
      await db.delete(users).where(eq(users.id, user.id));
      return { deleted: true as const };
    },
  );
}
