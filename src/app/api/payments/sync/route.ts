import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma, TX_OPTIONS } from "@/lib/prisma";
import { getClientIp, requireRole } from "@/lib/auth";
import { getRazorpayClient, isRazorpayConfigured } from "@/lib/razorpay";
import { recordAuditLog } from "@/lib/audit";
import { runInBackground } from "@/lib/background";
import { formatPassForClient, issueOrEnsurePassForRegistration } from "@/lib/pass-generator";
import { sendEmailNotification, sendWhatsAppNotification } from "@/lib/notifications";

const syncSchema = z.object({
  paymentId: z.string().trim().optional(),
  registrationId: z.string().trim().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const auth = await requireRole(req, ["SUPER_ADMIN", "STUDENT"]);
    if ("error" in auth) return auth.error;

    const body = await req.json();
    const parsed = syncSchema.safeParse(body);
    if (!parsed.success || (!parsed.data.paymentId && !parsed.data.registrationId)) {
      return NextResponse.json(
        { error: "paymentId or registrationId is required" },
        { status: 400 }
      );
    }

    const { paymentId, registrationId } = parsed.data;
    const ip = getClientIp(req);

    const payment = await prisma.payment.findFirst({
      where: paymentId
        ? { OR: [{ id: paymentId }, { internalPaymentId: paymentId }, { razorpayOrderId: paymentId }] }
        : { registrationId },
      orderBy: { createdAt: "desc" },
      include: {
        registration: {
          include: {
            student: true,
            event: true,
          },
        },
      },
    });

    if (!payment) {
      return NextResponse.json(
        { synced: false, status: "UNPAID", message: "No payment order has been initiated yet." },
        { status: 200 }
      );
    }

    if (auth.session.role === "STUDENT" && payment.registration.studentId !== auth.session.sub) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // Already marked successful — ensure digital pass exists and return it
    if (payment.status === "SUCCESSFUL") {
      const pass = await issueOrEnsurePassForRegistration({
        registrationId: payment.registrationId,
        paymentId: payment.id,
        actorRole: auth.session.role,
        actorId: auth.session.sub,
        actorEmail: auth.session.email,
      });
      const activePass = await formatPassForClient(pass);
      return NextResponse.json({
        synced: true,
        status: "SUCCESSFUL",
        paymentId: payment.id,
        passId: pass.id,
        passCode: pass.passCode,
        activePass,
      });
    }

    if (!payment.razorpayOrderId || !isRazorpayConfigured()) {
      return NextResponse.json(
        { error: "Razorpay order ID or server credentials are missing for this record." },
        { status: 400 }
      );
    }

    const razorpay = getRazorpayClient();
    const orderPayments = await razorpay.orders.fetchPayments(payment.razorpayOrderId);
    const items = orderPayments.items ?? [];

    const captured = items.find((item) => item.status === "captured");
    if (captured) {
      const updatedPayment = await prisma.$transaction(async (tx) => {
        const p = await tx.payment.update({
          where: { id: payment.id },
          data: {
            razorpayPaymentId: captured.id,
            method: captured.method ?? payment.method,
            status: "SUCCESSFUL",
            failureReason: null,
            paidAt: payment.paidAt ?? new Date(),
          },
        });
        await tx.registration.update({
          where: { id: payment.registrationId },
          data: { status: "PAID" },
        });
        return p;
      }, TX_OPTIONS);

      const pass = await issueOrEnsurePassForRegistration({
        registrationId: payment.registrationId,
        paymentId: updatedPayment.id,
        actorRole: auth.session.role,
        actorId: auth.session.sub,
        actorEmail: auth.session.email,
      });
      const activePass = await formatPassForClient(pass);

      await runInBackground(`sync-${updatedPayment.internalPaymentId}`, async () => {
        await recordAuditLog({
          actorRole: auth.session.role,
          actorId: auth.session.sub,
          actorEmail: auth.session.email,
          action: "PAYMENT_VERIFIED_SYNC",
          entityType: "Payment",
          entityId: updatedPayment.id,
          details: {
            razorpayOrderId: payment.razorpayOrderId,
            razorpayPaymentId: captured.id,
            amount: Number(updatedPayment.amount),
          },
          ipAddress: ip,
        });

        if (payment.registration.event.emailEnabled) {
          await sendEmailNotification({
            registrationId: payment.registrationId,
            toEmail: payment.registration.student.email,
            eventType: "PAYMENT_SUCCESS",
            subject: `Payment Receipt (${updatedPayment.internalPaymentId}) — ${payment.registration.event.name}`,
            text: `Payment of INR ${Number(updatedPayment.amount)} for ${payment.registration.registrationCode} was verified. Pass ID: ${pass.passCode}.`,
            html: `<p>Hi <strong>${payment.registration.student.fullName}</strong>,</p><p>Your payment of <strong>INR ${Number(updatedPayment.amount)}</strong> (${updatedPayment.internalPaymentId}) has been verified. Your pass <strong>${pass.passCode}</strong> is active.</p>`,
          });
        }

        await sendWhatsAppNotification({
          registrationId: payment.registrationId,
          toPhone: payment.registration.student.mobileNumber,
          eventType: "PAYMENT_SUCCESS",
          message: `Payment of INR ${Number(updatedPayment.amount)} confirmed for ${payment.registration.registrationCode}. Pass ${pass.passCode} is ready.`,
          eventWhatsAppEnabled: payment.registration.event.whatsappEnabled,
        });
      });

      return NextResponse.json({
        synced: true,
        status: "SUCCESSFUL",
        paymentId: updatedPayment.id,
        passId: pass.id,
        passCode: pass.passCode,
        activePass,
      });
    }

    const sortedAttempts = [...items].sort((a, b) => (b.created_at ?? 0) - (a.created_at ?? 0));
    const latestAttempt = sortedAttempts[0];

    if (latestAttempt && (latestAttempt.status === "created" || latestAttempt.status === "authorized")) {
      return NextResponse.json({
        synced: true,
        status: "PENDING",
        inProgress: true,
        message: "UPI confirmation is still in progress with Razorpay. Checking automatically...",
      });
    }

    const latestFailed = sortedAttempts.find((item) => item.status === "failed");

    if (latestFailed) {
      const reason =
        latestFailed.error_description ||
        latestFailed.error_reason ||
        "Payment attempt failed at Razorpay.";
      await prisma.payment.update({
        where: { id: payment.id },
        data: {
          razorpayPaymentId: latestFailed.id,
          method: latestFailed.method ?? payment.method,
          status: "FAILED",
          failureReason: reason,
        },
      });
      await recordAuditLog({
        actorRole: auth.session.role,
        actorId: auth.session.sub,
        actorEmail: auth.session.email,
        action: "PAYMENT_SYNC_FAILED",
        entityType: "Payment",
        entityId: payment.id,
        details: {
          razorpayOrderId: payment.razorpayOrderId,
          razorpayPaymentId: latestFailed.id,
          reason,
        },
        ipAddress: ip,
      });

      return NextResponse.json({
        synced: true,
        status: "FAILED",
        failureReason: reason,
      });
    }

    return NextResponse.json({
      synced: true,
      status: payment.status,
      message: "No captured or failed payment attempt found for this Razorpay order yet.",
    });
  } catch (err) {
    console.error("[api/payments/sync] Error:", err);
    return NextResponse.json({ error: "Failed to sync payment status with Razorpay" }, { status: 500 });
  }
}
