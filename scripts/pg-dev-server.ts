import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import path from "path";
import fs from "fs";

async function main() {
  const dataDir = path.resolve(process.cwd(), ".pglite-data");
  fs.mkdirSync(dataDir, { recursive: true });

  const port = Number(process.env.PG_DEV_PORT ?? 5433);
  const host = process.env.PG_DEV_HOST ?? "127.0.0.1";

  const db = new PGlite(dataDir);
  await db.waitReady;

  // Ensure the database name in DATABASE_URL exists or queries work cleanly
  const server = new PGLiteSocketServer({
    db,
    port,
    host,
    maxConnections: 25,
  });

  await server.start();
  console.log(`[pg-dev-server] PostgreSQL (PGlite) listening on ${host}:${port} -> ${dataDir}`);

  const shutdown = async () => {
    console.log("[pg-dev-server] Shutting down...");
    await server.stop();
    await db.close();
    process.exit(0);
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((err) => {
  console.error("[pg-dev-server] Failed:", err);
  process.exit(1);
});
