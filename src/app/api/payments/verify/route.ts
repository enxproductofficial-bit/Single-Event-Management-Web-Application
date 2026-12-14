import { NextRequest, NextResponse } from "next/server";
import { prisma, TX_OPTIONS } from "@/lib/prisma";
import { verifyPaymentSchema } from "@/lib/validators";
import { getClientIp, requireRole } from "@/lib/auth";
import { getRazorpayClient, isRazorpayConfigured, verifyRazorpayPaymentSignature } from "@/lib/razorpay";
import { recordAuditLog } from "@/lib/audit";
import { runInBackground } from "@/lib/background";
import { formatPassForClient, issueOrEnsurePassForRegistration } from "@/lib/pass-generator";
import { sendEmailNotification, sendWhatsAppNotification } from "@/lib/notifications";

export async function POST(req: NextRequest) {
  try {
    const auth = await requireRole(req, ["SUPER_ADMIN", "STUDENT"]);
    if ("error" in auth) return auth.error;

    if (!isRazorpayConfigured()) {
      return NextResponse.json(
        { error: "Razorpay secret is not configured on the server." },
        { status: 503 }
      );
    }

    const body = await req.json();
    const parsed = verifyPaymentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid payment verification payload" },
        { status: 400 }
      );
    }

    const { registrationId, razorpayOrderId, razorpayPaymentId, razorpaySignature } = parsed.data;
    const ip = getClientIp(req);

    const payment = await prisma.payment.findFirst({
      where: { razorpayOrderId, registrationId },
      include: {
        registration: {
          include: { student: true, event: true, category: true },
        },
      },
    });

    if (!payment) {
      return NextResponse.json({ error: "Payment order record not found." }, { status: 404 });
    }

    if (auth.session.role === "STUDENT" && payment.registration.studentId !== auth.session.sub) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // Idempotent return if already verified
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
        verified: true,
        paymentId: payment.id,
        passId: pass.id,
        passCode: pass.passCode,
        activePass,
      });
    }

    const validSignature = verifyRazorpayPaymentSignature({
      orderId: razorpayOrderId,
      paymentId: razorpayPaymentId,
      signature: razorpaySignature,
    });

    let verifiedViaApiFallback = false;
    let fallbackMethod: string | null = null;
    if (!validSignature) {
      try {
        const fetched = await getRazorpayClient().payments.fetch(razorpayPaymentId);
        const expectedPaise = Math.round(Number(payment.amount) * 100);
        if (
          fetched &&
          fetched.order_id === payment.razorpayOrderId &&
          fetched.status === "captured" &&
          Number(fetched.amount) === expectedPaise &&
          fetched.currency === payment.currency
        ) {
          verifiedViaApiFallback = true;
          fallbackMethod = fetched.method ?? null;
        }
      } catch (apiErr) {
        console.error("[api/payments/verify] Razorpay API fallback check failed:", apiErr);
      }
    }

    if (!validSignature && !verifiedViaApiFallback) {
      await prisma.payment.update({
        where: { id: payment.id },
        data: {
          status: "FAILED",
          failureReason: "Invalid Razorpay payment signature",
        },
      });
      await recordAuditLog({
        actorRole: auth.session.role,
        actorId: auth.session.sub,
        actorEmail: auth.session.email,
        action: "PAYMENT_SIGNATURE_INVALID",
        entityType: "Payment",
        entityId: payment.id,
        details: { razorpayOrderId, razorpayPaymentId },
        ipAddress: ip,
      });
      return NextResponse.json({ error: "Payment signature verification failed." }, { status: 400 });
    }

    const updatedPayment = await prisma.$transaction(async (tx) => {
      const p = await tx.payment.update({
        where: { id: payment.id },
        data: {
          razorpayPaymentId,
          razorpaySignature,
          ...(fallbackMethod ? { method: fallbackMethod } : {}),
          status: "SUCCESSFUL",
          failureReason: null,
          paidAt: new Date(),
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

    await runInBackground(`verify-${updatedPayment.internalPaymentId}`, async () => {
      await recordAuditLog({
        actorRole: auth.session.role,
        actorId: auth.session.sub,
        actorEmail: auth.session.email,
        action: verifiedViaApiFallback ? "PAYMENT_VERIFIED_API_FALLBACK" : "PAYMENT_VERIFIED",
        entityType: "Payment",
        entityId: updatedPayment.id,
        details: {
          razorpayOrderId,
          razorpayPaymentId,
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
      verified: true,
      paymentId: updatedPayment.id,
      passId: pass.id,
      passCode: pass.passCode,
      activePass,
    });
  } catch (err) {
    console.error("[api/payments/verify] Error:", err);
    return NextResponse.json({ error: "Payment verification failed" }, { status: 500 });
  }
}
