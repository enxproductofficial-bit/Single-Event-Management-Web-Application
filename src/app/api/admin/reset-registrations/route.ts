import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma, TX_OPTIONS } from "@/lib/prisma";
import { getClientIp, requireRole, verifyPassword } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";

const resetSchema = z.object({
  password: z.string().min(6, "Super Admin password is required"),
  confirmText: z.literal("RESET FR26-000001", {
    message: 'Type "RESET FR26-000001" to confirm clearing all registration data',
  }),
});

export async function POST(req: NextRequest) {
  try {
    const auth = await requireRole(req, ["SUPER_ADMIN"]);
    if ("error" in auth) return auth.error;

    const body = await req.json();
    const parsed = resetSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid reset confirmation" },
        { status: 400 }
      );
    }

    const admin = await prisma.admin.findUnique({ where: { id: auth.session.sub } });
    if (!admin || !admin.isActive) {
      return NextResponse.json({ error: "Admin account not found or inactive" }, { status: 403 });
    }

    const validPassword = await verifyPassword(parsed.data.password, admin.passwordHash);
    if (!validPassword) {
      return NextResponse.json({ error: "Incorrect Super Admin password." }, { status: 403 });
    }

    const counts = await prisma.$transaction(async (tx) => {
      const entryLogs = await tx.entryLog.deleteMany({});
      const qrTokens = await tx.qrToken.deleteMany({});
      const passes = await tx.pass.deleteMany({});
      const notifications = await tx.notification.deleteMany({});
      const webhookEvents = await tx.webhookEvent.deleteMany({});
      const payments = await tx.payment.deleteMany({});
      const registrations = await tx.registration.deleteMany({});
      const students = await tx.student.deleteMany({});
      const otps = await tx.otpVerification.deleteMany({});
      const auditLogs = await tx.auditLog.deleteMany({});

      return {
        entryLogs: entryLogs.count,
        qrTokens: qrTokens.count,
        passes: passes.count,
        notifications: notifications.count,
        webhookEvents: webhookEvents.count,
        payments: payments.count,
        registrations: registrations.count,
        students: students.count,
        otps: otps.count,
        auditLogs: auditLogs.count,
      };
    }, TX_OPTIONS);

    await recordAuditLog({
      actorRole: "SUPER_ADMIN",
      actorId: admin.id,
      actorEmail: admin.email,
      action: "TEST_DATA_RESET",
      entityType: "System",
      details: {
        deleted: counts,
        nextRegistrationCode: "FR26-000001",
      },
      ipAddress: getClientIp(req),
    });

    revalidatePath("/");

    return NextResponse.json({
      reset: true,
      nextRegistrationCode: "FR26-000001",
      deleted: counts,
    });
  } catch (err) {
    console.error("[api/admin/reset-registrations] Error:", err);
    return NextResponse.json({ error: "Failed to reset registration data" }, { status: 500 });
  }
}
