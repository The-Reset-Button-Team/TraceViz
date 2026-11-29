import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import type { DbConnection } from "../db/client.js";
import { errorEnvelopeSchema } from "../schemas/error.js";

export function registerHealthRoutes(
  app: FastifyInstance,
  dbConn: DbConnection,
): void {
  const typed = app.withTypeProvider<ZodTypeProvider>();

  typed.get(
    "/healthz",
    {
      schema: {
        response: {
          200: z.object({ status: z.literal("ok") }),
        },
      },
    },
    async () => ({ status: "ok" as const }),
  );

  typed.get(
    "/readyz",
    {
      schema: {
        response: {
          200: z.object({ status: z.literal("ready") }),
          503: errorEnvelopeSchema,
        },
      },
    },
    async (request, reply) => {
      try {
        await dbConn.ping();
        return { status: "ready" as const };
      } catch {
        return reply.status(503).send({
          error: {
            code: "INTERNAL_ERROR",
            message: "Database not ready",
            requestId: request.id,
          },
        });
      }
    },
  );
}
