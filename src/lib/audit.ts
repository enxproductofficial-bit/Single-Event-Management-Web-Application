import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";

export interface AuditInput {
  actorRole: "SUPER_ADMIN" | "EVENT_STAFF" | "STUDENT" | "SYSTEM" | "RAZORPAY_WEBHOOK";
  actorId?: string | null;
  actorEmail?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  details?: Record<string, unknown>;
  ipAddress?: string | null;
}

export async function recordAuditLog(input: AuditInput): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        actorRole: input.actorRole,
        actorId: input.actorId ?? null,
        actorEmail: input.actorEmail ?? null,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId ?? null,
        details: (input.details ?? undefined) as Prisma.InputJsonValue | undefined,
        ipAddress: input.ipAddress ?? null,
      },
    });
  } catch (error) {
    console.error("[audit] Failed to write audit log:", error);
  }
}
