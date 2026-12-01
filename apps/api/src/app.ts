import { randomUUID } from "node:crypto";
import Fastify, { type FastifyError, type FastifyInstance } from "fastify";
import cookie from "@fastify/cookie";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import {
  serializerCompiler,
  validatorCompiler,
  hasZodFastifySchemaValidationErrors,
} from "fastify-type-provider-zod";
import type { DbConnection } from "./db/client.js";
import { AppError, buildErrorEnvelope } from "./lib/errors.js";
import { registerAuthAndCsrfHooks } from "./plugins/security.js";
import { registerAttemptRoutes } from "./routes/attempts.js";
import { registerAuthRoutes } from "./routes/auth.js";
import { registerClassRoutes } from "./routes/classes.js";
import { registerHealthRoutes } from "./routes/health.js";
import { registerReportRoutes } from "./routes/reports.js";
import { registerStudyRoutes } from "./routes/study.js";
import { registerTutorRoutes } from "./routes/tutor.js";
import { loadConfig, type AppConfig } from "./schemas/env.js";
import { defaultOAuthExchanger, type OAuthExchanger } from "./services/oauth.js";

export interface BuildAppOptions {
  dbConn: DbConnection;
  config?: AppConfig;
  oauthExchanger?: OAuthExchanger;
}

export async function buildApp(
  options: BuildAppOptions,
): Promise<FastifyInstance> {
  const config = options.config ?? loadConfig();
  const oauthExchanger = options.oauthExchanger ?? defaultOAuthExchanger;

  const app = Fastify({
    requestIdHeader: "x-request-id",
    genReqId: (request) => {
      const incoming = request.headers["x-request-id"];
      return typeof incoming === "string" && incoming.length > 0
        ? incoming
        : randomUUID();
    },
    logger:
      config.nodeEnv === "test"
        ? false
        : {
            level: config.logLevel,
          },
  });

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  await app.register(cookie);
  await app.register(helmet, {
    contentSecurityPolicy:
      config.nodeEnv === "test"
        ? false
        : {
            directives: {
              defaultSrc: ["'self'"],
              scriptSrc: ["'self'"],
              styleSrc: ["'self'"],
              imgSrc: ["'self'", "data:"],
              connectSrc: ["'self'", config.appOrigin],
              fontSrc: ["'self'"],
              objectSrc: ["'none'"],
              frameAncestors: ["'none'"],
              baseUri: ["'self'"],
            },
          },
  });
  await app.register(cors, {
    origin: [config.appOrigin],
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "X-CSRF-Token"],
  });
  await app.register(rateLimit, {
    max: config.rateLimitMax,
    timeWindow: config.rateLimitWindowMs,
    errorResponseBuilder: (request, context) => ({
      statusCode: 429,
      ...buildErrorEnvelope(
        "RATE_LIMITED",
        `Rate limit exceeded. Try again in ${String(Math.ceil(context.ttl / 1000))}s`,
        request.id,
      ),
    }),
  });

  app.setErrorHandler((err: FastifyError | Error, request, reply) => {
    if (err instanceof AppError) {
      return reply
        .status(err.statusCode)
        .send(buildErrorEnvelope(err.code, err.message, request.id));
    }

    if (hasZodFastifySchemaValidationErrors(err)) {
      return reply
        .status(422)
        .send(
          buildErrorEnvelope(
            "VALIDATION_ERROR",
            err.message,
            request.id,
          ),
        );
    }

    if ("statusCode" in err && err.statusCode === 429) {
      return reply
        .status(429)
        .send(
          buildErrorEnvelope(
            "RATE_LIMITED",
            err.message || "Rate limit exceeded",
            request.id,
          ),
        );
    }

    if ("statusCode" in err && typeof err.statusCode === "number" && err.statusCode < 500) {
      const code =
        err.statusCode === 400
          ? "BAD_REQUEST"
          : err.statusCode === 401
            ? "UNAUTHORIZED"
            : err.statusCode === 403
              ? "FORBIDDEN"
              : err.statusCode === 404
                ? "NOT_FOUND"
                : "VALIDATION_ERROR";
      return reply
        .status(err.statusCode)
        .send(buildErrorEnvelope(code, err.message, request.id));
    }

    request.log.error(err);
    return reply
      .status(500)
      .send(
        buildErrorEnvelope(
          "INTERNAL_ERROR",
          "Internal server error",
          request.id,
        ),
      );
  });

  registerAuthAndCsrfHooks(app, options.dbConn.db);

  registerHealthRoutes(app, options.dbConn);
  registerAuthRoutes(app, {
    db: options.dbConn.db,
    config,
    oauthExchanger,
  });
  registerClassRoutes(app, { db: options.dbConn.db, config });
  registerAttemptRoutes(app, { db: options.dbConn.db });
  registerReportRoutes(app, { db: options.dbConn.db, config });
  registerStudyRoutes(app, { db: options.dbConn.db, config });
  registerTutorRoutes(app, { config });

  return app;
}
