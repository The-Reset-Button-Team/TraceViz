import { afterEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { buildApp } from "../src/app.js";
import { seedDatabase } from "../src/db/seed.js";
import { attemptEvents, users } from "../src/db/schema.js";
import { createTestConfig, createTestDb } from "./helpers.js";

describe("M4 migrations, seed, and SQL report accuracy", () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      const fn = cleanups.pop();
      if (fn) {
        await fn();
      }
    }
  });

  it("applies migrations to empty Postgres, seeds idempotently, and cascades deletes", async () => {
    const dbConn = await createTestDb();
    cleanups.push(async () => {
      await dbConn.close();
    });

    const firstSeed = await seedDatabase(dbConn.db);
    const secondSeed = await seedDatabase(dbConn.db);
    expect(secondSeed).toEqual(firstSeed);

    const allUsers = await dbConn.db.select().from(users);
    expect(allUsers).toHaveLength(2);

    // Deleting teacher cascades to their class
    await dbConn.db.delete(users).where(eq(users.id, firstSeed.teacherId));
    const remaining = await dbConn.db.select().from(users);
    expect(remaining).toHaveLength(1);
  });

  it("matches SQL misconception aggregation counts exactly", async () => {
    const dbConn = await createTestDb();
    const config = createTestConfig();
    const app = await buildApp({ dbConn, config });
    cleanups.push(async () => {
      await app.close();
      await dbConn.close();
    });

    const seeded = await seedDatabase(dbConn.db);

    await dbConn.db.insert(attemptEvents).values([
      {
        learnerId: seeded.learnerId,
        classId: seeded.classId,
        algorithm: "bubble_sort",
        traceHash: "fnv1a64:1",
        mode: "predict",
        seq: 2,
        eventType: "compare",
        chosen: {},
        correct: false,
        latencyMs: 120,
        clientAttemptId: "sql-1",
      },
      {
        learnerId: seeded.learnerId,
        classId: seeded.classId,
        algorithm: "bubble_sort",
        traceHash: "fnv1a64:1",
        mode: "predict",
        seq: 2,
        eventType: "compare",
        chosen: {},
        correct: true,
        latencyMs: 100,
        clientAttemptId: "sql-2",
      },
      {
        learnerId: seeded.learnerId,
        classId: seeded.classId,
        algorithm: "bubble_sort",
        traceHash: "fnv1a64:1",
        mode: "predict",
        seq: 2,
        eventType: "compare",
        chosen: {},
        correct: false,
        latencyMs: 150,
        clientAttemptId: "sql-3",
      },
    ]);

    const sqlRes = await dbConn.raw.query<{
      attempts: number;
      mispredictions: number;
    }>(
      `SELECT count(*)::int AS attempts,
              sum(case when correct = false then 1 else 0 end)::int AS mispredictions
       FROM attempt_events
       WHERE class_id = $1`,
      [seeded.classId],
    );
    expect(sqlRes.rows[0]).toEqual({ attempts: 3, mispredictions: 2 });

    // Verify via API report endpoint as the seeded teacher
    const csrfRes = await app.inject({ method: "GET", url: "/auth/csrf" });
    const csrfCookie = csrfRes.cookies.find((c) => c.name === "csrf_token")?.value ?? "";
    const loginRes = await app.inject({
      method: "POST",
      url: "/auth/login",
      headers: {
        cookie: `csrf_token=${csrfCookie}`,
        "x-csrf-token": csrfCookie,
      },
      payload: {
        email: "teacher@traceviz.local",
        password: "TeacherPass123!",
      },
    });
    expect(loginRes.statusCode).toBe(200);
    const sid = loginRes.cookies.find((c) => c.name === "sid")?.value ?? "";

    const reportRes = await app.inject({
      method: "GET",
      url: `/classes/${seeded.classId}/report`,
      headers: { cookie: `sid=${sid}` },
    });
    expect(reportRes.statusCode).toBe(200);
    const body = reportRes.json<{
      rows: Array<{ attempts: number; mispredictions: number; accuracy: number }>;
    }>();
    expect(body.rows).toHaveLength(1);
    expect(body.rows[0]?.attempts).toBe(3);
    expect(body.rows[0]?.mispredictions).toBe(2);
    expect(body.rows[0]?.accuracy).toBeCloseTo(0.3333, 4);
  });
});
