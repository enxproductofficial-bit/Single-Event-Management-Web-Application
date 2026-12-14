import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma, TX_OPTIONS } from "@/lib/prisma";
import { verifyRazorpayWebhookSignature } from "@/lib/razorpay";
import { recordAuditLog } from "@/lib/audit";
import { runInBackground } from "@/lib/background";
import { issueOrEnsurePassForRegistration } from "@/lib/pass-generator";
import { sendEmailNotification } from "@/lib/notifications";

interface RazorpayWebhookPayload {
  event?: string;
  payload?: {
    payment?: {
      entity?: {
        id?: string;
        order_id?: string;
        amount?: number;
        method?: string;
        status?: string;
        error_description?: string;
      };
    };
    refund?: {
      entity?: {
        id?: string;
        payment_id?: string;
        amount?: number;
      };
    };
  };
}

export async function POST(req: NextRequest) {
  try {
    if (!process.env.RAZORPAY_WEBHOOK_SECRET) {
      return NextResponse.json(
        { error: "RAZORPAY_WEBHOOK_SECRET is not configured." },
        { status: 503 }
      );
    }

    const rawBody = await req.text();
    const signature = req.headers.get("x-razorpay-signature") || "";

    if (!signature) {
      return NextResponse.json({ error: "Missing x-razorpay-signature header" }, { status: 400 });
    }

    const valid = verifyRazorpayWebhookSignature({ rawBody, signature });
    if (!valid) {
      await recordAuditLog({
        actorRole: "RAZORPAY_WEBHOOK",
        action: "WEBHOOK_SIGNATURE_INVALID",
        entityType: "WebhookEvent",
        details: { signaturePresent: true },
      });
      return NextResponse.json({ error: "Invalid webhook signature" }, { status: 400 });
    }

    const parsed = JSON.parse(rawBody) as RazorpayWebhookPayload;
    const eventType = parsed.event || "unknown";
    const eventId =
      req.headers.get("x-razorpay-event-id") ||
      crypto.createHash("sha256").update(rawBody).digest("hex");

    // Idempotency check: skip if webhook event was already processed
    const existingWebhook = await prisma.webhookEvent.findUnique({
      where: { eventId },
    });
    if (existingWebhook) {
      return NextResponse.json({ received: true, duplicate: true });
    }

    await prisma.webhookEvent.create({
      data: {
        provider: "razorpay",
        eventId,
        eventType,
        signatureValid: true,
        payload: parsed as unknown as Prisma.InputJsonValue,
      },
    });

    const paymentEntity = parsed.payload?.payment?.entity;
    const refundEntity = parsed.payload?.refund?.entity;

    if ((eventType === "payment.captured" || eventType === "order.paid") && paymentEntity?.order_id) {
      const payment = await prisma.payment.findUnique({
        where: { razorpayOrderId: paymentEntity.order_id },
        include: { registration: { include: { student: true, event: true } } },
      });

      if (payment) {
        if (payment.status !== "SUCCESSFUL") {
          await prisma.$transaction(async (tx) => {
            await tx.payment.update({
              where: { id: payment.id },
              data: {
                razorpayPaymentId: paymentEntity.id ?? payment.razorpayPaymentId,
                method: paymentEntity.method ?? payment.method,
                status: "SUCCESSFUL",
                webhookVerified: true,
                webhookEventId: eventId,
                paidAt: payment.paidAt ?? new Date(),
                rawPayload: parsed as unknown as Prisma.InputJsonValue,
              },
            });
            await tx.registration.update({
              where: { id: payment.registrationId },
              data: { status: "PAID" },
            });
          }, TX_OPTIONS);
        } else if (!payment.webhookVerified) {
          await prisma.payment.update({
            where: { id: payment.id },
            data: {
              webhookVerified: true,
              webhookEventId: eventId,
              method: paymentEntity.method ?? payment.method,
            },
          });
        }

        // Ensures pass is generated even if student closed browser before redirect (Edge Case #2)
        await issueOrEnsurePassForRegistration({
          registrationId: payment.registrationId,
          paymentId: payment.id,
          actorRole: "RAZORPAY_WEBHOOK",
        });

        await runInBackground(`webhook-captured-${eventId}`, async () => {
          await recordAuditLog({
            actorRole: "RAZORPAY_WEBHOOK",
            action: "WEBHOOK_PAYMENT_CAPTURED",
            entityType: "Payment",
            entityId: payment.id,
            details: { eventId, orderId: paymentEntity.order_id, razorpayPaymentId: paymentEntity.id },
          });
        });
      }
    } else if (eventType === "payment.failed" && paymentEntity?.order_id) {
      const payment = await prisma.payment.findUnique({
        where: { razorpayOrderId: paymentEntity.order_id },
        include: { registration: { include: { student: true, event: true } } },
      });
      if (payment && payment.status !== "SUCCESSFUL") {
        await prisma.payment.update({
          where: { id: payment.id },
          data: {
            razorpayPaymentId: paymentEntity.id ?? payment.razorpayPaymentId,
            method: paymentEntity.method ?? payment.method,
            status: "FAILED",
            webhookVerified: true,
            webhookEventId: eventId,
            failureReason: paymentEntity.error_description || "Payment failed at gateway",
            rawPayload: parsed as unknown as Prisma.InputJsonValue,
          },
        });

        if (payment.registration.event.emailEnabled) {
          await runInBackground(`webhook-failed-${eventId}`, async () => {
            await sendEmailNotification({
              registrationId: payment.registrationId,
              toEmail: payment.registration.student.email,
              eventType: "PAYMENT_FAILURE",
              subject: `Payment Failed (${payment.registration.registrationCode}) — ${payment.registration.event.name}`,
              text: `Your payment attempt for ${payment.registration.registrationCode} failed. You can retry payment from the Student Portal.`,
              html: `<p>Hi <strong>${payment.registration.student.fullName}</strong>,</p><p>Your payment attempt for registration <strong>${payment.registration.registrationCode}</strong> did not succeed. Please retry from the Student Portal.</p>`,
            });
          });
        }
      }
    } else if (
      (eventType === "refund.processed" || eventType === "refund.created") &&
      refundEntity?.payment_id
    ) {
      const payment = await prisma.payment.findUnique({
        where: { razorpayPaymentId: refundEntity.payment_id },
      });
      if (payment) {
        const refundInr = (refundEntity.amount ?? 0) / 100;
        const fullAmount = Number(payment.amount);
        const totalRefunded = Number(payment.refundAmount) + refundInr;
        const isFullRefund = totalRefunded >= fullAmount;

        await prisma.$transaction(async (tx) => {
          await tx.payment.update({
            where: { id: payment.id },
            data: {
              refundAmount: totalRefunded,
              refundId: refundEntity.id ?? payment.refundId,
              status: isFullRefund ? "REFUNDED" : "PARTIALLY_REFUNDED",
              refundedAt: new Date(),
            },
          });

          if (isFullRefund) {
            await tx.registration.update({
              where: { id: payment.registrationId },
              data: { status: "REFUNDED" },
            });
            await tx.pass.updateMany({
              where: { registrationId: payment.registrationId, status: "ACTIVE" },
              data: { status: "REFUNDED", cancelledAt: new Date() },
            });
            await tx.qrToken.updateMany({
              where: { registrationId: payment.registrationId, isActive: true },
              data: { isActive: false, revokedAt: new Date() },
            });
          }
        }, TX_OPTIONS);

        await recordAuditLog({
          actorRole: "RAZORPAY_WEBHOOK",
          action: "WEBHOOK_REFUND_PROCESSED",
          entityType: "Payment",
          entityId: payment.id,
          details: { eventId, refundId: refundEntity.id, refundInr, isFullRefund },
        });
      }
    }

    return NextResponse.json({ received: true });
  } catch (err) {
    console.error("[api/webhooks/razorpay] Error:", err);
    return NextResponse.json({ error: "Webhook processing failed" }, { status: 500 });
  }
}
