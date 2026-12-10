import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { entryVerifySchema } from "@/lib/validators";
import { requireRole } from "@/lib/auth";
import { extractTokenFromScanInput } from "@/lib/pass-generator";

export async function POST(req: NextRequest) {
  try {
    const auth = await requireRole(req, ["EVENT_STAFF", "SUPER_ADMIN"]);
    if ("error" in auth) return auth.error;

    const body = await req.json();
    const parsed = entryVerifySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "QR token or pass code required" },
        { status: 400 }
      );
    }

    const extracted = extractTokenFromScanInput(parsed.data.tokenOrUrl);
    const gateId = parsed.data.gateId || auth.session.assignedGate || "Gate 1 - Main Entrance";

    let staffId = auth.session.sub;
    if (auth.session.role === "SUPER_ADMIN") {
      // Ensure a staff reference exists for audit if admin runs scanner check
      const firstStaff = await prisma.staff.findFirst({ where: { isActive: true } });
      if (firstStaff) staffId = firstStaff.id;
    }

    // Lookup either by secure QR token OR fallback Pass Code (for poor print quality edge case)
    const qrTokenRecord = await prisma.qrToken.findUnique({
      where: { token: extracted },
      include: {
        pass: {
          include: {
            payment: true,
            registration: { include: { student: true, category: true } },
          },
        },
      },
    });

    const passRecord =
      qrTokenRecord?.pass ??
      (await prisma.pass.findFirst({
        where: { passCode: extracted.toUpperCase() },
        include: {
          payment: true,
          qrToken: true,
          registration: { include: { student: true, category: true } },
        },
      }));

    if (!passRecord || (qrTokenRecord && !qrTokenRecord.isActive)) {
      if (auth.session.role === "EVENT_STAFF") {
        await prisma.entryLog.create({
          data: {
            passId: passRecord?.id ?? null,
            staffId,
            gateId,
            scanResult: "INVALID_QR",
            actionTaken: "DENIED",
            scannedToken: extracted.slice(0, 16),
            notes: qrTokenRecord && !qrTokenRecord.isActive ? "Revoked QR token scanned" : "Unknown QR token",
          },
        });
      }
      return NextResponse.json({
        eligible: false,
        statusLabel: "INVALID PASS",
        color: "RED",
        scanResult: "INVALID_QR",
        message: "Invalid or revoked QR code. Entry denied.",
        pass: null,
      });
    }

    const reg = passRecord.registration;
    const paymentStatus = passRecord.payment?.status ?? "PENDING";

    let scanResult:
      | "ENTRY_ELIGIBLE"
      | "DUPLICATE_ENTRY"
      | "PAYMENT_PENDING"
      | "CANCELLED_PASS"
      | "REFUNDED_PASS" = "ENTRY_ELIGIBLE";
    let statusLabel = "ENTRY ELIGIBLE";
    let color: "GREEN" | "RED" = "GREEN";
    let message = "Valid paid pass. Ready for check-in approval.";

    if (passRecord.status === "REFUNDED" || reg.status === "REFUNDED" || paymentStatus === "REFUNDED") {
      scanResult = "REFUNDED_PASS";
      statusLabel = "ENTRY DENIED";
      color = "RED";
      message = "Pass has been refunded. Entry denied.";
    } else if (passRecord.status === "CANCELLED" || passRecord.status === "SUPERSEDED" || reg.status === "CANCELLED") {
      scanResult = "CANCELLED_PASS";
      statusLabel = "ENTRY DENIED";
      color = "RED";
      message =
        passRecord.status === "SUPERSEDED"
          ? "Outdated pass version. Student must present the latest regenerated pass."
          : "Pass has been cancelled by Admin. Entry denied.";
    } else if (paymentStatus !== "SUCCESSFUL" || reg.status !== "PAID") {
      scanResult = "PAYMENT_PENDING";
      statusLabel = "PAYMENT NOT VERIFIED";
      color = "RED";
      message = "Payment is pending or unverified. Entry denied.";
    } else if (passRecord.entryStatus === "CHECKED_IN") {
      scanResult = "DUPLICATE_ENTRY";
      statusLabel = "DUPLICATE ENTRY";
      color = "RED";
      message = `Already checked in at ${passRecord.checkedInGate || "Gate"} on ${passRecord.checkedInAt?.toLocaleString("en-IN") || "earlier"}.`;
    }

    if (auth.session.role === "EVENT_STAFF") {
      await prisma.entryLog.create({
        data: {
          passId: passRecord.id,
          staffId,
          gateId,
          scanResult,
          actionTaken: color === "GREEN" ? "VERIFIED" : "DENIED",
          scannedToken: extracted.slice(0, 16),
          notes: message,
        },
      });
    }

    return NextResponse.json({
      eligible: color === "GREEN",
      statusLabel,
      color,
      scanResult,
      message,
      pass: {
        id: passRecord.id,
        passCode: passRecord.passCode,
        status: passRecord.status,
        entryStatus: passRecord.entryStatus,
        checkedInAt: passRecord.checkedInAt,
        checkedInGate: passRecord.checkedInGate,
        paymentStatus,
        registrationCode: reg.registrationCode,
        categoryName: reg.category.name,
        student: {
          fullName: reg.student.fullName,
          photoUrl: reg.student.photoUrl,
          collegeName: reg.student.collegeName,
          department: reg.student.department,
          className: reg.student.className,
          academicYear: reg.student.academicYear,
          rollNumber: reg.student.rollNumber,
          mobileNumber: reg.student.mobileNumber,
        },
      },
    });
  } catch (err) {
    console.error("[api/entry/verify] Error:", err);
    return NextResponse.json({ error: "QR verification failed" }, { status: 500 });
  }
}
