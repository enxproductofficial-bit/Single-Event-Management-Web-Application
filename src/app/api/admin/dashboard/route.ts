import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";

export async function GET(req: NextRequest) {
  try {
    const auth = await requireRole(req, ["SUPER_ADMIN"]);
    if ("error" in auth) return auth.error;

    const [
      registrations,
      payments,
      passes,
      entryLogs,
      categories,
      recentRegistrations,
      recentTransactions,
    ] = await Promise.all([
      prisma.registration.findMany({
        select: { id: true, status: true, categoryId: true, createdAt: true },
      }),
      prisma.payment.findMany({
        select: { id: true, status: true, amount: true, refundAmount: true, registrationId: true },
      }),
      prisma.pass.findMany({
        where: { status: "ACTIVE" },
        select: { id: true, entryStatus: true },
      }),
      prisma.entryLog.findMany({
        where: { actionTaken: "CHECKED_IN" },
        select: { gateId: true, scannedAt: true },
      }),
      prisma.registrationCategory.findMany({
        orderBy: { sortOrder: "asc" },
        select: { id: true, name: true, capacity: true, feeAmount: true },
      }),
      prisma.registration.findMany({
        orderBy: { createdAt: "desc" },
        take: 8,
        include: {
          student: {
            select: {
              fullName: true,
              email: true,
              mobileNumber: true,
              photoUrl: true,
              collegeName: true,
              department: true,
            },
          },
          category: { select: { name: true } },
          payments: { orderBy: { createdAt: "desc" }, take: 1, select: { status: true } },
        },
      }),
      prisma.payment.findMany({
        orderBy: { createdAt: "desc" },
        take: 8,
        include: {
          registration: {
            select: {
              registrationCode: true,
              student: { select: { fullName: true } },
            },
          },
        },
      }),
    ]);

    const totalRegistrations = registrations.length;
    const successfulPayments = payments.filter((p) => p.status === "SUCCESSFUL").length;
    const pendingPayments = payments.filter((p) => p.status === "CREATED" || p.status === "PENDING").length;
    const failedPayments = payments.filter((p) => p.status === "FAILED").length;

    const netRevenue = payments
      .filter((p) => ["SUCCESSFUL", "PARTIALLY_REFUNDED", "REFUNDED"].includes(p.status))
      .reduce((acc, p) => acc + Number(p.amount) - Number(p.refundAmount), 0);

    const totalRefunded = payments.reduce((acc, p) => acc + Number(p.refundAmount), 0);
    const totalPasses = passes.length;
    const totalCheckIns = passes.filter((p) => p.entryStatus === "CHECKED_IN").length;
    const remainingEntries = Math.max(0, totalPasses - totalCheckIns);

    const trendMap = new Map<string, number>();
    for (const r of registrations) {
      const dateKey = r.createdAt.toISOString().slice(0, 10);
      trendMap.set(dateKey, (trendMap.get(dateKey) ?? 0) + 1);
    }
    const registrationTrends = Array.from(trendMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, count]) => ({ date, count }));

    const regToCat = new Map(registrations.map((r) => [r.id, r.categoryId]));
    const catRevenue = new Map<string, number>();
    for (const p of payments) {
      if (["SUCCESSFUL", "PARTIALLY_REFUNDED", "REFUNDED"].includes(p.status)) {
        const catId = regToCat.get(p.registrationId);
        if (catId) {
          catRevenue.set(catId, (catRevenue.get(catId) ?? 0) + Number(p.amount) - Number(p.refundAmount));
        }
      }
    }

    const categoryBreakdown = categories.map((cat) => {
      const count = registrations.filter(
        (r) => r.categoryId === cat.id && r.status !== "CANCELLED" && r.status !== "REFUNDED"
      ).length;
      return {
        id: cat.id,
        name: cat.name,
        count,
        capacity: cat.capacity,
        revenue: catRevenue.get(cat.id) ?? 0,
      };
    });

    const paymentStatusMap = new Map<string, number>();
    for (const p of payments) {
      paymentStatusMap.set(p.status, (paymentStatusMap.get(p.status) ?? 0) + 1);
    }
    const paymentDistribution = Array.from(paymentStatusMap.entries()).map(([status, count]) => ({
      status,
      count,
    }));

    const gateMap = new Map<string, number>();
    const dailyCheckInMap = new Map<string, number>();
    for (const l of entryLogs) {
      gateMap.set(l.gateId, (gateMap.get(l.gateId) ?? 0) + 1);
      const dayKey = l.scannedAt.toISOString().slice(0, 10);
      dailyCheckInMap.set(dayKey, (dailyCheckInMap.get(dayKey) ?? 0) + 1);
    }
    const gateCheckIns = Array.from(gateMap.entries()).map(([gateId, count]) => ({
      gateId,
      count,
    }));
    const dailyCheckIns = Array.from(dailyCheckInMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, count]) => ({ date, count }));

    return NextResponse.json({
      kpis: {
        totalRegistrations,
        successfulPayments,
        pendingPayments,
        failedPayments,
        totalRevenue: netRevenue,
        totalRefunded,
        totalPasses,
        totalCheckIns,
        remainingEntries,
      },
      charts: {
        registrationTrends,
        categoryBreakdown,
        paymentDistribution,
        gateCheckIns,
        dailyCheckIns,
      },
      recentRegistrations: recentRegistrations.map((r) => ({
        id: r.id,
        registrationCode: r.registrationCode,
        status: r.status,
        feeSnapshot: Number(r.feeSnapshot),
        createdAt: r.createdAt,
        student: r.student,
        categoryName: r.category.name,
        paymentStatus: r.payments[0]?.status ?? "UNPAID",
      })),
      recentTransactions: recentTransactions.map((p) => ({
        id: p.id,
        internalPaymentId: p.internalPaymentId,
        razorpayPaymentId: p.razorpayPaymentId,
        studentName: p.registration.student.fullName,
        registrationCode: p.registration.registrationCode,
        amount: Number(p.amount),
        method: p.method || "Razorpay",
        status: p.status,
        transactionDate: p.paidAt ?? p.createdAt,
      })),
    });
  } catch (err) {
    console.error("[api/admin/dashboard] Error:", err);
    return NextResponse.json({ error: "Failed to load dashboard metrics" }, { status: 500 });
  }
}
