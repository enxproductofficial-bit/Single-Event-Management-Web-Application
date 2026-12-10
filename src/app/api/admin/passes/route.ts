import { NextRequest, NextResponse } from "next/server";
import { ZipArchive } from "archiver";
import { PassThrough } from "stream";
import { prisma, TX_OPTIONS } from "@/lib/prisma";
import { getClientIp, requireRole } from "@/lib/auth";
import { readObject } from "@/lib/storage";
import { recordAuditLog } from "@/lib/audit";

export async function GET(req: NextRequest) {
  const auth = await requireRole(req, ["SUPER_ADMIN"]);
  if ("error" in auth) return auth.error;

  const status = req.nextUrl.searchParams.get("status")?.trim() || "";
  const search = req.nextUrl.searchParams.get("search")?.trim() || "";

  const passes = await prisma.pass.findMany({
    where: {
      ...(status ? { status: status as never } : {}),
      ...(search
        ? {
            OR: [
              { passCode: { contains: search, mode: "insensitive" } },
              { registration: { registrationCode: { contains: search, mode: "insensitive" } } },
              { registration: { student: { fullName: { contains: search, mode: "insensitive" } } } },
            ],
          }
        : {}),
    },
    include: {
      payment: { select: { status: true, internalPaymentId: true } },
      qrToken: { select: { token: true, isActive: true } },
      registration: {
        include: {
          student: { select: { fullName: true, email: true, mobileNumber: true, photoUrl: true } },
          category: { select: { name: true } },
        },
      },
      entryLogs: {
        orderBy: { scannedAt: "desc" },
        take: 5,
      },
    },
    orderBy: { generatedAt: "desc" },
    take: 200,
  });

  return NextResponse.json({ passes });
}

export async function POST(req: NextRequest) {
  // Bulk ZIP download or Pass Cancellation
  const auth = await requireRole(req, ["SUPER_ADMIN"]);
  if ("error" in auth) return auth.error;

  const body = await req.json();
  if (body.action === "CANCEL" && body.passId) {
    const passId = String(body.passId);
    const pass = await prisma.$transaction(async (tx) => {
      const updated = await tx.pass.update({
        where: { id: passId },
        data: { status: "CANCELLED", cancelledAt: new Date() },
      });
      await tx.qrToken.updateMany({
        where: { passId, isActive: true },
        data: { isActive: false, revokedAt: new Date() },
      });
      return updated;
    }, TX_OPTIONS);

    await recordAuditLog({
      actorRole: "SUPER_ADMIN",
      actorId: auth.session.sub,
      actorEmail: auth.session.email,
      action: "PASS_CANCELLED",
      entityType: "Pass",
      entityId: pass.id,
      ipAddress: getClientIp(req),
    });

    return NextResponse.json({ ok: true, pass });
  }

  // Bulk ZIP of all active passes
  const activePasses = await prisma.pass.findMany({
    where: { status: "ACTIVE" },
    orderBy: { passCode: "asc" },
  });

  const archive = new ZipArchive({ zlib: { level: 6 } });
  const stream = new PassThrough();
  const chunks: Buffer[] = [];
  stream.on("data", (c: Buffer) => chunks.push(c));

  const done = new Promise<Buffer>((resolve, reject) => {
    stream.on("end", () => resolve(Buffer.concat(chunks)));
    archive.on("error", reject);
  });

  archive.pipe(stream);

  for (const p of activePasses) {
    if (!p.pdfStorageKey) continue;
    const obj = await readObject(p.pdfStorageKey);
    if (obj) {
      archive.append(obj.buffer, { name: `${p.passCode}.pdf` });
    }
  }

  await archive.finalize();
  const zipBuffer = await done;

  return new Response(new Uint8Array(zipBuffer), {
    status: 200,
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="all-active-passes-${new Date().toISOString().slice(0, 10)}.zip"`,
    },
  });
}
