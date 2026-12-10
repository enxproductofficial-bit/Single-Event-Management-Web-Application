import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import type { Prisma } from "@prisma/client";

export async function GET(req: NextRequest) {
  try {
    const auth = await requireRole(req, ["SUPER_ADMIN"]);
    if ("error" in auth) return auth.error;

    const search = req.nextUrl.searchParams.get("search")?.trim() || "";
    const categoryId = req.nextUrl.searchParams.get("categoryId")?.trim() || "";
    const department = req.nextUrl.searchParams.get("department")?.trim() || "";
    const className = req.nextUrl.searchParams.get("className")?.trim() || "";
    const paymentStatus = req.nextUrl.searchParams.get("paymentStatus")?.trim() || "";
    const passStatus = req.nextUrl.searchParams.get("passStatus")?.trim() || "";
    const sortBy = req.nextUrl.searchParams.get("sortBy") || "createdAt";
    const sortDir = req.nextUrl.searchParams.get("sortDir") === "asc" ? "asc" : "desc";
    const page = Math.max(1, Number(req.nextUrl.searchParams.get("page") || 1));
    const pageSize = Math.min(100, Math.max(5, Number(req.nextUrl.searchParams.get("pageSize") || 20)));

    const where: Prisma.RegistrationWhereInput = {
      ...(categoryId ? { categoryId } : {}),
      ...(search
        ? {
            OR: [
              { registrationCode: { contains: search, mode: "insensitive" } },
              { student: { fullName: { contains: search, mode: "insensitive" } } },
              { student: { email: { contains: search, mode: "insensitive" } } },
              { student: { mobileNumber: { contains: search } } },
              { student: { rollNumber: { contains: search, mode: "insensitive" } } },
            ],
          }
        : {}),
      ...(department || className
        ? {
            student: {
              ...(department ? { department: { contains: department, mode: "insensitive" } } : {}),
              ...(className ? { className: { contains: className, mode: "insensitive" } } : {}),
            },
          }
        : {}),
      ...(paymentStatus
        ? {
            payments: { some: { status: paymentStatus as never } },
          }
        : {}),
      ...(passStatus
        ? {
            passes: { some: { status: passStatus as never } },
          }
        : {}),
    };

    const orderBy: Prisma.RegistrationOrderByWithRelationInput =
      sortBy === "registrationCode"
        ? { registrationCode: sortDir }
        : sortBy === "status"
          ? { status: sortDir }
          : sortBy === "feeSnapshot"
            ? { feeSnapshot: sortDir }
            : { createdAt: sortDir };

    const [total, items] = await Promise.all([
      prisma.registration.count({ where }),
      prisma.registration.findMany({
        where,
        orderBy,
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          student: true,
          category: { select: { id: true, name: true } },
          payments: { orderBy: { createdAt: "desc" }, take: 1 },
          passes: {
            where: { status: { in: ["ACTIVE", "CANCELLED", "REFUNDED"] } },
            orderBy: { version: "desc" },
            take: 1,
          },
        },
      }),
    ]);

    return NextResponse.json({
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
      items: items.map((r) => ({
        ...r,
        feeSnapshot: Number(r.feeSnapshot),
        latestPayment: r.payments[0]
          ? { ...r.payments[0], amount: Number(r.payments[0].amount), refundAmount: Number(r.payments[0].refundAmount), rawPayload: undefined }
          : null,
        activePass: r.passes[0] ?? null,
      })),
    });
  } catch (err) {
    console.error("[api/admin/students] Error:", err);
    return NextResponse.json({ error: "Failed to load student registrations" }, { status: 500 });
  }
}
