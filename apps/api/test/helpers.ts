import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { FastifyInstance, LightMyRequestResponse } from "fastify";
import type { AppDb, DbConnection } from "../src/db/client.js";
import { MIGRATIONS_DIR } from "../src/db/migrate.js";
import * as schema from "../src/db/schema.js";
import { loadConfig, type AppConfig } from "../src/schemas/env.js";

export async function createTestDb(): Promise<DbConnection & { raw: PGlite }> {
  const client = new PGlite();
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: MIGRATIONS_DIR });
  let closed = false;
  return {
    db: db as unknown as AppDb,
    raw: client,
    ping: async () => {
      await client.query("select 1");
    },
    close: async () => {
      if (closed) {
        return;
      }
      closed = true;
      await client.close();
    },
  };
}

export function createTestConfig(
  overrides: Record<string, string | undefined> = {},
): AppConfig {
  return loadConfig({
    NODE_ENV: "test",
    PORT: "3001",
    APP_ORIGIN: "http://localhost:5173",
    SESSION_SECRET: "test-session-secret-at-least-32-chars-long",
    ALLOW_TEACHER_SIGNUP: "false",
    RATE_LIMIT_MAX: "100",
    RATE_LIMIT_WINDOW_MS: "60000",
    OAUTH_GITHUB_CLIENT_ID: "gh-test-client",
    OAUTH_GITHUB_CLIENT_SECRET: "gh-test-secret",
    OAUTH_GOOGLE_CLIENT_ID: "google-test-client",
    OAUTH_GOOGLE_CLIENT_SECRET: "google-test-secret",
    ...overrides,
  });
}

export class CookieJar {
  private cookies = new Map<string, string>();

  capture(res: LightMyRequestResponse): void {
    const raw = res.headers["set-cookie"];
    if (!raw) {
      return;
    }
    const list = Array.isArray(raw) ? raw : [raw];
    for (const entry of list) {
      const pair = entry.split(";")[0];
      if (!pair) {
        continue;
      }
      const eq = pair.indexOf("=");
      if (eq <= 0) {
        continue;
      }
      const name = pair.slice(0, eq).trim();
      const val = pair.slice(eq + 1).trim();
      if (val === "") {
        this.cookies.delete(name);
      } else {
        this.cookies.set(name, val);
      }
    }
  }

  header(): string {
    return [...this.cookies.entries()]
      .map(([k, v]) => `${k}=${v}`)
      .join("; ");
  }

  get(name: string): string | undefined {
    return this.cookies.get(name);
  }
}

export async function getCsrf(
  app: FastifyInstance,
  jar: CookieJar,
): Promise<string> {
  const cookieHeader = jar.header();
  const res = await app.inject({
    method: "GET",
    url: "/auth/csrf",
    ...(cookieHeader ? { headers: { cookie: cookieHeader } } : {}),
  });
  jar.capture(res);
  const body = res.json<{ csrfToken: string }>();
  return body.csrfToken;
}
