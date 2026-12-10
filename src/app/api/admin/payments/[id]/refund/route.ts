import { NextRequest, NextResponse } from "next/server";
import { prisma, TX_OPTIONS } from "@/lib/prisma";
import { getClientIp, requireRole } from "@/lib/auth";
import { getRazorpayClient, isRazorpayConfigured } from "@/lib/razorpay";
import { recordAuditLog } from "@/lib/audit";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireRole(req, ["SUPER_ADMIN"]);
    if ("error" in auth) return auth.error;

    const { id } = await context.params;
    const body = await req.json();
    const refundAmountInr = body.amount !== undefined ? Number(body.amount) : null;
    const reason = String(body.reason || "Refund initiated by Super Admin");
    const ip = getClientIp(req);

    const payment = await prisma.payment.findUnique({ where: { id } });
    if (!payment) {
      return NextResponse.json({ error: "Payment record not found" }, { status: 404 });
    }
    if (!["SUCCESSFUL", "PARTIALLY_REFUNDED"].includes(payment.status)) {
      return NextResponse.json(
        { error: "Only successful or partially refunded payments can be refunded." },
        { status: 400 }
      );
    }

    const paidAmount = Number(payment.amount);
    const alreadyRefunded = Number(payment.refundAmount);
    const remainingRefundable = paidAmount - alreadyRefunded;
    const targetRefund = refundAmountInr ?? remainingRefundable;

    if (targetRefund <= 0 || targetRefund > remainingRefundable) {
      return NextResponse.json(
        { error: `Invalid refund amount. Maximum refundable is INR ${remainingRefundable}.` },
        { status: 400 }
      );
    }

    if (!payment.razorpayPaymentId) {
      return NextResponse.json(
        { error: "Cannot refund: payment does not have a verified Razorpay Payment ID." },
        { status: 400 }
      );
    }
    if (!isRazorpayConfigured()) {
      return NextResponse.json(
        { error: "Razorpay credentials are not configured on the server." },
        { status: 503 }
      );
    }

    const razorpay = getRazorpayClient();
    const refund = await razorpay.payments.refund(payment.razorpayPaymentId, {
      amount: Math.round(targetRefund * 100),
      notes: { reason, initiatedBy: auth.session.email },
    });
    const gatewayRefundId = refund.id;

    const totalRefunded = alreadyRefunded + targetRefund;
    const isFullRefund = totalRefunded >= paidAmount;

    await prisma.$transaction(async (tx) => {
      await tx.payment.update({
        where: { id: payment.id },
        data: {
          refundAmount: totalRefunded,
          refundId: gatewayRefundId,
          status: isFullRefund ? "REFUNDED" : "PARTIALLY_REFUNDED",
          refundedAt: new Date(),
        },
      });
      if (isFullRefund) {
        await tx.registration.update({
          where: { id: payment.registrationId },
          data: { status: "REFUNDED", cancellationReason: reason },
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
      actorRole: "SUPER_ADMIN",
      actorId: auth.session.sub,
      actorEmail: auth.session.email,
      action: "PAYMENT_REFUNDED",
      entityType: "Payment",
      entityId: payment.id,
      details: { targetRefund, totalRefunded, isFullRefund, gatewayRefundId, reason },
      ipAddress: ip,
    });

    return NextResponse.json({
      ok: true,
      refundId: gatewayRefundId,
      status: isFullRefund ? "REFUNDED" : "PARTIALLY_REFUNDED",
      totalRefunded,
    });
  } catch (err) {
    console.error("[api/admin/payments/[id]/refund] Error:", err);
    return NextResponse.json({ error: "Failed to process refund" }, { status: 500 });
  }
}
