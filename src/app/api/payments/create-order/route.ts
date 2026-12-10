import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createOrderSchema } from "@/lib/validators";
import { getClientIp, requireRole } from "@/lib/auth";
import { getRazorpayClient, getRazorpayKeyId, isRazorpayConfigured } from "@/lib/razorpay";
import { recordAuditLog } from "@/lib/audit";

export async function POST(req: NextRequest) {
  try {
    const auth = await requireRole(req, ["SUPER_ADMIN", "STUDENT"]);
    if ("error" in auth) return auth.error;

    const body = await req.json();
    const parsed = createOrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid order request" },
        { status: 400 }
      );
    }

    const reg = await prisma.registration.findUnique({
      where: { id: parsed.data.registrationId },
      include: {
        student: true,
        category: true,
        event: true,
        payments: { where: { status: "SUCCESSFUL" }, take: 1 },
      },
    });

    if (!reg) {
      return NextResponse.json({ error: "Registration not found" }, { status: 404 });
    }

    if (auth.session.role === "STUDENT" && reg.studentId !== auth.session.sub) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    if (reg.status === "PAID" || reg.payments.length > 0) {
      return NextResponse.json(
        { error: "Payment has already been completed for this registration." },
        { status: 409 }
      );
    }

    if (reg.status === "CANCELLED" || reg.status === "REFUNDED") {
      return NextResponse.json(
        { error: `Cannot pay for a ${reg.status.toLowerCase()} registration.` },
        { status: 400 }
      );
    }

    if (!isRazorpayConfigured()) {
      return NextResponse.json(
        {
          error:
            "Razorpay gateway credentials (RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET) are not configured on the server.",
          code: "RAZORPAY_NOT_CONFIGURED",
        },
        { status: 503 }
      );
    }

    const amountInRupees = Number(reg.feeSnapshot);
    const amountInPaise = Math.round(amountInRupees * 100);
    if (amountInPaise <= 0) {
      return NextResponse.json({ error: "Payable amount must be greater than zero." }, { status: 400 });
    }

    const razorpay = getRazorpayClient();
    const internalPaymentId = `PAY-${reg.registrationCode}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;

    const order = await razorpay.orders.create({
      amount: amountInPaise,
      currency: reg.currency,
      receipt: reg.registrationCode,
      notes: {
        registrationId: reg.id,
        registrationCode: reg.registrationCode,
        internalPaymentId,
        category: reg.category.name,
      },
    });

    const payment = await prisma.$transaction(async (tx) => {
      const created = await tx.payment.create({
        data: {
          internalPaymentId,
          registrationId: reg.id,
          razorpayOrderId: order.id,
          amount: reg.feeSnapshot,
          currency: reg.currency,
          status: "CREATED",
        },
      });
      await tx.registration.update({
        where: { id: reg.id },
        data: { status: "PAYMENT_PENDING" },
      });
      return created;
    });

    await recordAuditLog({
      actorRole: auth.session.role,
      actorId: auth.session.sub,
      actorEmail: auth.session.email,
      action: "RAZORPAY_ORDER_CREATED",
      entityType: "Payment",
      entityId: payment.id,
      details: {
        internalPaymentId,
        razorpayOrderId: order.id,
        amount: amountInRupees,
      },
      ipAddress: getClientIp(req),
    });

    return NextResponse.json({
      paymentId: payment.id,
      internalPaymentId: payment.internalPaymentId,
      razorpayOrderId: order.id,
      amount: amountInPaise,
      amountInRupees,
      currency: reg.currency,
      keyId: getRazorpayKeyId(),
      prefill: {
        name: reg.student.fullName,
        email: reg.student.email,
        contact: reg.student.mobileNumber,
      },
      eventName: reg.event.name,
      registrationCode: reg.registrationCode,
    });
  } catch (err) {
    console.error("[api/payments/create-order] Error:", err);
    const errCode =
      err && typeof err === "object" && "code" in err ? String((err as { code?: unknown }).code) : undefined;
    return NextResponse.json(
      { error: "Failed to create Razorpay payment order", ...(errCode ? { code: errCode } : {}) },
      { status: 500 }
    );
  }
}
