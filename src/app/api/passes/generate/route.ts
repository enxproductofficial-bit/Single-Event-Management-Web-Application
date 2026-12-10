import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { issueOrEnsurePassForRegistration } from "@/lib/pass-generator";

export async function POST(req: NextRequest) {
  try {
    const auth = await requireRole(req, ["SUPER_ADMIN", "STUDENT"]);
    if ("error" in auth) return auth.error;

    const body = await req.json();
    const registrationId = String(body.registrationId || "").trim();
    if (!registrationId) {
      return NextResponse.json({ error: "registrationId is required" }, { status: 400 });
    }

    const reg = await prisma.registration.findUnique({ where: { id: registrationId } });
    if (!reg) {
      return NextResponse.json({ error: "Registration not found" }, { status: 404 });
    }
    if (auth.session.role === "STUDENT" && reg.studentId !== auth.session.sub) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const pass = await issueOrEnsurePassForRegistration({
      registrationId: reg.id,
      actorRole: auth.session.role,
      actorId: auth.session.sub,
      actorEmail: auth.session.email,
    });

    return NextResponse.json({ pass });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to generate pass";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
