import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { sessions, users } from "../src/db/schema.js";
import { loadConfig } from "../src/schemas/env.js";
import { errorEnvelopeSchema } from "../src/schemas/error.js";
import {
  CookieJar,
  createTestConfig,
  createTestDb,
  getCsrf,
} from "./helpers.js";

describe("M4 security & auth", () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      const fn = cleanups.pop();
      if (fn) {
        await fn();
      }
    }
  });

  it("rejects mutating requests without valid CSRF double-submit token", async () => {
    const dbConn = await createTestDb();
    const app = await buildApp({ dbConn, config: createTestConfig() });
    cleanups.push(async () => {
      await app.close();
      await dbConn.close();
    });

    const missingCsrf = await app.inject({
      method: "POST",
      url: "/auth/register",
      payload: { email: "a@example.com", password: "Password123!" },
    });
    expect(missingCsrf.statusCode).toBe(403);
    expect(errorEnvelopeSchema.parse(missingCsrf.json()).error.code).toBe(
      "CSRF_INVALID",
    );

    const jar = new CookieJar();
    await getCsrf(app, jar);
    const mismatchedCsrf = await app.inject({
      method: "POST",
      url: "/auth/register",
      headers: { cookie: jar.header(), "x-csrf-token": "wrong-token" },
      payload: { email: "a@example.com", password: "Password123!" },
    });
    expect(mismatchedCsrf.statusCode).toBe(403);
    expect(errorEnvelopeSchema.parse(mismatchedCsrf.json()).error.code).toBe(
      "CSRF_INVALID",
    );
  });

  it("blocks teacher role escalation when ALLOW_TEACHER_SIGNUP=false", async () => {
    const dbConn = await createTestDb();
    const app = await buildApp({
      dbConn,
      config: createTestConfig({ ALLOW_TEACHER_SIGNUP: "false" }),
    });
    cleanups.push(async () => {
      await app.close();
      await dbConn.close();
    });

    const jar = new CookieJar();
    const csrf = await getCsrf(app, jar);
    const res = await app.inject({
      method: "POST",
      url: "/auth/register",
      headers: { cookie: jar.header(), "x-csrf-token": csrf },
      payload: {
        email: "sneaky@example.com",
        password: "Password123!",
        role: "teacher",
      },
    });
    expect(res.statusCode).toBe(403);
    expect(errorEnvelopeSchema.parse(res.json()).error.code).toBe("FORBIDDEN");
  });

  it("hashes passwords with argon2id, rotates sessions on login, and rejects expired sessions", async () => {
    const dbConn = await createTestDb();
    const app = await buildApp({ dbConn, config: createTestConfig() });
    cleanups.push(async () => {
      await app.close();
      await dbConn.close();
    });

    const jar = new CookieJar();
    const csrf = await getCsrf(app, jar);
    const reg = await app.inject({
      method: "POST",
      url: "/auth/register",
      headers: { cookie: jar.header(), "x-csrf-token": csrf },
      payload: { email: "hash@example.com", password: "Password123!" },
    });
    expect(reg.statusCode).toBe(201);
    jar.capture(reg);
    const firstSid = jar.get("sid");
    expect(firstSid).toBeDefined();

    const [userRow] = await dbConn.db
      .select()
      .from(users)
      .where(eq(users.email, "hash@example.com"));
    expect(userRow?.passwordHash).toMatch(/^\$argon2id\$/);

    // Login rotates session ID and deletes old session
    const login = await app.inject({
      method: "POST",
      url: "/auth/login",
      headers: { cookie: jar.header(), "x-csrf-token": csrf },
      payload: { email: "hash@example.com", password: "Password123!" },
    });
    expect(login.statusCode).toBe(200);
    jar.capture(login);
    const secondSid = jar.get("sid");
    expect(secondSid).toBeDefined();
    expect(secondSid).not.toBe(firstSid);

    if (firstSid) {
      const [oldSession] = await dbConn.db
        .select()
        .from(sessions)
        .where(eq(sessions.id, firstSid));
      expect(oldSession).toBeUndefined();
    }

    // Expire current session in DB -> /me returns 401
    if (secondSid) {
      await dbConn.db
        .update(sessions)
        .set({ expiresAt: new Date(Date.now() - 10_000) })
        .where(eq(sessions.id, secondSid));
    }
    const expiredMe = await app.inject({
      method: "GET",
      url: "/me",
      headers: { cookie: jar.header() },
    });
    expect(expiredMe.statusCode).toBe(401);
  });

  it("validates OAuth state and completes PKCE callback", async () => {
    const dbConn = await createTestDb();
    const app = await buildApp({
      dbConn,
      config: createTestConfig(),
      oauthExchanger: async ({ provider }) => ({
        provider,
        providerAccountId: "gh-999",
        email: "ghuser@example.com",
      }),
    });
    cleanups.push(async () => {
      await app.close();
      await dbConn.close();
    });

    const jar = new CookieJar();
    const start = await app.inject({
      method: "GET",
      url: "/auth/oauth/github",
    });
    expect(start.statusCode).toBe(302);
    jar.capture(start);

    const location = start.headers.location;
    expect(location).toContain("https://github.com/login/oauth/authorize");
    const url = new URL(String(location));
    const state = url.searchParams.get("state");
    expect(state).toBeTruthy();
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");

    // State mismatch -> 400 OAUTH_ERROR
    const mismatch = await app.inject({
      method: "GET",
      url: `/auth/oauth/github/callback?code=abc&state=wrong-state`,
      headers: { cookie: jar.header() },
    });
    expect(mismatch.statusCode).toBe(400);
    expect(errorEnvelopeSchema.parse(mismatch.json()).error.code).toBe(
      "OAUTH_ERROR",
    );

    // Valid state -> 302 and sets session cookie
    const start2 = await app.inject({
      method: "GET",
      url: "/auth/oauth/github",
    });
    jar.capture(start2);
    const state2 = new URL(String(start2.headers.location)).searchParams.get(
      "state",
    );
    const cb = await app.inject({
      method: "GET",
      url: `/auth/oauth/github/callback?code=valid-code&state=${String(state2)}`,
      headers: { cookie: jar.header() },
    });
    expect(cb.statusCode).toBe(302);
    jar.capture(cb);
    expect(jar.get("sid")).toBeDefined();

    const me = await app.inject({
      method: "GET",
      url: "/me",
      headers: { cookie: jar.header() },
    });
    expect(me.statusCode).toBe(200);
    expect(me.json<{ user: { email: string } }>().user.email).toBe(
      "ghuser@example.com",
    );
  });

  it("enforces rate limits and fails fast on missing production secrets", async () => {
    expect(() =>
      loadConfig({ NODE_ENV: "production" }),
    ).toThrowError();

    const dbConn = await createTestDb();
    const app = await buildApp({
      dbConn,
      config: createTestConfig({ RATE_LIMIT_MAX: "2" }),
    });
    cleanups.push(async () => {
      await app.close();
      await dbConn.close();
    });

    await app.inject({ method: "GET", url: "/healthz" });
    await app.inject({ method: "GET", url: "/healthz" });
    const limited = await app.inject({ method: "GET", url: "/healthz" });
    expect(limited.statusCode).toBe(429);
    expect(errorEnvelopeSchema.parse(limited.json()).error.code).toBe(
      "RATE_LIMITED",
    );
  });
});
