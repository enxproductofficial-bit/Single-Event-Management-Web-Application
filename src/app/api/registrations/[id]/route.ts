import { NextRequest, NextResponse } from "next/server";
import { prisma, TX_OPTIONS } from "@/lib/prisma";
import { getClientIp, requireRole } from "@/lib/auth";
import { updateRegistrationSchema } from "@/lib/validators";
import { recordAuditLog } from "@/lib/audit";
import { isCategoryAllowedForAcademicYear } from "@/lib/category-lock";
import { buildVerifyUrl, generateQrCodeDataUrl, issueOrEnsurePassForRegistration } from "@/lib/pass-generator";

async function loadRegistrationPayload(id: string) {
  const reg = await prisma.registration.findFirst({
    where: { OR: [{ id }, { registrationCode: id }] },
    include: {
      student: true,
      category: true,
      event: { include: { instructions: true } },
      payments: { orderBy: { createdAt: "desc" } },
      passes: {
        where: { status: { in: ["ACTIVE", "CANCELLED", "REFUNDED"] } },
        orderBy: { version: "desc" },
        include: { qrToken: true },
        take: 1,
      },
    },
  });

  if (!reg) return null;

  const hasVerifiedPayment =
    reg.status === "PAID" && reg.payments.some((p) => p.status === "SUCCESSFUL");
  const latestPass = hasVerifiedPayment ? (reg.passes[0] ?? null) : null;
  let qrDataUrl: string | null = null;
  if (latestPass?.qrToken && latestPass.status === "ACTIVE") {
    qrDataUrl = await generateQrCodeDataUrl(buildVerifyUrl(latestPass.qrToken.token));
  }

  return {
    ...reg,
    feeSnapshot: Number(reg.feeSnapshot),
    category: {
      ...reg.category,
      feeAmount: Number(reg.category.feeAmount),
    },
    payments: reg.payments.map((p) => ({
      ...p,
      amount: Number(p.amount),
      refundAmount: Number(p.refundAmount),
      rawPayload: undefined,
    })),
    activePass: latestPass
      ? {
          id: latestPass.id,
          passCode: latestPass.passCode,
          status: latestPass.status,
          entryStatus: latestPass.entryStatus,
          version: latestPass.version,
          pdfUrl: latestPass.pdfUrl,
          generatedAt: latestPass.generatedAt,
          checkedInAt: latestPass.checkedInAt,
          checkedInGate: latestPass.checkedInGate,
          qrDataUrl,
        }
      : null,
  };
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireRole(req, ["SUPER_ADMIN", "STUDENT"]);
    if ("error" in auth) return auth.error;

    const { id } = await context.params;
    const payload = await loadRegistrationPayload(id);
    if (!payload) {
      return NextResponse.json({ error: "Registration not found" }, { status: 404 });
    }

    if (auth.session.role === "STUDENT" && payload.studentId !== auth.session.sub) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    return NextResponse.json({ registration: payload });
  } catch (err) {
    console.error("[api/registrations/[id] GET] Error:", err);
    return NextResponse.json({ error: "Failed to load registration" }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireRole(req, ["SUPER_ADMIN", "STUDENT"]);
    if ("error" in auth) return auth.error;

    const { id } = await context.params;
    const reg = await prisma.registration.findUnique({
      where: { id },
      include: { student: true },
    });

    if (!reg) {
      return NextResponse.json({ error: "Registration not found" }, { status: 404 });
    }

    if (auth.session.role === "STUDENT") {
      if (reg.studentId !== auth.session.sub) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
      if (reg.status === "PAID" && !reg.profileEditUnlocked) {
        return NextResponse.json(
          { error: "Profile editing is locked after payment unless authorized by Super Admin." },
          { status: 403 }
        );
      }
    }

    const body = await req.json();
    const parsed = updateRegistrationSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid update payload" },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const isAdmin = auth.session.role === "SUPER_ADMIN";

    await prisma.$transaction(async (tx) => {
      await tx.student.update({
        where: { id: reg.studentId },
        data: {
          ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
          ...(input.mobileNumber !== undefined ? { mobileNumber: input.mobileNumber } : {}),
          ...(input.photoKey !== undefined ? { photoKey: input.photoKey } : {}),
          ...(input.photoUrl !== undefined ? { photoUrl: input.photoUrl } : {}),
          ...(input.gender !== undefined ? { gender: input.gender || null } : {}),
          ...(input.dateOfBirth !== undefined
            ? { dateOfBirth: input.dateOfBirth ? new Date(input.dateOfBirth) : null }
            : {}),
          ...(input.address !== undefined ? { address: input.address || null } : {}),
          ...(input.collegeName !== undefined ? { collegeName: input.collegeName } : {}),
          ...(input.department !== undefined ? { department: input.department } : {}),
          ...(input.academicYear !== undefined ? { academicYear: input.academicYear } : {}),
          ...(input.className !== undefined ? { className: input.className } : {}),
          ...(input.division !== undefined ? { division: input.division || null } : {}),
          ...(input.rollNumber !== undefined ? { rollNumber: input.rollNumber } : {}),
          ...(input.studentIdCode !== undefined ? { studentIdCode: input.studentIdCode || null } : {}),
        },
      });

      if (isAdmin && input.profileEditUnlocked !== undefined) {
        await tx.registration.update({
          where: { id: reg.id },
          data: { profileEditUnlocked: input.profileEditUnlocked },
        });
      }

      // Enforce academic-year lock if academicYear or category changes before payment
      const effectiveYear = input.academicYear ?? reg.student.academicYear;
      const targetCategoryId =
        input.categoryId && input.categoryId !== reg.categoryId ? input.categoryId : reg.categoryId;

      if (reg.status !== "PAID" && (input.categoryId !== undefined || input.academicYear !== undefined)) {
        const targetCat = await tx.registrationCategory.findFirst({
          where: { id: targetCategoryId, eventId: reg.eventId, isActive: true },
        });
        if (!targetCat) throw new Error("CATEGORY_INVALID");
        if (!isCategoryAllowedForAcademicYear(targetCat.slug, effectiveYear)) {
          throw new Error("CATEGORY_YEAR_MISMATCH");
        }
        if (targetCat.id !== reg.categoryId) {
          const used = await tx.registration.count({
            where: { categoryId: targetCat.id, status: { notIn: ["CANCELLED", "REFUNDED"] } },
          });
          if (used >= targetCat.capacity) throw new Error("CATEGORY_FULL");

          await tx.registration.update({
            where: { id: reg.id },
            data: {
              categoryId: targetCat.id,
              feeSnapshot: targetCat.feeAmount,
            },
          });
        }
      }
    }, TX_OPTIONS);

    await recordAuditLog({
      actorRole: auth.session.role,
      actorId: auth.session.sub,
      actorEmail: auth.session.email,
      action: "REGISTRATION_PROFILE_UPDATED",
      entityType: "Registration",
      entityId: reg.id,
      details: { updatedFields: Object.keys(input) },
      ipAddress: getClientIp(req),
    });

    // SRS rule: Any change to pass-related details on a paid registration must trigger pass regeneration
    const passDetailsChanged = Boolean(
      input.fullName ||
        input.mobileNumber ||
        input.photoKey ||
        input.collegeName ||
        input.department ||
        input.academicYear ||
        input.className
    );
    if (reg.status === "PAID" && passDetailsChanged) {
      await issueOrEnsurePassForRegistration({
        registrationId: reg.id,
        regenerate: true,
        actorRole: auth.session.role,
        actorId: auth.session.sub,
        actorEmail: auth.session.email,
      });
    }

    const updated = await loadRegistrationPayload(reg.id);
    return NextResponse.json({ registration: updated });
  } catch (err) {
    if (err instanceof Error && err.message === "CATEGORY_FULL") {
      return NextResponse.json({ error: "Target category has reached capacity." }, { status: 409 });
    }
    if (err instanceof Error && err.message === "CATEGORY_YEAR_MISMATCH") {
      return NextResponse.json(
        { error: "Selected payment category does not match Academic Year / Role lock." },
        { status: 400 }
      );
    }
    console.error("[api/registrations/[id] PATCH] Error:", err);
    return NextResponse.json({ error: "Failed to update registration" }, { status: 500 });
  }
}
