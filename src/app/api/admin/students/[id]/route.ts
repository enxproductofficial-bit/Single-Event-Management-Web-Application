import { NextRequest, NextResponse } from "next/server";
import { prisma, TX_OPTIONS } from "@/lib/prisma";
import { getClientIp, requireRole } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";
import { issueOrEnsurePassForRegistration } from "@/lib/pass-generator";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireRole(req, ["SUPER_ADMIN"]);
    if ("error" in auth) return auth.error;

    const { id } = await context.params;
    const body = await req.json();
    const action = String(body.action || "");
    const ip = getClientIp(req);

    const reg = await prisma.registration.findUnique({ where: { id } });
    if (!reg) {
      return NextResponse.json({ error: "Registration not found" }, { status: 404 });
    }

    if (action === "CANCEL") {
      const reason = String(body.reason || "Cancelled by Super Admin");
      await prisma.$transaction(async (tx) => {
        await tx.registration.update({
          where: { id: reg.id },
          data: { status: "CANCELLED", cancelledAt: new Date(), cancellationReason: reason },
        });
        await tx.pass.updateMany({
          where: { registrationId: reg.id, status: "ACTIVE" },
          data: { status: "CANCELLED", cancelledAt: new Date() },
        });
        await tx.qrToken.updateMany({
          where: { registrationId: reg.id, isActive: true },
          data: { isActive: false, revokedAt: new Date() },
        });
      }, TX_OPTIONS);

      await recordAuditLog({
        actorRole: "SUPER_ADMIN",
        actorId: auth.session.sub,
        actorEmail: auth.session.email,
        action: "REGISTRATION_CANCELLED",
        entityType: "Registration",
        entityId: reg.id,
        details: { reason },
        ipAddress: ip,
      });

      return NextResponse.json({ ok: true, status: "CANCELLED" });
    }

    if (action === "RESTORE_PAID") {
      const verifiedPayment = await prisma.payment.findFirst({
        where: { registrationId: reg.id, status: "SUCCESSFUL" },
        orderBy: { paidAt: "desc" },
      });
      if (!verifiedPayment || Number(verifiedPayment.refundAmount) > 0) {
        return NextResponse.json(
          { error: "Cannot restore pass without an unrefunded verified successful payment." },
          { status: 400 }
        );
      }

      await prisma.registration.update({
        where: { id: reg.id },
        data: {
          status: "PAID",
          cancelledAt: null,
          cancellationReason: null,
        },
      });

      const pass = await issueOrEnsurePassForRegistration({
        registrationId: reg.id,
        paymentId: verifiedPayment.id,
        actorRole: "SUPER_ADMIN",
        actorId: auth.session.sub,
        actorEmail: auth.session.email,
      });

      await recordAuditLog({
        actorRole: "SUPER_ADMIN",
        actorId: auth.session.sub,
        actorEmail: auth.session.email,
        action: "REGISTRATION_RESTORED_PAID",
        entityType: "Registration",
        entityId: reg.id,
        details: { passCode: pass.passCode, paymentId: verifiedPayment.id },
        ipAddress: ip,
      });

      return NextResponse.json({
        ok: true,
        status: "PAID",
        passId: pass.id,
        passCode: pass.passCode,
      });
    }

    if (action === "TOGGLE_EDIT_UNLOCK") {
      const updated = await prisma.registration.update({
        where: { id: reg.id },
        data: { profileEditUnlocked: Boolean(body.unlocked) },
      });
      await recordAuditLog({
        actorRole: "SUPER_ADMIN",
        actorId: auth.session.sub,
        actorEmail: auth.session.email,
        action: "PROFILE_EDIT_ACCESS_CHANGED",
        entityType: "Registration",
        entityId: reg.id,
        details: { profileEditUnlocked: updated.profileEditUnlocked },
        ipAddress: ip,
      });
      return NextResponse.json({ ok: true, profileEditUnlocked: updated.profileEditUnlocked });
    }

    return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
  } catch (err) {
    console.error("[api/admin/students/[id]] Error:", err);
    return NextResponse.json({ error: "Failed to perform admin action" }, { status: 500 });
  }
}
