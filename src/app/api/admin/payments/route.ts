import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import type { Prisma } from "@prisma/client";

export async function GET(req: NextRequest) {
  try {
    const auth = await requireRole(req, ["SUPER_ADMIN"]);
    if ("error" in auth) return auth.error;

    const search = req.nextUrl.searchParams.get("search")?.trim() || "";
    const status = req.nextUrl.searchParams.get("status")?.trim() || "";
    const page = Math.max(1, Number(req.nextUrl.searchParams.get("page") || 1));
    const pageSize = Math.min(100, Math.max(5, Number(req.nextUrl.searchParams.get("pageSize") || 20)));

    const where: Prisma.PaymentWhereInput = {
      ...(status ? { status: status as never } : {}),
      ...(search
        ? {
            OR: [
              { internalPaymentId: { contains: search, mode: "insensitive" } },
              { razorpayOrderId: { contains: search, mode: "insensitive" } },
              { razorpayPaymentId: { contains: search, mode: "insensitive" } },
              { registration: { registrationCode: { contains: search, mode: "insensitive" } } },
              { registration: { student: { fullName: { contains: search, mode: "insensitive" } } } },
            ],
          }
        : {}),
    };

    const [total, items] = await Promise.all([
      prisma.payment.count({ where }),
      prisma.payment.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          registration: {
            include: {
              student: { select: { fullName: true, email: true, mobileNumber: true } },
              category: { select: { name: true } },
            },
          },
        },
      }),
    ]);

    return NextResponse.json({
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
      items: items.map((p) => ({
        ...p,
        amount: Number(p.amount),
        refundAmount: Number(p.refundAmount),
        rawPayload: undefined,
      })),
    });
  } catch (err) {
    console.error("[api/admin/payments] Error:", err);
    return NextResponse.json({ error: "Failed to load payments" }, { status: 500 });
  }
}
