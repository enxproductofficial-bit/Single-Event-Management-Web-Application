import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { readObject } from "@/lib/storage";
import { buildVerifyUrl, renderPassPdfBuffer } from "@/lib/pass-generator";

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
      return Response.json({ error: "Pass not found" }, { status: 404 });
    }
    if (auth.session.role === "STUDENT" && pass.registration.studentId !== auth.session.sub) {
      return Response.json({ error: "Forbidden" }, { status: 403 });
    }
    if (pass.status !== "ACTIVE") {
      return Response.json(
        { error: `Pass cannot be downloaded because status is ${pass.status}.` },
        { status: 403 }
      );
    }
    if (!pass.payment || pass.payment.status !== "SUCCESSFUL") {
      return Response.json(
        { error: "Pass download blocked: payment is not verified." },
        { status: 403 }
      );
    }

    let pdfBuffer: Buffer | null = null;
    if (pass.pdfStorageKey) {
      const existing = await readObject(pass.pdfStorageKey);
      if (existing) pdfBuffer = existing.buffer;
    }

    if (!pdfBuffer && pass.qrToken) {
      pdfBuffer = await renderPassPdfBuffer({
        passCode: pass.passCode,
        registrationCode: pass.registration.registrationCode,
        verifyUrl: buildVerifyUrl(pass.qrToken.token),
        eventName: pass.registration.event.name,
        eventDate: pass.registration.event.eventDate,
        venue: pass.registration.event.venue,
        studentName: pass.registration.student.fullName,
        mobileNumber: pass.registration.student.mobileNumber,
        collegeName: pass.registration.student.collegeName,
        department: pass.registration.student.department,
        academicYear: pass.registration.student.academicYear,
        className: pass.registration.student.className,
        categoryName: pass.registration.category.name,
        studentPhotoKey: pass.registration.student.photoKey,
        instructions: pass.registration.event.instructions,
      });
    }

    if (!pdfBuffer) {
      return Response.json({ error: "PDF pass file unavailable" }, { status: 404 });
    }

    return new Response(new Uint8Array(pdfBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${pass.passCode}.pdf"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    console.error("[api/passes/[id]/download] Error:", err);
    return Response.json({ error: "Failed to download pass PDF" }, { status: 500 });
  }
}
