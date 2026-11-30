import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { buildApp } from "./app.js";
import type { AppDb, DbConnection } from "./db/client.js";
import { MIGRATIONS_DIR } from "./db/migrate.js";
import * as schema from "./db/schema.js";
import { loadConfig } from "./schemas/env.js";

async function main(): Promise<void> {
  const client = new PGlite();
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: MIGRATIONS_DIR });

  const dbConn: DbConnection = {
    db: db as unknown as AppDb,
    ping: async () => {
      await client.query("select 1");
    },
    close: async () => {
      await client.close();
    },
  };

  const config = loadConfig({
    NODE_ENV: "development",
    PORT: process.env.PORT ?? "3001",
    APP_ORIGIN: process.env.APP_ORIGIN ?? "http://localhost:5173",
    SESSION_SECRET: "e2e-dev-session-secret-at-least-32-chars",
    ALLOW_TEACHER_SIGNUP: "true",
    RATE_LIMIT_MAX: "500",
    LOG_LEVEL: "warn",
    STUDY_MODE: "true",
    STUDY_SALT: "e2e-study-salt",
  });

  const app = await buildApp({ dbConn, config });
  await app.listen({ port: config.port, host: "127.0.0.1" });
  console.log(`E2E API listening on http://127.0.0.1:${String(config.port)}`);
}

main().catch((err: unknown) => {
  console.error("E2E API failed:", err);
  process.exit(1);
});
