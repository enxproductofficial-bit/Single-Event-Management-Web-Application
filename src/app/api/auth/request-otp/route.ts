import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requestOtpSchema } from "@/lib/validators";
import { generateNumericOtp, getClientIp, hashOtp } from "@/lib/auth";
import { sendEmailNotification } from "@/lib/notifications";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = requestOtpSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid identifier" },
        { status: 400 }
      );
    }

    const identifier = parsed.data.identifier.trim().toLowerCase();
    const ip = getClientIp(req);

    // Rate limiting: max 5 OTP requests in 15 minutes per identifier or IP
    const fifteenMinutesAgo = new Date(Date.now() - 15 * 60 * 1000);
    const recentCount = await prisma.otpVerification.count({
      where: {
        OR: [{ identifier }, ...(ip !== "unknown" ? [{ ipAddress: ip }] : [])],
        createdAt: { gte: fifteenMinutesAgo },
      },
    });

    if (recentCount >= 5) {
      return NextResponse.json(
        { error: "Too many OTP requests. Please wait 15 minutes before trying again." },
        { status: 429 }
      );
    }

    const student = await prisma.student.findFirst({
      where: {
        OR: [{ email: identifier }, { mobileNumber: parsed.data.identifier.trim() }],
      },
      include: {
        registrations: { take: 1, orderBy: { createdAt: "desc" } },
      },
    });

    if (!student) {
      return NextResponse.json(
        { error: "No registration found for this email or mobile number." },
        { status: 404 }
      );
    }

    const otp = generateNumericOtp(6);
    const otpHash = hashOtp(otp);
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

    await prisma.otpVerification.create({
      data: {
        identifier: student.email,
        otpHash,
        expiresAt,
        ipAddress: ip,
      },
    });

    const emailRes = await sendEmailNotification({
      registrationId: student.registrations[0]?.id,
      toEmail: student.email,
      eventType: "STUDENT_OTP",
      subject: "Your Student Portal Verification OTP",
      text: `Your one-time verification code is ${otp}. It expires in 10 minutes.`,
      html: `<p>Your one-time verification code for the Student Portal is <strong>${otp}</strong>. It expires in 10 minutes.</p>`,
    });

    return NextResponse.json({
      ok: true,
      emailMasked: maskEmail(student.email),
      deliveryStatus: emailRes.status,
      // Only expose dev hint when running locally without SMTP configured
      ...(process.env.NODE_ENV !== "production" && emailRes.status === "SKIPPED"
        ? { devOtpHint: otp }
        : {}),
    });
  } catch (err) {
    console.error("[api/auth/request-otp] Error:", err);
    return NextResponse.json({ error: "Failed to issue OTP" }, { status: 500 });
  }
}

function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!local || !domain) return email;
  const visible = local.slice(0, 2);
  return `${visible}***@${domain}`;
}
