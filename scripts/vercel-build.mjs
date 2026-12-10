import { execSync } from "node:child_process";

function run(cmd) {
  console.log(`[vercel-build] Running: ${cmd}`);
  execSync(cmd, { stdio: "inherit", env: process.env });
}

if (!process.env.DATABASE_URL && process.env.DATABASE_URL_POOLED) {
  process.env.DATABASE_URL = process.env.DATABASE_URL_POOLED;
}

run("pnpm exec prisma generate");

if (process.env.DATABASE_URL) {
  run("pnpm exec prisma migrate deploy");
  run("pnpm exec tsx prisma/seed.ts");
} else {
  console.log("[vercel-build] Skipping prisma migrate deploy & seed (DATABASE_URL is not configured yet).");
}

run("pnpm exec next build --webpack");
