import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireRole(req, ["SUPER_ADMIN", "STUDENT"]);
    if ("error" in auth) return auth.error;

    const { id } = await context.params;
    const payment = await prisma.payment.findFirst({
      where: {
        OR: [{ id }, { internalPaymentId: id }, { razorpayOrderId: id }],
      },
      include: {
        registration: {
          include: {
            passes: { where: { status: "ACTIVE" }, take: 1 },
          },
        },
      },
    });

    if (!payment) {
      return NextResponse.json({ error: "Payment record not found" }, { status: 404 });
    }

    if (auth.session.role === "STUDENT" && payment.registration.studentId !== auth.session.sub) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    return NextResponse.json({
      payment: {
        id: payment.id,
        internalPaymentId: payment.internalPaymentId,
        razorpayOrderId: payment.razorpayOrderId,
        razorpayPaymentId: payment.razorpayPaymentId,
        amount: Number(payment.amount),
        refundAmount: Number(payment.refundAmount),
        currency: payment.currency,
        method: payment.method,
        status: payment.status,
        webhookVerified: payment.webhookVerified,
        paidAt: payment.paidAt,
        activePass: payment.registration.passes[0] ?? null,
      },
    });
  } catch (err) {
    console.error("[api/payments/[id]/status] Error:", err);
    return NextResponse.json({ error: "Failed to query payment status" }, { status: 500 });
  }
}
