import { afterEach, describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { errorEnvelopeSchema } from "../src/schemas/error.js";
import { authResponseSchema } from "../src/schemas/auth.js";
import {
  classListResponseSchema,
  classResponseSchema,
} from "../src/schemas/classes.js";
import {
  batchAttemptsResponseSchema,
  listAttemptsResponseSchema,
} from "../src/schemas/attempts.js";
import { classReportResponseSchema } from "../src/schemas/reports.js";
import {
  CookieJar,
  createTestConfig,
  createTestDb,
  getCsrf,
} from "./helpers.js";

describe("M4 API contracts", () => {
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
    const config = createTestConfig(overrides);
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

  it("covers healthz and readyz", async () => {
    const { app, dbConn } = await setup();

    const health = await app.inject({ method: "GET", url: "/healthz" });
    expect(health.statusCode).toBe(200);
    expect(health.json()).toEqual({ status: "ok" });
    expect(health.headers["x-ratelimit-limit"]).toBeDefined();

    const ready = await app.inject({ method: "GET", url: "/readyz" });
    expect(ready.statusCode).toBe(200);
    expect(ready.json()).toEqual({ status: "ready" });

    await dbConn.close();
    const notReady = await app.inject({ method: "GET", url: "/readyz" });
    expect(notReady.statusCode).toBe(503);
    expect(errorEnvelopeSchema.safeParse(notReady.json()).success).toBe(true);
  });

  it("covers register, login, me, logout, and error codes", async () => {
    const { app } = await setup({ ALLOW_TEACHER_SIGNUP: "true" });
    const jar = new CookieJar();
    const csrf = await getCsrf(app, jar);

    // Unauthenticated /me -> 401
    const unauthMe = await app.inject({ method: "GET", url: "/me" });
    expect(unauthMe.statusCode).toBe(401);
    expect(errorEnvelopeSchema.parse(unauthMe.json()).error.code).toBe(
      "UNAUTHORIZED",
    );

    // Validation error -> 422
    const badReg = await app.inject({
      method: "POST",
      url: "/auth/register",
      headers: { cookie: jar.header(), "x-csrf-token": csrf },
      payload: { email: "not-an-email", password: "short" },
    });
    expect(badReg.statusCode).toBe(422);
    expect(errorEnvelopeSchema.parse(badReg.json()).error.code).toBe(
      "VALIDATION_ERROR",
    );

    // Register learner -> 201
    const reg = await app.inject({
      method: "POST",
      url: "/auth/register",
      headers: { cookie: jar.header(), "x-csrf-token": csrf },
      payload: { email: "Learner1@Example.com", password: "Password123!" },
    });
    expect(reg.statusCode).toBe(201);
    jar.capture(reg);
    const regBody = authResponseSchema.parse(reg.json());
    expect(regBody.user.email).toBe("learner1@example.com");
    expect(regBody.user.role).toBe("learner");

    // Duplicate register -> 409
    const dup = await app.inject({
      method: "POST",
      url: "/auth/register",
      headers: { cookie: jar.header(), "x-csrf-token": csrf },
      payload: { email: "learner1@example.com", password: "Password123!" },
    });
    expect(dup.statusCode).toBe(409);
    expect(errorEnvelopeSchema.parse(dup.json()).error.code).toBe("CONFLICT");

    // GET /me -> 200
    const me = await app.inject({
      method: "GET",
      url: "/me",
      headers: { cookie: jar.header() },
    });
    expect(me.statusCode).toBe(200);
    expect(authResponseSchema.parse(me.json()).user.id).toBe(regBody.user.id);

    // Logout -> 200 and clears session
    const out = await app.inject({
      method: "POST",
      url: "/auth/logout",
      headers: { cookie: jar.header(), "x-csrf-token": csrf },
    });
    expect(out.statusCode).toBe(200);
    jar.capture(out);

    const afterOut = await app.inject({
      method: "GET",
      url: "/me",
      headers: { cookie: jar.header() },
    });
    expect(afterOut.statusCode).toBe(401);

    // Login wrong password -> 401
    const badLogin = await app.inject({
      method: "POST",
      url: "/auth/login",
      headers: { cookie: jar.header(), "x-csrf-token": csrf },
      payload: { email: "learner1@example.com", password: "wrong" },
    });
    expect(badLogin.statusCode).toBe(401);
    expect(errorEnvelopeSchema.parse(badLogin.json()).error.code).toBe(
      "UNAUTHORIZED",
    );

    // Login success -> 200
    const login = await app.inject({
      method: "POST",
      url: "/auth/login",
      headers: { cookie: jar.header(), "x-csrf-token": csrf },
      payload: { email: "learner1@example.com", password: "Password123!" },
    });
    expect(login.statusCode).toBe(200);
    expect(authResponseSchema.parse(login.json()).user.email).toBe(
      "learner1@example.com",
    );
  });

  it("covers classes, attempts, misconception report, and CSV", async () => {
    const { app } = await setup({ ALLOW_TEACHER_SIGNUP: "true" });

    const teacherJar = new CookieJar();
    const teacherCsrf = await getCsrf(app, teacherJar);
    const tReg = await app.inject({
      method: "POST",
      url: "/auth/register",
      headers: { cookie: teacherJar.header(), "x-csrf-token": teacherCsrf },
      payload: {
        email: "teacher@example.com",
        password: "Password123!",
        role: "teacher",
      },
    });
    expect(tReg.statusCode).toBe(201);
    teacherJar.capture(tReg);

    const learnerJar = new CookieJar();
    const learnerCsrf = await getCsrf(app, learnerJar);
    const lReg = await app.inject({
      method: "POST",
      url: "/auth/register",
      headers: { cookie: learnerJar.header(), "x-csrf-token": learnerCsrf },
      payload: {
        email: "student@example.com",
        password: "Password123!",
      },
    });
    expect(lReg.statusCode).toBe(201);
    learnerJar.capture(lReg);

    // Learner cannot create class -> 403
    const forbiddenCreate = await app.inject({
      method: "POST",
      url: "/classes",
      headers: { cookie: learnerJar.header(), "x-csrf-token": learnerCsrf },
      payload: { name: "Unauthorized Class" },
    });
    expect(forbiddenCreate.statusCode).toBe(403);
    expect(errorEnvelopeSchema.parse(forbiddenCreate.json()).error.code).toBe(
      "FORBIDDEN",
    );

    // Teacher creates class -> 201
    const created = await app.inject({
      method: "POST",
      url: "/classes",
      headers: { cookie: teacherJar.header(), "x-csrf-token": teacherCsrf },
      payload: { name: "CS101" },
    });
    expect(created.statusCode).toBe(201);
    const cls = classResponseSchema.parse(created.json()).class;

    // Learner joins with wrong code -> 404
    const badJoin = await app.inject({
      method: "POST",
      url: "/classes/join",
      headers: { cookie: learnerJar.header(), "x-csrf-token": learnerCsrf },
      payload: { joinCode: "NOPE999" },
    });
    expect(badJoin.statusCode).toBe(404);

    // Learner joins class -> 200 (and idempotent on second join)
    const join1 = await app.inject({
      method: "POST",
      url: "/classes/join",
      headers: { cookie: learnerJar.header(), "x-csrf-token": learnerCsrf },
      payload: { joinCode: cls.joinCode },
    });
    expect(join1.statusCode).toBe(200);
    expect(classResponseSchema.parse(join1.json()).class.memberCount).toBe(1);

    const join2 = await app.inject({
      method: "POST",
      url: "/classes/join",
      headers: { cookie: learnerJar.header(), "x-csrf-token": learnerCsrf },
      payload: { joinCode: cls.joinCode },
    });
    expect(join2.statusCode).toBe(200);
    expect(classResponseSchema.parse(join2.json()).class.memberCount).toBe(1);

    // Teacher lists classes -> 200
    const tList = await app.inject({
      method: "GET",
      url: "/classes",
      headers: { cookie: teacherJar.header() },
    });
    expect(tList.statusCode).toBe(200);
    expect(classListResponseSchema.parse(tList.json()).classes).toHaveLength(1);

    // Learner gets class detail -> 200 (no member emails leaked)
    const lDetail = await app.inject({
      method: "GET",
      url: `/classes/${cls.id}`,
      headers: { cookie: learnerJar.header() },
    });
    expect(lDetail.statusCode).toBe(200);
    expect(classResponseSchema.parse(lDetail.json()).class.members).toBeUndefined();

    // Attempts validation: unknown algorithm -> 422
    const badAlgo = await app.inject({
      method: "POST",
      url: "/attempts",
      headers: { cookie: learnerJar.header(), "x-csrf-token": learnerCsrf },
      payload: {
        attempts: [
          {
            clientAttemptId: "c1",
            classId: cls.id,
            algorithm: "bogus_algo",
            traceHash: "fnv1a64:1",
            traceEventCount: 5,
            mode: "predict",
            seq: 0,
            eventType: "compare",
            chosen: {},
            correct: true,
            latencyMs: 100,
          },
        ],
      },
    });
    expect(badAlgo.statusCode).toBe(422);

    // Attempts validation: seq out of range -> 422
    const badSeq = await app.inject({
      method: "POST",
      url: "/attempts",
      headers: { cookie: learnerJar.header(), "x-csrf-token": learnerCsrf },
      payload: {
        attempts: [
          {
            clientAttemptId: "c2",
            classId: cls.id,
            algorithm: "bubble_sort",
            traceHash: "fnv1a64:1",
            traceEventCount: 5,
            mode: "predict",
            seq: 5,
            eventType: "compare",
            chosen: {},
            correct: true,
            latencyMs: 100,
          },
        ],
      },
    });
    expect(badSeq.statusCode).toBe(422);

    // Valid batch + idempotent replay
    const batchPayload = {
      attempts: [
        {
          clientAttemptId: "att-1",
          classId: cls.id,
          algorithm: "bubble_sort",
          traceHash: "fnv1a64:abc",
          traceEventCount: 10,
          mode: "predict",
          seq: 0,
          eventType: "compare",
          chosen: { i: 0, j: 1 },
          correct: true,
          latencyMs: 250,
        },
        {
          clientAttemptId: "att-2",
          classId: cls.id,
          algorithm: "bubble_sort",
          traceHash: "fnv1a64:abc",
          traceEventCount: 10,
          mode: "predict",
          seq: 1,
          eventType: "swap",
          chosen: { i: 0, j: 1 },
          correct: false,
          latencyMs: 400,
        },
      ],
    };

    const post1 = await app.inject({
      method: "POST",
      url: "/attempts",
      headers: { cookie: learnerJar.header(), "x-csrf-token": learnerCsrf },
      payload: batchPayload,
    });
    expect(post1.statusCode).toBe(200);
    expect(batchAttemptsResponseSchema.parse(post1.json())).toEqual({
      accepted: 2,
      duplicates: 0,
    });

    const post2 = await app.inject({
      method: "POST",
      url: "/attempts",
      headers: { cookie: learnerJar.header(), "x-csrf-token": learnerCsrf },
      payload: batchPayload,
    });
    expect(post2.statusCode).toBe(200);
    expect(batchAttemptsResponseSchema.parse(post2.json())).toEqual({
      accepted: 0,
      duplicates: 2,
    });

    // GET /me/attempts
    const myAttempts = await app.inject({
      method: "GET",
      url: "/me/attempts?algorithm=bubble_sort",
      headers: { cookie: learnerJar.header() },
    });
    expect(myAttempts.statusCode).toBe(200);
    expect(listAttemptsResponseSchema.parse(myAttempts.json()).attempts).toHaveLength(2);

    // Learner cannot view class report -> 403
    const learnerReport = await app.inject({
      method: "GET",
      url: `/classes/${cls.id}/report`,
      headers: { cookie: learnerJar.header() },
    });
    expect(learnerReport.statusCode).toBe(403);

    // Teacher views class report -> 200
    const reportRes = await app.inject({
      method: "GET",
      url: `/classes/${cls.id}/report`,
      headers: { cookie: teacherJar.header() },
    });
    expect(reportRes.statusCode).toBe(200);
    const report = classReportResponseSchema.parse(reportRes.json());
    expect(report.rows).toHaveLength(2);
    expect(report.rows[0]?.learnerRef).toMatch(/^lrn_[a-f0-9]{12}$/);
    expect(report.rows[1]?.mispredictions).toBe(1);
    expect(report.rows[1]?.accuracy).toBe(0);

    // Teacher downloads CSV -> 200
    const csvRes = await app.inject({
      method: "GET",
      url: `/classes/${cls.id}/report.csv`,
      headers: { cookie: teacherJar.header() },
    });
    expect(csvRes.statusCode).toBe(200);
    expect(csvRes.headers["content-type"]).toContain("text/csv");
    const lines = csvRes.body.trim().split("\n");
    expect(lines[0]).toBe(
      "learner_ref,learner_email,algorithm,event_type,seq,attempts,mispredictions,accuracy",
    );
    expect(lines).toHaveLength(3);
  });
});
