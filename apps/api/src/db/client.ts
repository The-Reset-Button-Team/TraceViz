import { drizzle as drizzlePg, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { sql } from "drizzle-orm";
import postgres from "postgres";
import * as schema from "./schema.js";

export type AppDb = PostgresJsDatabase<typeof schema>;

export interface DbConnection {
  db: AppDb;
  ping: () => Promise<void>;
  close: () => Promise<void>;
}

export function createPgDb(databaseUrl: string): DbConnection {
  const client = postgres(databaseUrl, { max: 10 });
  const db = drizzlePg(client, { schema });
  return {
    db,
    ping: async () => {
      await db.execute(sql`select 1`);
    },
    close: async () => {
      await client.end({ timeout: 5 });
    },
  };
}
