import type { FastifyInstance, FastifyReply } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import type { AppDb } from "../db/client.js";
import { oauthAccounts, sessions, users } from "../db/schema.js";
import {
  generateCsrfToken,
  generateOAuthState,
  generatePkceVerifier,
  generateSessionId,
  hashPassword,
  pkceChallenge,
  signPayload,
  verifyPassword,
  verifySignedPayload,
} from "../lib/crypto.js";
import { AppError } from "../lib/errors.js";
import {
  CSRF_COOKIE_NAME,
  OAUTH_TX_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  SESSION_TTL_MS,
  requireAuth,
} from "../plugins/security.js";
import {
  authResponseSchema,
  csrfResponseSchema,
  loginBodySchema,
  oauthCallbackQuerySchema,
  oauthProviderSchema,
  registerBodySchema,
  type Role,
  type UserDto,
} from "../schemas/auth.js";
import type { AppConfig } from "../schemas/env.js";
import { errorEnvelopeSchema } from "../schemas/error.js";
import {
  buildOAuthAuthorizeUrl,
  type OAuthExchanger,
} from "../services/oauth.js";

function setSessionCookie(
  reply: FastifyReply,
  sid: string,
  config: AppConfig,
): void {
  reply.setCookie(SESSION_COOKIE_NAME, sid, {
    httpOnly: true,
    sameSite: "lax",
    secure: config.cookieSecure,
    path: "/",
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  });
}

async function createSessionForUser(
  db: AppDb,
  userId: string,
  oldSessionId: string | null,
): Promise<string> {
  if (oldSessionId) {
    await db.delete(sessions).where(eq(sessions.id, oldSessionId));
  }
  const sid = generateSessionId();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await db.insert(sessions).values({
    id: sid,
    userId,
    expiresAt,
  });
  return sid;
}

function toUserDto(row: {
  id: string;
  email: string;
  role: string;
  createdAt: Date;
}): UserDto {
  return {
    id: row.id,
    email: row.email,
    role: row.role as Role,
    createdAt: row.createdAt.toISOString(),
  };
}

export function registerAuthRoutes(
  app: FastifyInstance,
  deps: { db: AppDb; config: AppConfig; oauthExchanger: OAuthExchanger },
): void {
  const { db, config, oauthExchanger } = deps;
  const typed = app.withTypeProvider<ZodTypeProvider>();

  typed.get(
    "/auth/csrf",
    {
      schema: {
        response: {
          200: csrfResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const existing = request.cookies[CSRF_COOKIE_NAME];
      const token =
        existing && existing.length >= 16 ? existing : generateCsrfToken();
      reply.setCookie(CSRF_COOKIE_NAME, token, {
        httpOnly: false,
        sameSite: "lax",
        secure: config.cookieSecure,
        path: "/",
        maxAge: 60 * 60 * 24,
      });
      return { csrfToken: token };
    },
  );

  typed.post(
    "/auth/register",
    {
      schema: {
        body: registerBodySchema,
        response: {
          201: authResponseSchema,
          403: errorEnvelopeSchema,
          409: errorEnvelopeSchema,
          422: errorEnvelopeSchema,
        },
      },
    },
    async (request, reply) => {
      const email = request.body.email.toLowerCase();
      const requestedRole = request.body.role ?? "learner";
      if (requestedRole === "teacher" && !config.allowTeacherSignup) {
        throw new AppError(
          403,
          "FORBIDDEN",
          "Teacher signup is disabled",
        );
      }

      const [existing] = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.email, email));
      if (existing) {
        throw new AppError(409, "CONFLICT", "Email is already registered");
      }

      const passwordHash = await hashPassword(request.body.password);
      const [created] = await db
        .insert(users)
        .values({
          email,
          passwordHash,
          role: requestedRole,
        })
        .returning();

      if (!created) {
        throw new AppError(500, "INTERNAL_ERROR", "Could not create user");
      }

      const sid = await createSessionForUser(
        db,
        created.id,
        request.sessionId,
      );
      setSessionCookie(reply, sid, config);

      return reply.status(201).send({ user: toUserDto(created) });
    },
  );

  typed.post(
    "/auth/login",
    {
      schema: {
        body: loginBodySchema,
        response: {
          200: authResponseSchema,
          401: errorEnvelopeSchema,
          422: errorEnvelopeSchema,
        },
      },
    },
    async (request, reply) => {
      const email = request.body.email.toLowerCase();
      const [user] = await db
        .select()
        .from(users)
        .where(eq(users.email, email));

      if (!user || !user.passwordHash) {
        throw new AppError(401, "UNAUTHORIZED", "Invalid email or password");
      }

      const valid = await verifyPassword(
        user.passwordHash,
        request.body.password,
      );
      if (!valid) {
        throw new AppError(401, "UNAUTHORIZED", "Invalid email or password");
      }

      const sid = await createSessionForUser(db, user.id, request.sessionId);
      setSessionCookie(reply, sid, config);

      return { user: toUserDto(user) };
    },
  );

  typed.post(
    "/auth/logout",
    {
      schema: {
        response: {
          200: z.object({ ok: z.literal(true) }),
        },
      },
    },
    async (request, reply) => {
      if (request.sessionId) {
        await db.delete(sessions).where(eq(sessions.id, request.sessionId));
      }
      reply.clearCookie(SESSION_COOKIE_NAME, {
        httpOnly: true,
        sameSite: "lax",
        secure: config.cookieSecure,
        path: "/",
      });
      return { ok: true as const };
    },
  );

  typed.get(
    "/me",
    {
      schema: {
        response: {
          200: authResponseSchema,
          401: errorEnvelopeSchema,
        },
      },
    },
    async (request) => {
      const user = requireAuth(request);
      return { user };
    },
  );

  typed.get(
    "/auth/oauth/:provider",
    {
      schema: {
        params: z.object({ provider: oauthProviderSchema }),
        response: {
          400: errorEnvelopeSchema,
          501: errorEnvelopeSchema,
        },
      },
    },
    async (request, reply) => {
      const { provider } = request.params;
      const state = generateOAuthState();
      const verifier = generatePkceVerifier();
      const challenge = pkceChallenge(verifier);
      const redirectUri = `${config.appOrigin}/api/auth/oauth/${provider}/callback`;

      const authorizeUrl = buildOAuthAuthorizeUrl({
        provider,
        state,
        codeChallenge: challenge,
        redirectUri,
        config,
      });

      if (!authorizeUrl) {
        throw new AppError(
          501,
          "OAUTH_ERROR",
          `OAuth provider ${provider} is not configured`,
        );
      }

      const txPayload = JSON.stringify({ provider, state, verifier });
      const signed = signPayload(
        Buffer.from(txPayload).toString("base64url"),
        config.sessionSecret,
      );

      reply.setCookie(OAUTH_TX_COOKIE_NAME, signed, {
        httpOnly: true,
        sameSite: "lax",
        secure: config.cookieSecure,
        path: "/",
        maxAge: 600,
      });

      return reply.redirect(authorizeUrl);
    },
  );

  typed.get(
    "/auth/oauth/:provider/callback",
    {
      schema: {
        params: z.object({ provider: oauthProviderSchema }),
        querystring: oauthCallbackQuerySchema,
      },
    },
    async (request, reply) => {
      const { provider } = request.params;
      const { code, state, error } = request.query;

      if (error) {
        throw new AppError(400, "OAUTH_ERROR", `OAuth error: ${error}`);
      }
      if (!code || !state) {
        throw new AppError(400, "OAUTH_ERROR", "Missing code or state");
      }

      const rawCookie = request.cookies[OAUTH_TX_COOKIE_NAME];
      reply.clearCookie(OAUTH_TX_COOKIE_NAME, {
        httpOnly: true,
        sameSite: "lax",
        secure: config.cookieSecure,
        path: "/",
      });

      if (!rawCookie) {
        throw new AppError(400, "OAUTH_ERROR", "Missing OAuth transaction");
      }

      const encodedPayload = verifySignedPayload(
        rawCookie,
        config.sessionSecret,
      );
      if (!encodedPayload) {
        throw new AppError(400, "OAUTH_ERROR", "Invalid OAuth transaction");
      }

      let tx: { provider: string; state: string; verifier: string };
      try {
        tx = JSON.parse(
          Buffer.from(encodedPayload, "base64url").toString("utf8"),
        ) as { provider: string; state: string; verifier: string };
      } catch {
        throw new AppError(400, "OAUTH_ERROR", "Malformed OAuth transaction");
      }

      if (tx.provider !== provider || tx.state !== state) {
        throw new AppError(400, "OAUTH_ERROR", "OAuth state mismatch");
      }

      const redirectUri = `${config.appOrigin}/api/auth/oauth/${provider}/callback`;
      let profile;
      try {
        profile = await oauthExchanger({
          provider,
          code,
          codeVerifier: tx.verifier,
          redirectUri,
          config,
        });
      } catch (err) {
        throw new AppError(
          400,
          "OAUTH_ERROR",
          err instanceof Error ? err.message : "OAuth exchange failed",
        );
      }

      const [linked] = await db
        .select({ userId: oauthAccounts.userId })
        .from(oauthAccounts)
        .where(
          and(
            eq(oauthAccounts.provider, profile.provider),
            eq(oauthAccounts.providerAccountId, profile.providerAccountId),
          ),
        );

      let userId = linked?.userId;
      if (!userId) {
        const email = profile.email.toLowerCase();
        const [existingUser] = await db
          .select({ id: users.id })
          .from(users)
          .where(eq(users.email, email));
        if (existingUser) {
          userId = existingUser.id;
        } else {
          const [created] = await db
            .insert(users)
            .values({
              email,
              passwordHash: null,
              role: "learner",
            })
            .returning();
          if (!created) {
            throw new AppError(500, "INTERNAL_ERROR", "Could not create user");
          }
          userId = created.id;
        }
        await db
          .insert(oauthAccounts)
          .values({
            provider: profile.provider,
            providerAccountId: profile.providerAccountId,
            userId,
          })
          .onConflictDoNothing();
      }

      const sid = await createSessionForUser(db, userId, request.sessionId);
      setSessionCookie(reply, sid, config);
      return reply.redirect(config.appOrigin);
    },
  );
}
