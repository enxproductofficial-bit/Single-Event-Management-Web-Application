import { after } from "next/server";

/**
 * Schedules post-response work with Next.js `after()` inside live HTTP requests.
 * Outside a Next.js request scope (e.g. Vitest or CLI scripts), awaits inline so
 * no floating database promises outlive the caller.
 */
export async function runInBackground(label: string, task: () => Promise<void>): Promise<void> {
  const execute = async () => {
    try {
      await task();
    } catch (err) {
      console.error(`[background:${label}] Error:`, err);
    }
  };

  if (process.env.VITEST) {
    await execute();
    return;
  }

  try {
    after(execute);
  } catch {
    await execute();
  }
}
