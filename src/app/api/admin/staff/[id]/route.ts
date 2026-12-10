import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getClientIp, hashPassword, requireRole } from "@/lib/auth";
import { updateStaffSchema } from "@/lib/validators";
import { recordAuditLog } from "@/lib/audit";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireRole(req, ["SUPER_ADMIN"]);
    if ("error" in auth) return auth.error;

    const { id } = await context.params;
    const body = await req.json();
    const parsed = updateStaffSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid staff update" },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const passwordHash = input.password ? await hashPassword(input.password) : undefined;

    const updated = await prisma.staff.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.phone !== undefined ? { phone: input.phone } : {}),
        ...(input.assignedGate !== undefined ? { assignedGate: input.assignedGate } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        ...(passwordHash ? { passwordHash } : {}),
      },
      select: {
        id: true,
        staffCode: true,
        name: true,
        email: true,
        phone: true,
        assignedGate: true,
        isActive: true,
        lastLoginAt: true,
      },
    });

    await recordAuditLog({
      actorRole: "SUPER_ADMIN",
      actorId: auth.session.sub,
      actorEmail: auth.session.email,
      action: "STAFF_UPDATED",
      entityType: "Staff",
      entityId: updated.id,
      details: { updatedFields: Object.keys(input), isActive: updated.isActive },
      ipAddress: getClientIp(req),
    });

    return NextResponse.json({ staff: updated });
  } catch (err) {
    console.error("[api/admin/staff/[id] PATCH] Error:", err);
    return NextResponse.json({ error: "Failed to update staff account" }, { status: 500 });
  }
}
