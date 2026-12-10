import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { spawn } from "child_process";
import path from "path";
import fs from "fs";

async function main() {
  const dataDir = path.resolve(process.cwd(), ".pglite-data");
  fs.mkdirSync(dataDir, { recursive: true });

  const pgPort = Number(process.env.PG_DEV_PORT ?? 5433);
  const webPort = Number(process.env.PORT ?? 3000);
  const host = "127.0.0.1";

  const db = new PGlite(dataDir);
  await db.waitReady;

  const pgServer = new PGLiteSocketServer({
    db,
    port: pgPort,
    host,
    maxConnections: 25,
  });
  await pgServer.start();
  console.log(`[local-app] PostgreSQL (PGlite) listening on ${host}:${pgPort}`);

  const nextBin = path.resolve(process.cwd(), "node_modules/next/dist/bin/next");
  const webProc = spawn(process.execPath, [nextBin, "start", "-p", String(webPort)], {
    stdio: "inherit",
    env: {
      ...process.env,
      DATABASE_URL: `postgresql://postgres:postgres@${host}:${pgPort}/postgres?sslmode=disable&pgbouncer=true`,
    },
  });

  const shutdown = async () => {
    webProc.kill("SIGTERM");
    await pgServer.stop().catch(() => {});
    await db.close().catch(() => {});
    process.exit(0);
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
  webProc.on("close", (code) => {
    void shutdown().then(() => process.exit(code ?? 0));
  });
}

main().catch((err) => {
  console.error("[local-app] Failed:", err);
  process.exit(1);
});
