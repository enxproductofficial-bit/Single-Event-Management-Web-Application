import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { issueOrEnsurePassForRegistration } from "@/lib/pass-generator";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireRole(req, ["SUPER_ADMIN"]);
    if ("error" in auth) return auth.error;

    const { id } = await context.params;
    const pass = await prisma.pass.findFirst({
      where: { OR: [{ id }, { passCode: id }] },
    });

    if (!pass) {
      return NextResponse.json({ error: "Pass not found" }, { status: 404 });
    }

    const regenerated = await issueOrEnsurePassForRegistration({
      registrationId: pass.registrationId,
      regenerate: true,
      actorRole: "SUPER_ADMIN",
      actorId: auth.session.sub,
      actorEmail: auth.session.email,
    });

    return NextResponse.json({ pass: regenerated });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to regenerate pass";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
