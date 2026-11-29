import type { FastifyInstance, FastifyRequest } from "fastify";
import { and, eq, gt } from "drizzle-orm";
import type { AppDb } from "../db/client.js";
import { sessions, users } from "../db/schema.js";
import { safeEqualStrings } from "../lib/crypto.js";
import { AppError } from "../lib/errors.js";
import type { Role, UserDto } from "../schemas/auth.js";

export const SESSION_COOKIE_NAME = "sid";
export const CSRF_COOKIE_NAME = "csrf_token";
export const OAUTH_TX_COOKIE_NAME = "oauth_tx";
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

declare module "fastify" {
  interface FastifyRequest {
    authUser: UserDto | null;
    sessionId: string | null;
  }
}

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export function registerAuthAndCsrfHooks(
  app: FastifyInstance,
  db: AppDb,
): void {
  app.decorateRequest("authUser", null);
  app.decorateRequest("sessionId", null);

  app.addHook("onRequest", async (request) => {
    request.authUser = null;
    request.sessionId = null;

    if (MUTATING_METHODS.has(request.method)) {
      const cookieToken = request.cookies[CSRF_COOKIE_NAME];
      const headerToken = request.headers["x-csrf-token"];
      const headerValue =
        typeof headerToken === "string" ? headerToken : undefined;
      if (
        !cookieToken ||
        !headerValue ||
        !safeEqualStrings(cookieToken, headerValue)
      ) {
        throw new AppError(403, "CSRF_INVALID", "Missing or invalid CSRF token");
      }
    }

    const sid = request.cookies[SESSION_COOKIE_NAME];
    if (!sid) {
      return;
    }

    const now = new Date();
    const [row] = await db
      .select({
        sessionId: sessions.id,
        userId: users.id,
        email: users.email,
        role: users.role,
        createdAt: users.createdAt,
      })
      .from(sessions)
      .innerJoin(users, eq(sessions.userId, users.id))
      .where(and(eq(sessions.id, sid), gt(sessions.expiresAt, now)));

    if (!row) {
      return;
    }

    request.sessionId = row.sessionId;
    request.authUser = {
      id: row.userId,
      email: row.email,
      role: row.role as Role,
      createdAt: row.createdAt.toISOString(),
    };
  });
}

export function requireAuth(request: FastifyRequest): UserDto {
  if (!request.authUser) {
    throw new AppError(401, "UNAUTHORIZED", "Authentication required");
  }
  return request.authUser;
}

export function requireRole(request: FastifyRequest, role: Role): UserDto {
  const user = requireAuth(request);
  if (user.role !== role) {
    throw new AppError(403, "FORBIDDEN", "Insufficient permissions");
  }
  return user;
}
