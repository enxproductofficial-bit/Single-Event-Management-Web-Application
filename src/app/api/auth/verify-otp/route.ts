import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyOtpSchema } from "@/lib/validators";
import { getClientIp, hashOtp, SESSION_COOKIE_NAME, signSessionToken } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = verifyOtpSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid OTP input" },
        { status: 400 }
      );
    }

    const rawIdentifier = parsed.data.identifier.trim();
    const student = await prisma.student.findFirst({
      where: {
        OR: [{ email: rawIdentifier.toLowerCase() }, { mobileNumber: rawIdentifier }],
      },
      include: {
        registrations: { take: 1, orderBy: { createdAt: "desc" } },
      },
    });

    if (!student) {
      return NextResponse.json({ error: "Student registration not found." }, { status: 404 });
    }

    const latestOtp = await prisma.otpVerification.findFirst({
      where: {
        identifier: student.email,
        consumedAt: null,
      },
      orderBy: { createdAt: "desc" },
    });

    if (!latestOtp) {
      return NextResponse.json(
        { error: "No active OTP found. Please request a new OTP." },
        { status: 400 }
      );
    }

    if (latestOtp.expiresAt < new Date()) {
      return NextResponse.json({ error: "OTP has expired. Please request a new one." }, { status: 400 });
    }

    if (latestOtp.attempts >= 5) {
      return NextResponse.json(
        { error: "Maximum OTP attempts exceeded. Please request a new OTP." },
        { status: 429 }
      );
    }

    const providedHash = hashOtp(parsed.data.otp);
    if (providedHash !== latestOtp.otpHash) {
      await prisma.otpVerification.update({
        where: { id: latestOtp.id },
        data: { attempts: { increment: 1 } },
      });
      return NextResponse.json({ error: "Invalid OTP code." }, { status: 401 });
    }

    await prisma.otpVerification.update({
      where: { id: latestOtp.id },
      data: { consumedAt: new Date() },
    });

    const registration = student.registrations[0];
    const sessionUser = {
      sub: student.id,
      role: "STUDENT" as const,
      email: student.email,
      name: student.fullName,
      registrationId: registration?.id,
    };

    const token = await signSessionToken(sessionUser, "12h");

    await recordAuditLog({
      actorRole: "STUDENT",
      actorId: student.id,
      actorEmail: student.email,
      action: "STUDENT_OTP_LOGIN",
      entityType: "Student",
      entityId: student.id,
      ipAddress: getClientIp(req),
    });

    const res = NextResponse.json({
      user: sessionUser,
      registrationId: registration?.id ?? null,
    });
    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 12,
    });
    return res;
  } catch (err) {
    console.error("[api/auth/verify-otp] Error:", err);
    return NextResponse.json({ error: "OTP verification failed" }, { status: 500 });
  }
}
