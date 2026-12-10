import { NextRequest, NextResponse } from "next/server";
import { prisma, TX_OPTIONS } from "@/lib/prisma";
import { entryCheckInSchema } from "@/lib/validators";
import { getClientIp, requireRole } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";

export async function POST(req: NextRequest) {
  try {
    const auth = await requireRole(req, ["EVENT_STAFF", "SUPER_ADMIN"]);
    if ("error" in auth) return auth.error;

    const body = await req.json();
    const parsed = entryCheckInSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid check-in request" },
        { status: 400 }
      );
    }

    const { passId, gateId, decision, notes } = parsed.data;
    const ip = getClientIp(req);

    let staffId = auth.session.sub;
    if (auth.session.role === "SUPER_ADMIN") {
      const firstStaff = await prisma.staff.findFirst({ where: { isActive: true } });
      if (!firstStaff) {
        return NextResponse.json(
          { error: "At least one active staff account is required to log gate check-in." },
          { status: 400 }
        );
      }
      staffId = firstStaff.id;
    }

    if (decision === "REJECT") {
      await prisma.entryLog.create({
        data: {
          passId,
          staffId,
          gateId,
          scanResult: "REJECTED",
          actionTaken: "DENIED",
          notes: notes || "Rejected by gate staff",
        },
      });
      await recordAuditLog({
        actorRole: auth.session.role,
        actorId: auth.session.sub,
        actorEmail: auth.session.email,
        action: "ENTRY_REJECTED",
        entityType: "Pass",
        entityId: passId,
        details: { gateId, notes },
        ipAddress: ip,
      });
      return NextResponse.json({ checkedIn: false, status: "REJECTED" });
    }

    // Atomic check-in: prevents two staff scanning the same pass simultaneously (Edge Case #11)
    const result = await prisma.$transaction(async (tx) => {
      const now = new Date();
      const updated = await tx.pass.updateMany({
        where: {
          id: passId,
          status: "ACTIVE",
          entryStatus: "NOT_CHECKED_IN",
          registration: { status: "PAID" },
          payment: { status: "SUCCESSFUL" },
        },
        data: {
          entryStatus: "CHECKED_IN",
          checkedInAt: now,
          checkedInGate: gateId,
          checkedInByStaffId: staffId,
        },
      });

      if (updated.count === 0) {
        const current = await tx.pass.findUnique({
          where: { id: passId },
          select: { entryStatus: true, status: true, checkedInGate: true, checkedInAt: true },
        });
        await tx.entryLog.create({
          data: {
            passId,
            staffId,
            gateId,
            scanResult: current?.entryStatus === "CHECKED_IN" ? "DUPLICATE_ENTRY" : "REJECTED",
            actionTaken: "DENIED",
            notes:
              current?.entryStatus === "CHECKED_IN"
                ? `Concurrent or duplicate check-in blocked (already entered at ${current.checkedInGate})`
                : `Ineligible pass status: ${current?.status ?? "NOT_FOUND"}`,
          },
        });
        return { ok: false as const, current };
      }

      await tx.entryLog.create({
        data: {
          passId,
          staffId,
          gateId,
          scanResult: "APPROVED",
          actionTaken: "CHECKED_IN",
          notes: notes || "Entry approved by gate staff",
        },
      });

      return { ok: true as const, checkedInAt: now };
    }, TX_OPTIONS);

    if (!result.ok) {
      return NextResponse.json(
        {
          error:
            result.current?.entryStatus === "CHECKED_IN"
              ? `Duplicate Entry Blocked: already checked in at ${result.current.checkedInGate}.`
              : "Pass is no longer eligible for entry.",
          code: "DUPLICATE_OR_INELIGIBLE",
        },
        { status: 409 }
      );
    }

    await recordAuditLog({
      actorRole: auth.session.role,
      actorId: auth.session.sub,
      actorEmail: auth.session.email,
      action: "ENTRY_APPROVED",
      entityType: "Pass",
      entityId: passId,
      details: { gateId, checkedInAt: result.checkedInAt },
      ipAddress: ip,
    });

    return NextResponse.json({
      checkedIn: true,
      checkedInAt: result.checkedInAt,
      gateId,
    });
  } catch (err) {
    console.error("[api/entry/check-in] Error:", err);
    return NextResponse.json({ error: "Failed to complete check-in" }, { status: 500 });
  }
}
