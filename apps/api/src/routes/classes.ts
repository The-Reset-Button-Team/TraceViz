import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { and, count, desc, eq } from "drizzle-orm";
import type { AppDb } from "../db/client.js";
import { classMembers, classes, users } from "../db/schema.js";
import { generateJoinCode, pseudonymizeLearnerId } from "../lib/crypto.js";
import { AppError } from "../lib/errors.js";
import { requireAuth, requireRole } from "../plugins/security.js";
import {
  classIdParamsSchema,
  classListResponseSchema,
  classResponseSchema,
  createClassBodySchema,
  joinClassBodySchema,
} from "../schemas/classes.js";
import type { AppConfig } from "../schemas/env.js";
import { errorEnvelopeSchema } from "../schemas/error.js";

export function registerClassRoutes(
  app: FastifyInstance,
  deps: { db: AppDb; config: AppConfig },
): void {
  const { db, config } = deps;
  const typed = app.withTypeProvider<ZodTypeProvider>();

  typed.get(
    "/classes",
    {
      schema: {
        response: {
          200: classListResponseSchema,
          401: errorEnvelopeSchema,
        },
      },
    },
    async (request) => {
      const user = requireAuth(request);

      if (user.role === "teacher") {
        const rows = await db
          .select({
            id: classes.id,
            name: classes.name,
            joinCode: classes.joinCode,
            teacherId: classes.teacherId,
            createdAt: classes.createdAt,
            memberCount: count(classMembers.learnerId),
          })
          .from(classes)
          .leftJoin(classMembers, eq(classes.id, classMembers.classId))
          .where(eq(classes.teacherId, user.id))
          .groupBy(classes.id)
          .orderBy(desc(classes.createdAt));

        return {
          classes: rows.map((r) => ({
            id: r.id,
            name: r.name,
            joinCode: r.joinCode,
            teacherId: r.teacherId,
            memberCount: Number(r.memberCount),
            createdAt: r.createdAt.toISOString(),
          })),
        };
      }

      const joined = await db
        .select({
          id: classes.id,
          name: classes.name,
          joinCode: classes.joinCode,
          teacherId: classes.teacherId,
          createdAt: classes.createdAt,
        })
        .from(classMembers)
        .innerJoin(classes, eq(classMembers.classId, classes.id))
        .where(eq(classMembers.learnerId, user.id))
        .orderBy(desc(classes.createdAt));

      const summaries = await Promise.all(
        joined.map(async (c) => {
          const [cnt] = await db
            .select({ memberCount: count(classMembers.learnerId) })
            .from(classMembers)
            .where(eq(classMembers.classId, c.id));
          return {
            id: c.id,
            name: c.name,
            joinCode: c.joinCode,
            teacherId: c.teacherId,
            memberCount: Number(cnt?.memberCount ?? 0),
            createdAt: c.createdAt.toISOString(),
          };
        }),
      );

      return { classes: summaries };
    },
  );

  typed.post(
    "/classes",
    {
      schema: {
        body: createClassBodySchema,
        response: {
          201: classResponseSchema,
          401: errorEnvelopeSchema,
          403: errorEnvelopeSchema,
          422: errorEnvelopeSchema,
        },
      },
    },
    async (request, reply) => {
      const teacher = requireRole(request, "teacher");
      const joinCode = generateJoinCode();

      const [created] = await db
        .insert(classes)
        .values({
          teacherId: teacher.id,
          name: request.body.name,
          joinCode,
        })
        .returning();

      if (!created) {
        throw new AppError(500, "INTERNAL_ERROR", "Could not create class");
      }

      return reply.status(201).send({
        class: {
          id: created.id,
          name: created.name,
          joinCode: created.joinCode,
          teacherId: created.teacherId,
          memberCount: 0,
          createdAt: created.createdAt.toISOString(),
          members: [],
        },
      });
    },
  );

  typed.post(
    "/classes/join",
    {
      schema: {
        body: joinClassBodySchema,
        response: {
          200: classResponseSchema,
          401: errorEnvelopeSchema,
          404: errorEnvelopeSchema,
          422: errorEnvelopeSchema,
        },
      },
    },
    async (request) => {
      const user = requireAuth(request);
      const code = request.body.joinCode.toUpperCase();

      const [cls] = await db
        .select()
        .from(classes)
        .where(eq(classes.joinCode, code));

      if (!cls) {
        throw new AppError(404, "NOT_FOUND", "Class join code not found");
      }

      await db
        .insert(classMembers)
        .values({
          classId: cls.id,
          learnerId: user.id,
        })
        .onConflictDoNothing();

      const [cnt] = await db
        .select({ memberCount: count(classMembers.learnerId) })
        .from(classMembers)
        .where(eq(classMembers.classId, cls.id));

      return {
        class: {
          id: cls.id,
          name: cls.name,
          joinCode: cls.joinCode,
          teacherId: cls.teacherId,
          memberCount: Number(cnt?.memberCount ?? 0),
          createdAt: cls.createdAt.toISOString(),
        },
      };
    },
  );

  typed.get(
    "/classes/:id",
    {
      schema: {
        params: classIdParamsSchema,
        response: {
          200: classResponseSchema,
          401: errorEnvelopeSchema,
          403: errorEnvelopeSchema,
          404: errorEnvelopeSchema,
          422: errorEnvelopeSchema,
        },
      },
    },
    async (request) => {
      const user = requireAuth(request);
      const { id } = request.params;

      const [cls] = await db.select().from(classes).where(eq(classes.id, id));
      if (!cls) {
        throw new AppError(404, "NOT_FOUND", "Class not found");
      }

      const isOwner = user.role === "teacher" && cls.teacherId === user.id;
      if (!isOwner) {
        const [membership] = await db
          .select()
          .from(classMembers)
          .where(
            and(
              eq(classMembers.classId, cls.id),
              eq(classMembers.learnerId, user.id),
            ),
          );
        if (!membership) {
          throw new AppError(403, "FORBIDDEN", "Not a member of this class");
        }
      }

      const memberRows = await db
        .select({
          learnerId: classMembers.learnerId,
          email: users.email,
          joinedAt: classMembers.joinedAt,
        })
        .from(classMembers)
        .innerJoin(users, eq(classMembers.learnerId, users.id))
        .where(eq(classMembers.classId, cls.id));

      return {
        class: {
          id: cls.id,
          name: cls.name,
          joinCode: cls.joinCode,
          teacherId: cls.teacherId,
          memberCount: memberRows.length,
          createdAt: cls.createdAt.toISOString(),
          members: isOwner
            ? memberRows.map((m) => ({
                learnerId: m.learnerId,
                learnerRef: pseudonymizeLearnerId(
                  m.learnerId,
                  config.sessionSecret,
                ),
                email: m.email,
                joinedAt: m.joinedAt.toISOString(),
              }))
            : undefined,
        },
      };
    },
  );
}
