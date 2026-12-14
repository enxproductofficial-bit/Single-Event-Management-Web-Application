import { NextRequest, NextResponse } from "next/server";
import { prisma, TX_OPTIONS } from "@/lib/prisma";
import { createRegistrationSchema } from "@/lib/validators";
import { getClientIp, setSessionCookie, signSessionToken } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";
import { runInBackground } from "@/lib/background";
import { isCategoryAllowedForAcademicYear } from "@/lib/category-lock";
import { sendEmailNotification } from "@/lib/notifications";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = createRegistrationSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Validation failed", issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const ip = getClientIp(req);

    const event = await prisma.event.findFirst({ where: { isActive: true } });
    if (!event) {
      return NextResponse.json({ error: "No active event is currently open." }, { status: 404 });
    }

    const now = new Date();
    if (!event.isRegistrationOpen || event.registrationDeadline < now) {
      return NextResponse.json(
        { error: "Event registration is currently closed." },
        { status: 400 }
      );
    }

    // Run all read validations in parallel outside the interactive transaction
    // so the transaction only executes the two atomic write statements.
    const [category, existingStudent, occupiedCount, totalCount] = await Promise.all([
      prisma.registrationCategory.findFirst({
        where: { id: input.categoryId, eventId: event.id, isActive: true },
      }),
      prisma.student.findFirst({
        where: {
          OR: [{ email: input.email }, { mobileNumber: input.mobileNumber }],
        },
        include: {
          registrations: {
            where: { eventId: event.id },
          },
        },
      }),
      prisma.registration.count({
        where: {
          categoryId: input.categoryId,
          status: { notIn: ["CANCELLED", "REFUNDED"] },
        },
      }),
      prisma.registration.count({ where: { eventId: event.id } }),
    ]);

    if (!category) {
      throw new Error("CATEGORY_NOT_FOUND");
    }

    if (!isCategoryAllowedForAcademicYear(category.slug, input.academicYear)) {
      throw new Error("CATEGORY_YEAR_MISMATCH");
    }

    if ((category.opensAt && category.opensAt > now) || (category.closesAt && category.closesAt < now)) {
      throw new Error("CATEGORY_CLOSED");
    }

    const existingReg = existingStudent?.registrations[0] ?? null;
    if (existingReg && existingReg.status !== "CANCELLED") {
      throw new Error("DUPLICATE_REGISTRATION");
    }
    const cancelledReg = existingReg?.status === "CANCELLED" ? existingReg : null;

    if (occupiedCount >= category.capacity) {
      throw new Error("CATEGORY_FULL");
    }

    const studentPayload = {
      fullName: input.fullName,
      email: input.email,
      mobileNumber: input.mobileNumber,
      photoKey: input.photoKey,
      photoUrl: input.photoUrl,
      gender: input.gender || null,
      dateOfBirth: input.dateOfBirth ? new Date(input.dateOfBirth) : null,
      address: input.address || null,
      collegeName: input.collegeName,
      department: input.department,
      academicYear: input.academicYear,
      className: input.className,
      division: input.division || null,
      rollNumber: input.rollNumber,
      studentIdCode: input.studentIdCode || null,
      consentAccepted: true,
      consentAcceptedAt: now,
    };

    const yearSuffix = String(event.eventDate.getUTCFullYear()).slice(-2);
    const registrationCode = `FR${yearSuffix}-${String(totalCount + 1).padStart(6, "0")}`;

    const created = await prisma.$transaction(async (tx) => {
      const student = existingStudent
        ? await tx.student.update({
            where: { id: existingStudent.id },
            data: studentPayload,
          })
        : await tx.student.create({
            data: studentPayload,
          });

      if (cancelledReg) {
        return tx.registration.update({
          where: { id: cancelledReg.id },
          data: {
            categoryId: category.id,
            status: "CONFIRMED",
            feeSnapshot: category.feeAmount,
            currency: "INR",
            termsAccepted: true,
            confirmedAt: now,
            cancelledAt: null,
            cancellationReason: null,
          },
          include: {
            student: true,
            category: true,
            event: true,
          },
        });
      }

      return tx.registration.create({
        data: {
          registrationCode,
          eventId: event.id,
          studentId: student.id,
          categoryId: category.id,
          status: "CONFIRMED",
          feeSnapshot: category.feeAmount,
          currency: "INR",
          termsAccepted: true,
          confirmedAt: now,
        },
        include: {
          student: true,
          category: true,
          event: true,
        },
      });
    }, TX_OPTIONS);

    await runInBackground(`reg-${created.registrationCode}`, async () => {
      await recordAuditLog({
        actorRole: "STUDENT",
        actorId: created.studentId,
        actorEmail: created.student.email,
        action: "REGISTRATION_CREATED",
        entityType: "Registration",
        entityId: created.id,
        details: {
          registrationCode: created.registrationCode,
          category: created.category.name,
          feeSnapshot: Number(created.feeSnapshot),
        },
        ipAddress: ip,
      });

      if (created.event.emailEnabled) {
        await sendEmailNotification({
          registrationId: created.id,
          toEmail: created.student.email,
          eventType: "REGISTRATION_CONFIRMATION",
          subject: `Registration Confirmed (${created.registrationCode}) — ${created.event.name}`,
          text: `Hi ${created.student.fullName}, your registration ${created.registrationCode} for ${created.category.name} (Fee: INR ${Number(created.feeSnapshot)}) is confirmed. Complete payment to generate your digital QR pass.`,
          html: `<p>Hi <strong>${created.student.fullName}</strong>,</p><p>Your registration <strong>${created.registrationCode}</strong> under <strong>${created.category.name}</strong> (INR ${Number(created.feeSnapshot)}) is confirmed. Complete online payment to unlock your digital QR pass.</p>`,
        });
      }
    });

    const sessionUser = {
      sub: created.student.id,
      role: "STUDENT" as const,
      email: created.student.email,
      name: created.student.fullName,
      registrationId: created.id,
    };
    const token = await signSessionToken(sessionUser, "12h");

    const res = NextResponse.json(
      {
        registration: {
          id: created.id,
          registrationCode: created.registrationCode,
          status: created.status,
          feeSnapshot: Number(created.feeSnapshot),
          currency: created.currency,
          category: {
            id: created.category.id,
            name: created.category.name,
            feeAmount: Number(created.category.feeAmount),
          },
          student: created.student,
        },
      },
      { status: 201 }
    );

    setSessionCookie(res, req, token, 60 * 60 * 12);
    return res;
  } catch (err) {
    if (err instanceof Error) {
      if (err.message === "CATEGORY_NOT_FOUND") {
        return NextResponse.json({ error: "Selected registration category is unavailable." }, { status: 400 });
      }
      if (err.message === "CATEGORY_YEAR_MISMATCH") {
        return NextResponse.json(
          {
            error:
              "Selected payment tier is locked by Academic Year / Role. 1st Year must pay ₹99, 2nd & 3rd Year must pay ₹149, and Guest / Staff must pay ₹249.",
          },
          { status: 400 }
        );
      }
      if (err.message === "CATEGORY_CLOSED") {
        return NextResponse.json({ error: "Selected category registration window is closed." }, { status: 400 });
      }
      if (err.message === "CATEGORY_FULL") {
        return NextResponse.json(
          { error: "Selected registration category has reached maximum capacity." },
          { status: 409 }
        );
      }
      if (err.message === "DUPLICATE_REGISTRATION") {
        return NextResponse.json(
          {
            error:
              "A student with this email or mobile number is already registered for this event. Sign in via Student Portal to view status or pay.",
          },
          { status: 409 }
        );
      }
    }
    console.error("[api/registrations] Error:", err);
    const errCode =
      err && typeof err === "object" && "code" in err ? String((err as { code?: unknown }).code) : undefined;
    if (errCode === "P2002") {
      return NextResponse.json(
        {
          error:
            "A student with this email or mobile number is already registered for this event. Sign in via Student Portal to view status or pay.",
        },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { error: "Failed to submit registration", ...(errCode ? { code: errCode } : {}) },
      { status: 500 }
    );
  }
}
