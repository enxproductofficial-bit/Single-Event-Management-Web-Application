import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getClientIp, requireRole } from "@/lib/auth";
import { categorySchema } from "@/lib/validators";
import { recordAuditLog } from "@/lib/audit";

export async function GET(req: NextRequest) {
  const auth = await requireRole(req, ["SUPER_ADMIN"]);
  if ("error" in auth) return auth.error;

  const categories = await prisma.registrationCategory.findMany({
    orderBy: { sortOrder: "asc" },
    include: {
      _count: {
        select: { registrations: true },
      },
    },
  });

  return NextResponse.json({
    categories: categories.map((c) => ({
      ...c,
      feeAmount: Number(c.feeAmount),
    })),
  });
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireRole(req, ["SUPER_ADMIN"]);
    if ("error" in auth) return auth.error;

    const event = await prisma.event.findFirst({ where: { isActive: true } });
    if (!event) {
      return NextResponse.json({ error: "No active event found" }, { status: 404 });
    }

    const body = await req.json();
    const parsed = categorySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid category payload" },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const slug = input.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");

    const created = await prisma.registrationCategory.create({
      data: {
        eventId: event.id,
        name: input.name,
        slug: `${slug}-${Date.now().toString(36).slice(-4)}`,
        description: input.description,
        feeAmount: input.feeAmount,
        capacity: input.capacity,
        opensAt: input.opensAt ? new Date(input.opensAt) : null,
        closesAt: input.closesAt ? new Date(input.closesAt) : null,
        isActive: input.isActive ?? true,
        sortOrder: input.sortOrder ?? 10,
      },
    });

    await recordAuditLog({
      actorRole: "SUPER_ADMIN",
      actorId: auth.session.sub,
      actorEmail: auth.session.email,
      action: "CATEGORY_CREATED",
      entityType: "RegistrationCategory",
      entityId: created.id,
      details: { name: created.name, feeAmount: Number(created.feeAmount), capacity: created.capacity },
      ipAddress: getClientIp(req),
    });

    return NextResponse.json({ category: { ...created, feeAmount: Number(created.feeAmount) } }, { status: 201 });
  } catch (err) {
    console.error("[api/admin/categories POST] Error:", err);
    return NextResponse.json({ error: "Failed to create category" }, { status: 500 });
  }
}
