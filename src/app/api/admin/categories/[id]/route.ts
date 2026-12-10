import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getClientIp, requireRole } from "@/lib/auth";
import { updateCategorySchema } from "@/lib/validators";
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
    const parsed = updateCategorySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid category update" },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const updated = await prisma.registrationCategory.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.feeAmount !== undefined ? { feeAmount: input.feeAmount } : {}),
        ...(input.capacity !== undefined ? { capacity: input.capacity } : {}),
        ...(input.opensAt !== undefined ? { opensAt: input.opensAt ? new Date(input.opensAt) : null } : {}),
        ...(input.closesAt !== undefined ? { closesAt: input.closesAt ? new Date(input.closesAt) : null } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
      },
    });

    await recordAuditLog({
      actorRole: "SUPER_ADMIN",
      actorId: auth.session.sub,
      actorEmail: auth.session.email,
      action: "CATEGORY_UPDATED",
      entityType: "RegistrationCategory",
      entityId: updated.id,
      details: { updatedFields: Object.keys(input), feeAmount: Number(updated.feeAmount) },
      ipAddress: getClientIp(req),
    });

    return NextResponse.json({ category: { ...updated, feeAmount: Number(updated.feeAmount) } });
  } catch (err) {
    console.error("[api/admin/categories/[id] PATCH] Error:", err);
    return NextResponse.json({ error: "Failed to update category" }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireRole(req, ["SUPER_ADMIN"]);
    if ("error" in auth) return auth.error;

    const { id } = await context.params;
    const regCount = await prisma.registration.count({ where: { categoryId: id } });

    if (regCount > 0) {
      const deactivated = await prisma.registrationCategory.update({
        where: { id },
        data: { isActive: false },
      });
      await recordAuditLog({
        actorRole: "SUPER_ADMIN",
        actorId: auth.session.sub,
        actorEmail: auth.session.email,
        action: "CATEGORY_DEACTIVATED",
        entityType: "RegistrationCategory",
        entityId: id,
        ipAddress: getClientIp(req),
      });
      return NextResponse.json({
        ok: true,
        softDeleted: true,
        category: { ...deactivated, feeAmount: Number(deactivated.feeAmount) },
      });
    }

    await prisma.registrationCategory.delete({ where: { id } });
    await recordAuditLog({
      actorRole: "SUPER_ADMIN",
      actorId: auth.session.sub,
      actorEmail: auth.session.email,
      action: "CATEGORY_DELETED",
      entityType: "RegistrationCategory",
      entityId: id,
      ipAddress: getClientIp(req),
    });
    return NextResponse.json({ ok: true, softDeleted: false });
  } catch (err) {
    console.error("[api/admin/categories/[id] DELETE] Error:", err);
    return NextResponse.json({ error: "Failed to delete category" }, { status: 500 });
  }
}
