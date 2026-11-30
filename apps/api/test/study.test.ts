import { afterEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { buildApp } from "../src/app.js";
import { studyAssignments, studyEvents, users } from "../src/db/schema.js";
import { authResponseSchema } from "../src/schemas/auth.js";
import { errorEnvelopeSchema } from "../src/schemas/error.js";
import {
  studyAssignmentResponseSchema,
  studyExportResponseSchema,
  studyStatusResponseSchema,
} from "../src/schemas/study.js";
import { armForSlot, blockArms, STUDY_ARMS } from "../src/services/study.js";
import {
  CookieJar,
  createTestConfig,
  createTestDb,
  getCsrf,
} from "./helpers.js";

const STUDY_ENV = {
  STUDY_MODE: "true",
  STUDY_SALT: "unit-test-salt",
  STUDY_DELAYED_DAYS: "7",
  ALLOW_TEACHER_SIGNUP: "true",
};

describe("M6 block randomization", () => {
  it("balances every block and reproduces from the salt", () => {
    const first = blockArms("salt-a", 0);
    expect(first).toHaveLength(6);
    for (const arm of STUDY_ARMS) {
      expect(first.filter((value) => value === arm)).toHaveLength(2);
    }
    expect(blockArms("salt-a", 0)).toEqual(first);
    expect(blockArms("salt-a", 1)).toEqual(blockArms("salt-a", 1));

    const slots = Array.from({ length: 60 }, (_, index) =>
      armForSlot("salt-a", index),
    );
    for (const arm of STUDY_ARMS) {
      expect(slots.filter((value) => value === arm)).toHaveLength(20);
    }

    const otherSalt = Array.from({ length: 60 }, (_, index) =>
      armForSlot("salt-b", index),
    );
    expect(otherSalt).not.toEqual(slots);
  });
});

describe("M6 study API", () => {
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
    const app = await buildApp({ dbConn, config });
    cleanups.push(async () => {
      await app.close();
      await dbConn.close();
    });
    return { app, dbConn, config };
  }

  async function register(
    app: Awaited<ReturnType<typeof buildApp>>,
    jar: CookieJar,
    csrf: string,
    email: string,
    role?: "learner" | "teacher",
  ) {
    const res = await app.inject({
      method: "POST",
      url: "/auth/register",
      headers: { cookie: jar.header(), "x-csrf-token": csrf },
      payload:
        role === undefined
          ? { email, password: "Password123!" }
          : { email, password: "Password123!", role },
    });
    expect(res.statusCode).toBe(201);
    jar.capture(res);
    return authResponseSchema.parse(res.json()).user;
  }

  async function consent(
    app: Awaited<ReturnType<typeof buildApp>>,
    jar: CookieJar,
    csrf: string,
  ) {
    const res = await app.inject({
      method: "POST",
      url: "/study/consent",
      headers: { cookie: jar.header(), "x-csrf-token": csrf },
      payload: { version: "v1", granted: true },
    });
    expect(res.statusCode).toBe(200);
  }

  it("hides study behaviour when the flag is off", async () => {
    const { app, dbConn } = await setup();
    const jar = new CookieJar();
    const csrf = await getCsrf(app, jar);
    await register(app, jar, csrf, "learner@example.com");

    const status = await app.inject({
      method: "GET",
      url: "/study/status",
      headers: { cookie: jar.header() },
    });
    expect(status.statusCode).toBe(200);
    expect(studyStatusResponseSchema.parse(status.json())).toEqual({
      enabled: false,
      consented: false,
      assigned: false,
    });

    const denied = await app.inject({
      method: "POST",
      url: "/study/consent",
      headers: { cookie: jar.header(), "x-csrf-token": csrf },
      payload: { version: "v1", granted: true },
    });
    expect(denied.statusCode).toBe(404);
    expect(errorEnvelopeSchema.parse(denied.json()).error.code).toBe(
      "STUDY_DISABLED",
    );

    const events = await dbConn.db.select().from(studyEvents);
    expect(events).toHaveLength(0);
  });

  it("requires consent, assigns once, and persists the same arm", async () => {
    const { app, dbConn } = await setup(STUDY_ENV);
    const jar = new CookieJar();
    const csrf = await getCsrf(app, jar);
    const learner = await register(app, jar, csrf, "learner@example.com");

    const before = await app.inject({
      method: "GET",
      url: "/study/assignment",
      headers: { cookie: jar.header() },
    });
    expect(before.statusCode).toBe(409);
    expect(errorEnvelopeSchema.parse(before.json()).error.code).toBe(
      "CONSENT_REQUIRED",
    );

    await consent(app, jar, csrf);

    const first = await app.inject({
      method: "GET",
      url: "/study/assignment",
      headers: { cookie: jar.header() },
    });
    expect(first.statusCode).toBe(200);
    const assignment = studyAssignmentResponseSchema.parse(first.json());
    expect(STUDY_ARMS).toContain(assignment.assignment.arm);
    expect(assignment.assignment.arm).toBe(
      armForSlot("unit-test-salt", 0),
    );

    const second = await app.inject({
      method: "GET",
      url: "/study/assignment",
      headers: { cookie: jar.header() },
    });
    expect(studyAssignmentResponseSchema.parse(second.json())).toEqual(
      assignment,
    );

    const [stored] = await dbConn.db
      .select()
      .from(studyAssignments)
      .where(eq(studyAssignments.userId, learner.id));
    expect(stored).toBeDefined();

    const events = await dbConn.db.select().from(studyEvents);
    expect(events.map((event) => event.type).sort()).toEqual([
      "assignment",
      "consent",
    ]);
  });

  it("enforces the pre -> post -> delayed test sequence", async () => {
    const { app, dbConn } = await setup(STUDY_ENV);
    const jar = new CookieJar();
    const csrf = await getCsrf(app, jar);
    const learner = await register(app, jar, csrf, "learner@example.com");
    await consent(app, jar, csrf);
    await app.inject({
      method: "GET",
      url: "/study/assignment",
      headers: { cookie: jar.header() },
    });

    const postEarly = await app.inject({
      method: "POST",
      url: "/study/test",
      headers: { cookie: jar.header(), "x-csrf-token": csrf },
      payload: { phase: "post", answers: { score: 3 } },
    });
    expect(postEarly.statusCode).toBe(409);
    expect(errorEnvelopeSchema.parse(postEarly.json()).error.code).toBe(
      "STUDY_SEQUENCE",
    );

    const pre = await app.inject({
      method: "POST",
      url: "/study/test",
      headers: { cookie: jar.header(), "x-csrf-token": csrf },
      payload: { phase: "pre", answers: { score: 2 } },
    });
    expect(pre.statusCode).toBe(200);

    const preAgain = await app.inject({
      method: "POST",
      url: "/study/test",
      headers: { cookie: jar.header(), "x-csrf-token": csrf },
      payload: { phase: "pre", answers: { score: 2 } },
    });
    expect(preAgain.statusCode).toBe(409);

    const delayedEarly = await app.inject({
      method: "POST",
      url: "/study/test",
      headers: { cookie: jar.header(), "x-csrf-token": csrf },
      payload: { phase: "delayed", answers: { score: 4 } },
    });
    expect(delayedEarly.statusCode).toBe(409);

    const post = await app.inject({
      method: "POST",
      url: "/study/test",
      headers: { cookie: jar.header(), "x-csrf-token": csrf },
      payload: { phase: "post", answers: { score: 5 } },
    });
    expect(post.statusCode).toBe(200);

    // Move the delayed due date into the past to exercise the due check.
    await dbConn.db
      .update(studyAssignments)
      .set({ delayedDueAt: new Date(Date.now() - 1000) })
      .where(eq(studyAssignments.userId, learner.id));

    const delayed = await app.inject({
      method: "POST",
      url: "/study/test",
      headers: { cookie: jar.header(), "x-csrf-token": csrf },
      payload: { phase: "delayed", answers: { score: 4 } },
    });
    expect(delayed.statusCode).toBe(200);

    const delayedAgain = await app.inject({
      method: "POST",
      url: "/study/test",
      headers: { cookie: jar.header(), "x-csrf-token": csrf },
      payload: { phase: "delayed", answers: { score: 4 } },
    });
    expect(delayedAgain.statusCode).toBe(409);

    const types = (await dbConn.db.select().from(studyEvents)).map(
      (event) => event.type,
    );
    expect(types).toContain("pre_test");
    expect(types).toContain("post_test");
    expect(types).toContain("delayed_test");
  });

  it("exports only pseudonymous study ids and lets teachers download CSV", async () => {
    const { app, dbConn } = await setup(STUDY_ENV);
    const learnerJar = new CookieJar();
    const learnerCsrf = await getCsrf(app, learnerJar);
    await register(app, learnerJar, learnerCsrf, "learner@example.com");
    await consent(app, learnerJar, learnerCsrf);
    await app.inject({
      method: "GET",
      url: "/study/assignment",
      headers: { cookie: learnerJar.header() },
    });
    await app.inject({
      method: "POST",
      url: "/study/events",
      headers: {
        cookie: learnerJar.header(),
        "x-csrf-token": learnerCsrf,
      },
      payload: { type: "prediction", payload: { correct: true } },
    });

    const teacherJar = new CookieJar();
    const teacherCsrf = await getCsrf(app, teacherJar);
    await register(
      app,
      teacherJar,
      teacherCsrf,
      "teacher@example.com",
      "teacher",
    );

    const json = await app.inject({
      method: "GET",
      url: "/study/export",
      headers: { cookie: teacherJar.header() },
    });
    expect(json.statusCode).toBe(200);
    const parsed = studyExportResponseSchema.parse(json.json());
    expect(parsed.rows.length).toBeGreaterThan(0);
    for (const row of parsed.rows) {
      expect(row).not.toHaveProperty("email");
      expect(row).not.toHaveProperty("userId");
      expect(row).not.toHaveProperty("learnerId");
    }
    expect(JSON.stringify(parsed)).not.toContain("learner@example.com");

    const csv = await app.inject({
      method: "GET",
      url: "/study/export.csv",
      headers: { cookie: teacherJar.header() },
    });
    expect(csv.statusCode).toBe(200);
    expect(csv.headers["content-type"]).toContain("text/csv");
    expect(csv.body.split("\n")[0]).toBe(
      "study_id,arm,assigned_at,event_id,type,payload,created_at",
    );
    expect(csv.body).not.toContain("learner@example.com");

    const learnerExport = await app.inject({
      method: "GET",
      url: "/study/export",
      headers: { cookie: learnerJar.header() },
    });
    expect(learnerExport.statusCode).toBe(403);

    const me = await app.inject({
      method: "GET",
      url: "/me/export",
      headers: { cookie: learnerJar.header() },
    });
    expect(me.statusCode).toBe(200);
    expect(me.json()).toMatchObject({
      user: { email: "learner@example.com" },
    });
    expect(me.json()).toHaveProperty("studyEvents");

    expect(await dbConn.db.select().from(users)).toHaveLength(2);
  });

  it("deletes the account and every study row on GDPR delete", async () => {
    const { app, dbConn } = await setup(STUDY_ENV);
    const jar = new CookieJar();
    const csrf = await getCsrf(app, jar);
    const learner = await register(app, jar, csrf, "learner@example.com");
    await consent(app, jar, csrf);
    await app.inject({
      method: "GET",
      url: "/study/assignment",
      headers: { cookie: jar.header() },
    });

    expect(await dbConn.db.select().from(studyAssignments)).toHaveLength(1);
    expect(
      await dbConn.db.select().from(studyEvents),
    ).toHaveLength(2);

    const deleted = await app.inject({
      method: "DELETE",
      url: "/me",
      headers: { cookie: jar.header(), "x-csrf-token": csrf },
    });
    expect(deleted.statusCode).toBe(200);
    expect(deleted.json()).toEqual({ deleted: true });

    expect(
      await dbConn.db
        .select()
        .from(users)
        .where(eq(users.id, learner.id)),
    ).toHaveLength(0);
    expect(await dbConn.db.select().from(studyAssignments)).toHaveLength(0);
    expect(await dbConn.db.select().from(studyEvents)).toHaveLength(0);

    const me = await app.inject({
      method: "GET",
      url: "/me",
      headers: { cookie: jar.header() },
    });
    expect(me.statusCode).toBe(401);
  });
});
