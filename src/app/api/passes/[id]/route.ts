import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { buildVerifyUrl, generateQrCodeDataUrl } from "@/lib/pass-generator";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireRole(req, ["SUPER_ADMIN", "STUDENT"]);
    if ("error" in auth) return auth.error;

    const { id } = await context.params;
    const pass = await prisma.pass.findFirst({
      where: { OR: [{ id }, { passCode: id }] },
      include: {
        qrToken: true,
        payment: true,
        registration: {
          include: {
            student: true,
            category: true,
            event: { include: { instructions: true } },
          },
        },
      },
    });

    if (!pass) {
      return NextResponse.json({ error: "Pass not found" }, { status: 404 });
    }
    if (auth.session.role === "STUDENT" && pass.registration.studentId !== auth.session.sub) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    if (
      pass.status !== "ACTIVE" ||
      pass.registration.status !== "PAID" ||
      !pass.payment ||
      pass.payment.status !== "SUCCESSFUL"
    ) {
      return NextResponse.json(
        { error: "Digital pass is unavailable until payment is verified and active." },
        { status: 403 }
      );
    }

    const qrDataUrl =
      pass.qrToken && pass.status === "ACTIVE"
        ? await generateQrCodeDataUrl(buildVerifyUrl(pass.qrToken.token))
        : null;

    return NextResponse.json({
      pass: {
        ...pass,
        qrDataUrl,
        registration: {
          ...pass.registration,
          feeSnapshot: Number(pass.registration.feeSnapshot),
          category: {
            ...pass.registration.category,
            feeAmount: Number(pass.registration.category.feeAmount),
          },
        },
      },
    });
  } catch (err) {
    console.error("[api/passes/[id] GET] Error:", err);
    return NextResponse.json({ error: "Failed to load pass" }, { status: 500 });
  }
}
