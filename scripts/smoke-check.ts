import { spawn } from "child_process";
import path from "path";

try {
  (process as NodeJS.Process & { loadEnvFile?: () => void }).loadEnvFile?.();
} catch {
  // Ignore if .env is absent or env vars are already injected
}

async function waitForServer(url: string) {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(url);
      if (res.ok) return res;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("Timed out waiting for Next.js production server");
}

async function main() {
  const port = 3100;
  const nextBin = path.resolve(process.cwd(), "node_modules/next/dist/bin/next");
  const srv = spawn(process.execPath, [nextBin, "start", "-p", String(port)], {
    stdio: "ignore",
    detached: false,
  });

  try {
    const evRes = await waitForServer(`http://127.0.0.1:${port}/api/events/active`);
    const evData = await evRes.json();
    console.log(
      "GET /api/events/active ->",
      evRes.status,
      evData.event.name,
      "categories:",
      evData.event.categories.length
    );

    const publicRoutes = ["/", "/register", "/student", "/staff/login", "/admin/login"];
    for (const r of publicRoutes) {
      const resp = await fetch(`http://127.0.0.1:${port}${r}`);
      console.log(`GET ${r} -> ${resp.status}`);
      if (resp.status !== 200) throw new Error(`Expected 200 for ${r}, got ${resp.status}`);
    }

    // Verify CSS stylesheet loads on /admin/login
    const loginHtml = await (await fetch(`http://127.0.0.1:${port}/admin/login`)).text();
    const cssMatch = loginHtml.match(/\/_next\/static\/css\/[^"']+\.css/);
    if (!cssMatch?.[0]) throw new Error("Missing compiled CSS link on /admin/login");
    const cssResp = await fetch(`http://127.0.0.1:${port}${cssMatch[0]}`);
    const cssText = await cssResp.text();
    console.log(`GET ${cssMatch[0]} -> ${cssResp.status} (${cssText.length} bytes)`);
    if (cssResp.status !== 200 || !cssText.includes("bg-blue-600")) {
      throw new Error("CSS bundle missing expected compiled Tailwind classes");
    }

    // Verify unauthenticated redirect on /admin/dashboard
    const unauthPage = await fetch(`http://127.0.0.1:${port}/admin/dashboard`, { redirect: "manual" });
    console.log("GET /admin/dashboard (unauthenticated) ->", unauthPage.status);
    if (unauthPage.status !== 307 && unauthPage.status !== 302) {
      throw new Error(`Expected redirect for /admin/dashboard, got ${unauthPage.status}`);
    }

    // Authenticate as Super Admin and verify all 12 admin routes return 200
    const loginRes = await fetch(`http://127.0.0.1:${port}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: process.env.SEED_ADMIN_EMAIL || "admin@enterprenex.local",
        password: process.env.SEED_ADMIN_PASSWORD || "ChangeMeAdmin!2026",
        role: "SUPER_ADMIN",
        rememberMe: true,
      }),
    });
    if (loginRes.status !== 200) throw new Error(`Admin login failed: ${loginRes.status}`);
    const cookie = (loginRes.headers.get("set-cookie") || "").split(";")[0];

    const adminPages = [
      "/admin/dashboard",
      "/admin/students",
      "/admin/registrations",
      "/admin/categories",
      "/admin/payments",
      "/admin/passes",
      "/admin/qr-entry",
      "/admin/staff",
      "/admin/reports",
      "/admin/notifications",
      "/admin/settings",
      "/admin/audit-logs",
    ];

    for (const page of adminPages) {
      const resp = await fetch(`http://127.0.0.1:${port}${page}`, {
        headers: { Cookie: cookie },
      });
      console.log(`GET ${page} (authenticated) -> ${resp.status}`);
      if (resp.status !== 200) throw new Error(`Expected 200 for ${page}, got ${resp.status}`);
    }

    console.log("SMOKE_CHECK_PASSED");
  } finally {
    try {
      srv.kill();
    } catch {
      // ignore
    }
  }
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
