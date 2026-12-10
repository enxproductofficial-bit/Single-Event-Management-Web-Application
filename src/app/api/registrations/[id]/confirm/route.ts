import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getClientIp, requireRole } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireRole(req, ["SUPER_ADMIN", "STUDENT"]);
    if ("error" in auth) return auth.error;

    const { id } = await context.params;
    const reg = await prisma.registration.findUnique({ where: { id } });
    if (!reg) {
      return NextResponse.json({ error: "Registration not found" }, { status: 404 });
    }
    if (auth.session.role === "STUDENT" && reg.studentId !== auth.session.sub) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    if (reg.status === "CANCELLED" || reg.status === "REFUNDED") {
      return NextResponse.json({ error: "Registration cannot be confirmed." }, { status: 400 });
    }

    const updated = await prisma.registration.update({
      where: { id: reg.id },
      data: {
        status: reg.status === "DRAFT" ? "CONFIRMED" : reg.status,
        confirmedAt: reg.confirmedAt ?? new Date(),
        termsAccepted: true,
      },
    });

    await recordAuditLog({
      actorRole: auth.session.role,
      actorId: auth.session.sub,
      actorEmail: auth.session.email,
      action: "REGISTRATION_CONFIRMED",
      entityType: "Registration",
      entityId: reg.id,
      ipAddress: getClientIp(req),
    });

    return NextResponse.json({
      registration: {
        ...updated,
        feeSnapshot: Number(updated.feeSnapshot),
      },
    });
  } catch (err) {
    console.error("[api/registrations/[id]/confirm] Error:", err);
    return NextResponse.json({ error: "Failed to confirm registration" }, { status: 500 });
  }
}
