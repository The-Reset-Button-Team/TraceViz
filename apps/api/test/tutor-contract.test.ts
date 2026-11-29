/**
 * M5 tutor contract tests — POST /tutor/hint route.
 *
 * Tests:
 * - Requires authentication.
 * - Validates algorithm, input, seq.
 * - Returns hint with source, promptVersion, filtered fields.
 * - Feature flag TUTOR_ENABLED=false returns template-only.
 * - Rate limit headers present.
 * - No learner PII in response.
 */

import { afterEach, describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { errorEnvelopeSchema } from "../src/schemas/error.js";
import { tutorHintResponseSchema } from "../src/schemas/tutor.js";
import {
  CookieJar,
  createTestConfig,
  createTestDb,
  getCsrf,
} from "./helpers.js";

describe("M5 tutor contract", () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      const fn = cleanups.pop();
      if (fn) {
        await fn();
      }
    }
  });

  async function setup(overrides: Record<string, string | undefined> = {}) {
    const dbConn = await createTestDb();
    const config = createTestConfig({
      LLM_PROVIDER: "mock",
      TUTOR_ENABLED: "true",
      ...overrides,
    });
    const app = await buildApp({
      dbConn,
      config,
      oauthExchanger: async ({ provider }) => ({
        provider,
        providerAccountId: "oauth-123",
        email: "oauth-user@example.com",
      }),
    });
    cleanups.push(async () => {
      await app.close();
      await dbConn.close();
    });
    return { app, dbConn, config };
  }

  async function registerAndLogin(
    app: Awaited<ReturnType<typeof setup>>["app"],
  ) {
    const jar = new CookieJar();
    const csrf = await getCsrf(app, jar);

    const reg = await app.inject({
      method: "POST",
      url: "/auth/register",
      headers: { cookie: jar.header(), "x-csrf-token": csrf },
      payload: {
        email: "tutor-learner@example.com",
        password: "Password123!",
      },
    });
    jar.capture(reg);
    return { jar, csrf };
  }

  it("returns 401 for unauthenticated requests", async () => {
    const { app } = await setup();
    const jar = new CookieJar();
    const csrf = await getCsrf(app, jar);

    const res = await app.inject({
      method: "POST",
      url: "/tutor/hint",
      headers: { cookie: jar.header(), "x-csrf-token": csrf },
      payload: {
        algorithm: "bubble_sort",
        input: { array: [5, 1, 4, 2, 8, 3] },
        seq: 0,
        level: "question",
        attempts: [],
      },
    });

    expect(res.statusCode).toBe(401);
    expect(errorEnvelopeSchema.parse(res.json()).error.code).toBe(
      "UNAUTHORIZED",
    );
  });

  it("returns 422 for unknown algorithm", async () => {
    const { app } = await setup();
    const { jar, csrf } = await registerAndLogin(app);

    const res = await app.inject({
      method: "POST",
      url: "/tutor/hint",
      headers: { cookie: jar.header(), "x-csrf-token": csrf },
      payload: {
        algorithm: "not_a_real_algo",
        input: {},
        seq: 0,
        level: "question",
        attempts: [],
      },
    });

    expect(res.statusCode).toBe(422);
    expect(errorEnvelopeSchema.parse(res.json()).error.code).toBe(
      "VALIDATION_ERROR",
    );
  });

  it("returns valid tutor hint response with schema", async () => {
    const { app } = await setup();
    const { jar, csrf } = await registerAndLogin(app);

    const res = await app.inject({
      method: "POST",
      url: "/tutor/hint",
      headers: { cookie: jar.header(), "x-csrf-token": csrf },
      payload: {
        algorithm: "bubble_sort",
        input: { array: [5, 1, 4, 2, 8, 3] },
        seq: 0,
        level: "pointer",
        attempts: [{ seq: 0, correct: false }],
      },
    });

    expect(res.statusCode).toBe(200);
    const body = tutorHintResponseSchema.parse(res.json());
    expect(body.hint.length).toBeGreaterThan(0);
    expect(body.promptVersion).toBe("v1");
    expect(typeof body.filtered).toBe("boolean");
    expect(body.source).toMatch(/^(template|llm)$/);
  });

  it("returns template-only when TUTOR_ENABLED=false", async () => {
    const { app } = await setup({ TUTOR_ENABLED: "false" });
    const { jar, csrf } = await registerAndLogin(app);

    const res = await app.inject({
      method: "POST",
      url: "/tutor/hint",
      headers: { cookie: jar.header(), "x-csrf-token": csrf },
      payload: {
        algorithm: "bubble_sort",
        input: { array: [5, 1, 4, 2, 8, 3] },
        seq: 0,
        level: "question",
        attempts: [],
      },
    });

    expect(res.statusCode).toBe(200);
    const body = tutorHintResponseSchema.parse(res.json());
    expect(body.source).toBe("template");
    expect(body.promptVersion).toBe("v1");
  });

  it("includes rate limit headers", async () => {
    const { app } = await setup();
    const { jar, csrf } = await registerAndLogin(app);

    const res = await app.inject({
      method: "POST",
      url: "/tutor/hint",
      headers: { cookie: jar.header(), "x-csrf-token": csrf },
      payload: {
        algorithm: "bubble_sort",
        input: { array: [5, 1, 4, 2, 8, 3] },
        seq: 0,
        level: "question",
        attempts: [],
      },
    });

    expect(res.statusCode).toBe(200);
    expect(res.headers["x-ratelimit-limit"]).toBeDefined();
  });

  it("validates request body shape", async () => {
    const { app } = await setup();
    const { jar, csrf } = await registerAndLogin(app);

    // Missing required fields
    const res = await app.inject({
      method: "POST",
      url: "/tutor/hint",
      headers: { cookie: jar.header(), "x-csrf-token": csrf },
      payload: { algorithm: "bubble_sort" },
    });

    expect(res.statusCode).toBe(422);
  });

  it("caps attempts array at 200", async () => {
    const { app } = await setup();
    const { jar, csrf } = await registerAndLogin(app);

    const tooManyAttempts = Array.from({ length: 201 }, (_, i) => ({
      seq: 0,
      correct: i % 2 === 0,
    }));

    const res = await app.inject({
      method: "POST",
      url: "/tutor/hint",
      headers: { cookie: jar.header(), "x-csrf-token": csrf },
      payload: {
        algorithm: "bubble_sort",
        input: { array: [5, 1, 4, 2, 8, 3] },
        seq: 0,
        level: "question",
        attempts: tooManyAttempts,
      },
    });

    expect(res.statusCode).toBe(422);
  });

  it("response never contains learner email", async () => {
    const { app } = await setup();
    const { jar, csrf } = await registerAndLogin(app);

    const res = await app.inject({
      method: "POST",
      url: "/tutor/hint",
      headers: { cookie: jar.header(), "x-csrf-token": csrf },
      payload: {
        algorithm: "bubble_sort",
        input: { array: [5, 1, 4, 2, 8, 3] },
        seq: 0,
        level: "question",
        attempts: [],
      },
    });

    const rawBody = res.body;
    expect(rawBody).not.toContain("tutor-learner@example.com");
    expect(rawBody).not.toContain("example.com");
  });

  it("enforces per-user rate limit on POST /tutor/hint", async () => {
    const { app } = await setup({ RATE_LIMIT_MAX: "3" });
    const { jar, csrf } = await registerAndLogin(app);

    for (let i = 0; i < 3; i++) {
      const okRes = await app.inject({
        method: "POST",
        url: "/tutor/hint",
        headers: { cookie: jar.header(), "x-csrf-token": csrf },
        payload: {
          algorithm: "bubble_sort",
          input: { array: [5, 1, 4, 2, 8, 3] },
          seq: 0,
          level: "question",
          attempts: [],
        },
      });
      expect(okRes.statusCode).toBe(200);
    }

    const limitedRes = await app.inject({
      method: "POST",
      url: "/tutor/hint",
      headers: { cookie: jar.header(), "x-csrf-token": csrf },
      payload: {
        algorithm: "bubble_sort",
        input: { array: [5, 1, 4, 2, 8, 3] },
        seq: 0,
        level: "question",
        attempts: [],
      },
    });
    expect(limitedRes.statusCode).toBe(429);
    expect(errorEnvelopeSchema.parse(limitedRes.json()).error.code).toBe(
      "RATE_LIMITED",
    );
  });
});
