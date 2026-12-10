import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getClientIp, hashPassword, requireRole } from "@/lib/auth";
import { createStaffSchema } from "@/lib/validators";
import { recordAuditLog } from "@/lib/audit";

export async function GET(req: NextRequest) {
  const auth = await requireRole(req, ["SUPER_ADMIN"]);
  if ("error" in auth) return auth.error;

  const staff = await prisma.staff.findMany({
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      staffCode: true,
      name: true,
      email: true,
      phone: true,
      assignedGate: true,
      isActive: true,
      lastLoginAt: true,
      createdAt: true,
      _count: { select: { entryLogs: true } },
    },
  });
  return NextResponse.json({ staff });
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireRole(req, ["SUPER_ADMIN"]);
    if ("error" in auth) return auth.error;

    const body = await req.json();
    const parsed = createStaffSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid staff details" },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const existing = await prisma.staff.findUnique({ where: { email: input.email } });
    if (existing) {
      return NextResponse.json({ error: "Staff email already exists" }, { status: 409 });
    }

    const total = await prisma.staff.count();
    const staffCode = `STF-${String(total + 1).padStart(3, "0")}`;
    const passwordHash = await hashPassword(input.password);

    const created = await prisma.staff.create({
      data: {
        staffCode,
        name: input.name,
        email: input.email,
        phone: input.phone || null,
        passwordHash,
        assignedGate: input.assignedGate,
        isActive: true,
      },
      select: {
        id: true,
        staffCode: true,
        name: true,
        email: true,
        phone: true,
        assignedGate: true,
        isActive: true,
        createdAt: true,
      },
    });

    await recordAuditLog({
      actorRole: "SUPER_ADMIN",
      actorId: auth.session.sub,
      actorEmail: auth.session.email,
      action: "STAFF_CREATED",
      entityType: "Staff",
      entityId: created.id,
      details: { staffCode: created.staffCode, assignedGate: created.assignedGate },
      ipAddress: getClientIp(req),
    });

    return NextResponse.json({ staff: created }, { status: 201 });
  } catch (err) {
    console.error("[api/admin/staff POST] Error:", err);
    return NextResponse.json({ error: "Failed to create staff account" }, { status: 500 });
  }
}
