import { fileURLToPath } from "node:url";
import { eq } from "drizzle-orm";
import { createPgDb, type AppDb } from "./client.js";
import { classMembers, classes, users } from "./schema.js";
import { hashPassword } from "../lib/crypto.js";

export interface SeedResult {
  teacherId: string;
  learnerId: string;
  classId: string;
  joinCode: string;
}

export async function seedDatabase(db: AppDb): Promise<SeedResult> {
  const teacherEmail = "teacher@traceviz.local";
  const learnerEmail = "learner@traceviz.local";
  const joinCode = "ALGO101";

  let [teacher] = await db
    .select()
    .from(users)
    .where(eq(users.email, teacherEmail));
  if (!teacher) {
    const passwordHash = await hashPassword("TeacherPass123!");
    [teacher] = await db
      .insert(users)
      .values({
        email: teacherEmail,
        passwordHash,
        role: "teacher",
      })
      .returning();
  }

  let [learner] = await db
    .select()
    .from(users)
    .where(eq(users.email, learnerEmail));
  if (!learner) {
    const passwordHash = await hashPassword("LearnerPass123!");
    [learner] = await db
      .insert(users)
      .values({
        email: learnerEmail,
        passwordHash,
        role: "learner",
      })
      .returning();
  }

  if (!teacher || !learner) {
    throw new Error("Failed to seed users");
  }

  let [cls] = await db
    .select()
    .from(classes)
    .where(eq(classes.joinCode, joinCode));
  if (!cls) {
    [cls] = await db
      .insert(classes)
      .values({
        teacherId: teacher.id,
        name: "Algorithms 101",
        joinCode,
      })
      .returning();
  }

  if (!cls) {
    throw new Error("Failed to seed class");
  }

  await db
    .insert(classMembers)
    .values({
      classId: cls.id,
      learnerId: learner.id,
    })
    .onConflictDoNothing();

  return {
    teacherId: teacher.id,
    learnerId: learner.id,
    classId: cls.id,
    joinCode: cls.joinCode,
  };
}

const isMain =
  process.argv[1] !== undefined &&
  fileURLToPath(import.meta.url) === process.argv[1];

if (isMain) {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("DATABASE_URL is required to run seed");
    process.exit(1);
  }
  const conn = createPgDb(url);
  seedDatabase(conn.db)
    .then((res) => {
      console.log("Seeded:", res);
    })
    .catch((err: unknown) => {
      console.error("Seed failed:", err);
      process.exitCode = 1;
    })
    .finally(() => conn.close());
}
