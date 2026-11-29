import { buildApp } from "./app.js";
import { createPgDb } from "./db/client.js";
import { loadConfig } from "./schemas/env.js";

async function main(): Promise<void> {
  const config = loadConfig();
  if (!config.databaseUrl) {
    throw new Error("DATABASE_URL is required to start the API server");
  }
  const dbConn = createPgDb(config.databaseUrl);
  const app = await buildApp({ dbConn, config });

  const shutdown = async (): Promise<void> => {
    await app.close();
    await dbConn.close();
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown());
  process.on("SIGTERM", () => void shutdown());

  await app.listen({ port: config.port, host: "0.0.0.0" });
}

main().catch((err: unknown) => {
  console.error("Fatal server error:", err);
  process.exit(1);
});
