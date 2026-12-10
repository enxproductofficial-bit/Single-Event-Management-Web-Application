import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { loginSchema } from "@/lib/validators";
import {
  getClientIp,
  SESSION_COOKIE_NAME,
  signSessionToken,
  verifyPassword,
} from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid credentials payload" },
        { status: 400 }
      );
    }

    const { email, password, role, rememberMe } = parsed.data;
    const normalizedEmail = email.toLowerCase();
    const ip = getClientIp(req);
    const expiresIn = rememberMe ? "30d" : "12h";
    const maxAgeSeconds = rememberMe ? 60 * 60 * 24 * 30 : 60 * 60 * 12;

    // Check Admin login first unless explicitly EVENT_STAFF
    if (!role || role === "SUPER_ADMIN") {
      const admin = await prisma.admin.findUnique({ where: { email: normalizedEmail } });
      if (admin) {
        if (!admin.isActive) {
          return NextResponse.json({ error: "Admin account is deactivated." }, { status: 403 });
        }
        const ok = await verifyPassword(password, admin.passwordHash);
        if (!ok) {
          await recordAuditLog({
            actorRole: "SUPER_ADMIN",
            actorEmail: normalizedEmail,
            action: "LOGIN_FAILED",
            entityType: "Admin",
            entityId: admin.id,
            ipAddress: ip,
          });
          return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
        }

        await prisma.admin.update({
          where: { id: admin.id },
          data: { lastLoginAt: new Date() },
        });

        const sessionUser = {
          sub: admin.id,
          role: "SUPER_ADMIN" as const,
          email: admin.email,
          name: admin.name,
        };
        const token = await signSessionToken(sessionUser, expiresIn);

        await recordAuditLog({
          actorRole: "SUPER_ADMIN",
          actorId: admin.id,
          actorEmail: admin.email,
          action: "ADMIN_LOGIN",
          entityType: "Admin",
          entityId: admin.id,
          ipAddress: ip,
        });

        const res = NextResponse.json({ user: sessionUser });
        res.cookies.set(SESSION_COOKIE_NAME, token, {
          httpOnly: true,
          sameSite: "lax",
          secure: process.env.NODE_ENV === "production",
          path: "/",
          maxAge: maxAgeSeconds,
        });
        return res;
      }
    }

    if (!role || role === "EVENT_STAFF") {
      const staff = await prisma.staff.findUnique({ where: { email: normalizedEmail } });
      if (staff) {
        if (!staff.isActive) {
          return NextResponse.json(
            { error: "Staff account is inactive. Contact Super Admin." },
            { status: 403 }
          );
        }
        const ok = await verifyPassword(password, staff.passwordHash);
        if (!ok) {
          await recordAuditLog({
            actorRole: "EVENT_STAFF",
            actorEmail: normalizedEmail,
            action: "LOGIN_FAILED",
            entityType: "Staff",
            entityId: staff.id,
            ipAddress: ip,
          });
          return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
        }

        await prisma.staff.update({
          where: { id: staff.id },
          data: { lastLoginAt: new Date() },
        });

        const sessionUser = {
          sub: staff.id,
          role: "EVENT_STAFF" as const,
          email: staff.email,
          name: staff.name,
          staffCode: staff.staffCode,
          assignedGate: staff.assignedGate,
        };
        const token = await signSessionToken(sessionUser, expiresIn);

        await recordAuditLog({
          actorRole: "EVENT_STAFF",
          actorId: staff.id,
          actorEmail: staff.email,
          action: "STAFF_LOGIN",
          entityType: "Staff",
          entityId: staff.id,
          ipAddress: ip,
        });

        const res = NextResponse.json({ user: sessionUser });
        res.cookies.set(SESSION_COOKIE_NAME, token, {
          httpOnly: true,
          sameSite: "lax",
          secure: process.env.NODE_ENV === "production",
          path: "/",
          maxAge: maxAgeSeconds,
        });
        return res;
      }
    }

    return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
  } catch (err) {
    console.error("[api/auth/login] Error:", err);
    return NextResponse.json({ error: "Authentication service error" }, { status: 500 });
  }
}
