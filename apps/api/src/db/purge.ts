import { fileURLToPath } from "node:url";
import { lt } from "drizzle-orm";
import type { AppDb } from "./client.js";
import { createPgDb } from "./client.js";
import { studyEvents } from "./schema.js";
import { loadConfig } from "../schemas/env.js";

export async function purgeStudyEvents(
  db: AppDb,
  retentionDays: number,
  now: Date = new Date(),
): Promise<number> {
  const cutoff = new Date(now.getTime() - retentionDays * 24 * 60 * 60 * 1000);
  const deleted = await db
    .delete(studyEvents)
    .where(lt(studyEvents.createdAt, cutoff))
    .returning({ id: studyEvents.id });
  return deleted.length;
}

const isMain =
  process.argv[1] !== undefined &&
  fileURLToPath(import.meta.url) === process.argv[1];

if (isMain) {
  const config = loadConfig();
  if (!config.databaseUrl) {
    console.error("DATABASE_URL is required to purge study events");
    process.exit(1);
  }
  const conn = createPgDb(config.databaseUrl);
  purgeStudyEvents(conn.db, config.retentionDays)
    .then((count) => {
      console.log(
        `Purged ${String(count)} study events older than ${String(config.retentionDays)} days`,
      );
    })
    .catch((err: unknown) => {
      console.error("Study retention purge failed:", err);
      process.exitCode = 1;
    })
    .finally(() => conn.close());
}
