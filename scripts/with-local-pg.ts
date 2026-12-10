import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { spawn } from "child_process";
import path from "path";
import fs from "fs";

function findPrismaEngineEnv(): Record<string, string> {
  const pnpmDir = path.resolve(process.cwd(), "node_modules/.pnpm");
  const env: Record<string, string> = {
    PRISMA_ENGINES_CHECKSUM_IGNORE_MISSING: "1",
  };
  if (fs.existsSync(pnpmDir)) {
    const entries = fs.readdirSync(pnpmDir);
    const engineEntry = entries.find((e) => e.startsWith("@prisma+engines@"));
    if (engineEntry) {
      const engineDir = path.join(pnpmDir, engineEntry, "node_modules/@prisma/engines");
      const queryLib = path.join(engineDir, "query_engine-windows.dll.node");
      const schemaBin = path.join(engineDir, "schema-engine-windows.exe");
      if (fs.existsSync(queryLib)) env.PRISMA_QUERY_ENGINE_LIBRARY = queryLib;
      if (fs.existsSync(schemaBin)) env.PRISMA_SCHEMA_ENGINE_BINARY = schemaBin;
    }
  }
  return env;
}

function runCommandAsync(command: string, env: NodeJS.ProcessEnv): Promise<number> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, {
      stdio: "inherit",
      shell: true,
      env,
    });
    child.on("error", reject);
    child.on("close", (code) => resolve(code ?? 1));
  });
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length === 0) {
    console.error("Usage: tsx scripts/with-local-pg.ts <command...>");
    process.exit(1);
  }

  const dataDir = path.resolve(process.cwd(), ".pglite-data");
  fs.mkdirSync(dataDir, { recursive: true });

  const port = Number(process.env.PG_DEV_PORT ?? 5433);
  const host = "127.0.0.1";

  const db = new PGlite(dataDir);
  await db.waitReady;

  const server = new PGLiteSocketServer({
    db,
    port,
    host,
    maxConnections: 25,
  });

  await server.start();
  console.log(`[with-local-pg] Listening on ${host}:${port}`);

  try {
    const command = args.join(" ");
    const code = await runCommandAsync(command, {
      ...process.env,
      ...findPrismaEngineEnv(),
      DATABASE_URL: `postgresql://postgres:postgres@${host}:${port}/postgres?sslmode=disable&pgbouncer=true`,
    });
    process.exitCode = code;
  } finally {
    await Promise.race([
      (async () => {
        await server.stop();
        await db.close();
      })(),
      new Promise((r) => setTimeout(r, 1500)),
    ]);
    process.exit(process.exitCode ?? 0);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
