import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma, TX_OPTIONS } from "@/lib/prisma";
import { getClientIp, requireRole } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";

export async function PATCH(req: NextRequest) {
  try {
    const auth = await requireRole(req, ["SUPER_ADMIN"]);
    if ("error" in auth) return auth.error;

    const event = await prisma.event.findFirst({ where: { isActive: true } });
    if (!event) {
      return NextResponse.json({ error: "Active event not found" }, { status: 404 });
    }

    const body = await req.json();
    const { instructions, ...eventFields } = body;

    await prisma.$transaction(async (tx) => {
      await tx.event.update({
        where: { id: event.id },
        data: {
          ...(eventFields.name !== undefined ? { name: String(eventFields.name) } : {}),
          ...(eventFields.tagline !== undefined ? { tagline: eventFields.tagline || null } : {}),
          ...(eventFields.description !== undefined ? { description: String(eventFields.description) } : {}),
          ...(eventFields.logoUrl !== undefined ? { logoUrl: eventFields.logoUrl || null } : {}),
          ...(eventFields.bannerUrl !== undefined ? { bannerUrl: eventFields.bannerUrl || null } : {}),
          ...(eventFields.eventDate !== undefined ? { eventDate: new Date(eventFields.eventDate) } : {}),
          ...(eventFields.venue !== undefined ? { venue: String(eventFields.venue) } : {}),
          ...(eventFields.registrationUrl !== undefined
            ? { registrationUrl: String(eventFields.registrationUrl) }
            : {}),
          ...(eventFields.registrationDeadline !== undefined
            ? { registrationDeadline: new Date(eventFields.registrationDeadline) }
            : {}),
          ...(eventFields.isRegistrationOpen !== undefined
            ? { isRegistrationOpen: Boolean(eventFields.isRegistrationOpen) }
            : {}),
          ...(eventFields.termsAndConditions !== undefined
            ? { termsAndConditions: String(eventFields.termsAndConditions) }
            : {}),
          ...(eventFields.organizerName !== undefined
            ? { organizerName: String(eventFields.organizerName) }
            : {}),
          ...(eventFields.organizerEmail !== undefined
            ? { organizerEmail: String(eventFields.organizerEmail) }
            : {}),
          ...(eventFields.organizerPhone !== undefined
            ? { organizerPhone: String(eventFields.organizerPhone) }
            : {}),
          ...(eventFields.emergencyContact !== undefined
            ? { emergencyContact: String(eventFields.emergencyContact) }
            : {}),
          ...(eventFields.emailEnabled !== undefined
            ? { emailEnabled: Boolean(eventFields.emailEnabled) }
            : {}),
          ...(eventFields.whatsappEnabled !== undefined
            ? { whatsappEnabled: Boolean(eventFields.whatsappEnabled) }
            : {}),
          ...(eventFields.retentionDays !== undefined
            ? { retentionDays: Number(eventFields.retentionDays) }
            : {}),
        },
      });

      if (instructions && typeof instructions === "object") {
        await tx.eventInstruction.upsert({
          where: { eventId: event.id },
          update: {
            ...(instructions.reportingTime !== undefined ? { reportingTime: String(instructions.reportingTime) } : {}),
            ...(instructions.entryTiming !== undefined ? { entryTiming: String(instructions.entryTiming) } : {}),
            ...(instructions.studentIdRequirement !== undefined
              ? { studentIdRequirement: String(instructions.studentIdRequirement) }
              : {}),
            ...(instructions.nonTransferablePolicy !== undefined
              ? { nonTransferablePolicy: String(instructions.nonTransferablePolicy) }
              : {}),
            ...(instructions.oneTimeEntryPolicy !== undefined
              ? { oneTimeEntryPolicy: String(instructions.oneTimeEntryPolicy) }
              : {}),
            ...(instructions.prohibitedItems !== undefined
              ? { prohibitedItems: String(instructions.prohibitedItems) }
              : {}),
            ...(instructions.dressCode !== undefined ? { dressCode: String(instructions.dressCode) } : {}),
            ...(instructions.emergencyContact !== undefined
              ? { emergencyContact: String(instructions.emergencyContact) }
              : {}),
            ...(instructions.organizerContact !== undefined
              ? { organizerContact: String(instructions.organizerContact) }
              : {}),
            ...(instructions.generalGuidelines !== undefined
              ? { generalGuidelines: String(instructions.generalGuidelines) }
              : {}),
          },
          create: {
            eventId: event.id,
            reportingTime: String(instructions.reportingTime || "5:30 PM"),
            entryTiming: String(instructions.entryTiming || "5:30 PM - 7:30 PM"),
            studentIdRequirement: String(instructions.studentIdRequirement || "Original College ID required"),
            nonTransferablePolicy: String(instructions.nonTransferablePolicy || "Non-transferable pass"),
            oneTimeEntryPolicy: String(instructions.oneTimeEntryPolicy || "One-time entry only"),
            prohibitedItems: String(instructions.prohibitedItems || "Alcohol, sharp objects"),
            dressCode: String(instructions.dressCode || "Formal / Ethnic"),
            emergencyContact: String(instructions.emergencyContact || event.emergencyContact),
            organizerContact: String(instructions.organizerContact || event.organizerEmail),
            generalGuidelines: String(instructions.generalGuidelines || "Follow staff instructions"),
          },
        });
      }
    }, TX_OPTIONS);

    await recordAuditLog({
      actorRole: "SUPER_ADMIN",
      actorId: auth.session.sub,
      actorEmail: auth.session.email,
      action: "EVENT_SETTINGS_UPDATED",
      entityType: "Event",
      entityId: event.id,
      ipAddress: getClientIp(req),
    });

    const updated = await prisma.event.findUnique({
      where: { id: event.id },
      include: { instructions: true },
    });

    try {
      revalidatePath("/");
      revalidatePath("/register");
    } catch {
      // Ignore outside Next.js request store (e.g. unit/integration tests)
    }

    return NextResponse.json({ event: updated });
  } catch (err) {
    console.error("[api/admin/event PATCH] Error:", err);
    return NextResponse.json({ error: "Failed to update event settings" }, { status: 500 });
  }
}
