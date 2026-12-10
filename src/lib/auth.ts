import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { cookies } from "next/headers";
import type { NextRequest, NextResponse } from "next/server";

export type UserRole = "SUPER_ADMIN" | "EVENT_STAFF" | "STUDENT";

export interface SessionPayload {
  sub: string;
  role: UserRole;
  email: string;
  name: string;
  staffCode?: string;
  assignedGate?: string;
  registrationId?: string;
}

export const SESSION_COOKIE_NAME = "fp_session";

function getJwtSecret(): Uint8Array {
  const secret = process.env.AUTH_JWT_SECRET;
  if (!secret || secret.length < 16) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("AUTH_JWT_SECRET must be set to a strong secret (>=16 chars) in production.");
    }
    return new TextEncoder().encode("dev-fallback-secret-do-not-use-in-prod-12345");
  }
  return new TextEncoder().encode(secret);
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function signSessionToken(payload: SessionPayload, expiresIn = "12h"): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(expiresIn)
    .sign(getJwtSecret());
}

export async function verifySessionToken(token: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    if (!payload.sub || !payload.role || !payload.email) {
      return null;
    }
    return {
      sub: String(payload.sub),
      role: payload.role as UserRole,
      email: String(payload.email),
      name: String(payload.name ?? ""),
      staffCode: payload.staffCode ? String(payload.staffCode) : undefined,
      assignedGate: payload.assignedGate ? String(payload.assignedGate) : undefined,
      registrationId: payload.registrationId ? String(payload.registrationId) : undefined,
    };
  } catch {
    return null;
  }
}

export async function getSessionFromCookies(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  return verifySessionToken(token);
}

export async function getSessionFromRequest(req: NextRequest): Promise<SessionPayload | null> {
  const bearer = req.headers.get("authorization");
  if (bearer?.startsWith("Bearer ")) {
    const token = bearer.slice(7).trim();
    if (token) return verifySessionToken(token);
  }
  const cookieToken = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!cookieToken) return null;
  return verifySessionToken(cookieToken);
}

export async function requireRole(
  req: NextRequest,
  allowedRoles: UserRole[]
): Promise<{ session: SessionPayload } | { error: Response }> {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return {
      error: Response.json({ error: "Authentication required" }, { status: 401 }),
    };
  }
  if (!allowedRoles.includes(session.role)) {
    return {
      error: Response.json({ error: "Forbidden: insufficient permissions" }, { status: 403 }),
    };
  }
  return { session };
}

export function generateNumericOtp(digits = 6): string {
  const min = 10 ** (digits - 1);
  const max = 10 ** digits - 1;
  return String(crypto.randomInt(min, max + 1));
}

export function hashOtp(otp: string): string {
  return crypto.createHash("sha256").update(otp).digest("hex");
}

export function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || "unknown";
  }
  return req.headers.get("x-real-ip") ?? "unknown";
}

/** Sets Secure cookies on HTTPS requests while allowing plain HTTP on localhost/LAN dev servers. */
export function isSecureRequest(req: NextRequest): boolean {
  const forwardedProto = req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  if (forwardedProto) {
    return forwardedProto === "https";
  }
  return req.nextUrl.protocol === "https:";
}

export function setSessionCookie(
  res: NextResponse,
  req: NextRequest,
  token: string,
  maxAge = 60 * 60 * 12
) {
  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isSecureRequest(req),
    path: "/",
    maxAge,
  });
}

export function clearSessionCookie(res: NextResponse, req: NextRequest) {
  res.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: isSecureRequest(req),
    path: "/",
    maxAge: 0,
  });
}
