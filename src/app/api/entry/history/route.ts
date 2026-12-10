import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";

export async function GET(req: NextRequest) {
  try {
    const auth = await requireRole(req, ["EVENT_STAFF", "SUPER_ADMIN"]);
    if ("error" in auth) return auth.error;

    const gateFilter = req.nextUrl.searchParams.get("gate")?.trim() || undefined;
    const limit = Math.min(100, Math.max(10, Number(req.nextUrl.searchParams.get("limit") || 50)));

    const [logs, totalActivePasses, checkedInPasses, allLogsForGates] = await Promise.all([
      prisma.entryLog.findMany({
        where: gateFilter ? { gateId: gateFilter } : undefined,
        include: {
          staff: { select: { id: true, name: true, staffCode: true, assignedGate: true } },
          pass: {
            include: {
              registration: {
                include: {
                  student: { select: { fullName: true, photoUrl: true, department: true } },
                  category: { select: { name: true } },
                },
              },
            },
          },
        },
        orderBy: { scannedAt: "desc" },
        take: limit,
      }),
      prisma.pass.count({ where: { status: "ACTIVE" } }),
      prisma.pass.count({ where: { status: "ACTIVE", entryStatus: "CHECKED_IN" } }),
      prisma.entryLog.findMany({
        where: { actionTaken: "CHECKED_IN" },
        select: { gateId: true },
      }),
    ]);

    const gateCountsMap = new Map<string, number>();
    for (const row of allLogsForGates) {
      gateCountsMap.set(row.gateId, (gateCountsMap.get(row.gateId) ?? 0) + 1);
    }

    return NextResponse.json({
      stats: {
        totalActivePasses,
        checkedInPasses,
        remainingEntries: Math.max(0, totalActivePasses - checkedInPasses),
        gateWiseCounts: Array.from(gateCountsMap.entries()).map(([gateId, count]) => ({
          gateId,
          count,
        })),
      },
      logs,
    });
  } catch (err) {
    console.error("[api/entry/history] Error:", err);
    return NextResponse.json({ error: "Failed to load entry history" }, { status: 500 });
  }
}
