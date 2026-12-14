import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import QRCode from "qrcode";
import PDFDocument from "pdfkit";
import { prisma, TX_OPTIONS } from "@/lib/prisma";
import { readObject, uploadObject } from "@/lib/storage";
import { recordAuditLog } from "@/lib/audit";
import { runInBackground } from "@/lib/background";
import { sendEmailNotification, sendWhatsAppNotification } from "@/lib/notifications";

export function buildVerifyUrl(token: string): string {
  const baseUrl = (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/+$/, "");
  return `${baseUrl}/verify/${token}`;
}

export function extractTokenFromScanInput(input: string): string {
  const trimmed = input.trim();
  const verifyMatch = trimmed.match(/\/verify\/([a-zA-Z0-9_-]+)/);
  if (verifyMatch?.[1]) {
    return verifyMatch[1];
  }
  return trimmed;
}

export async function generateQrCodeDataUrl(content: string): Promise<string> {
  return QRCode.toDataURL(content, {
    errorCorrectionLevel: "H",
    margin: 2,
    width: 320,
    color: { dark: "#0F172A", light: "#FFFFFF" },
  });
}

async function generateQrCodeBuffer(content: string): Promise<Buffer> {
  return QRCode.toBuffer(content, {
    errorCorrectionLevel: "H",
    margin: 2,
    width: 360,
    color: { dark: "#0F172A", light: "#FFFFFF" },
  });
}

async function tryLoadImageBuffer(storageKey?: string | null): Promise<Buffer | null> {
  if (!storageKey) return null;
  try {
    const obj = await readObject(storageKey);
    if (!obj) return null;
    // PDFKit natively embeds JPEG and PNG buffers reliably
    if (obj.contentType === "image/jpeg" || obj.contentType === "image/png") {
      return obj.buffer;
    }
    return null;
  } catch {
    return null;
  }
}

export async function renderPassPdfBuffer(params: {
  passCode: string;
  registrationCode: string;
  verifyUrl: string;
  eventName: string;
  eventDate: Date;
  venue: string;
  studentName: string;
  mobileNumber: string;
  collegeName: string;
  department: string;
  academicYear: string;
  className: string;
  categoryName: string;
  studentPhotoKey?: string | null;
  instructions: {
    reportingTime: string;
    entryTiming: string;
    studentIdRequirement: string;
    nonTransferablePolicy: string;
    oneTimeEntryPolicy: string;
    prohibitedItems: string;
    dressCode: string;
    emergencyContact: string;
    organizerContact: string;
    generalGuidelines: string;
  } | null;
}): Promise<Buffer> {
  const qrBuffer = await generateQrCodeBuffer(params.verifyUrl);
  const photoBuffer = await tryLoadImageBuffer(params.studentPhotoKey);
  let logoBuffer: Buffer | null = null;
  try {
    logoBuffer = await fs.readFile(path.resolve(process.cwd(), "public/images/antyodaya-2026-logo.jpg"));
  } catch {
    logoBuffer = null;
  }

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A5",
      layout: "portrait",
      margin: 24,
      info: {
        Title: `Event Pass - ${params.passCode}`,
        Author: "Enterprenex Solutions Pvt. Ltd.",
        Subject: `${params.eventName} Digital Entry Pass`,
      },
    });

    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const pageWidth = doc.page.width;
    const contentWidth = pageWidth - 48;

    // ==================== PAGE 1: FRONT SIDE ====================
    // Header Banner
    doc.save();
    doc.roundedRect(24, 24, contentWidth, 82, 10).fill("#0F172A");
    if (logoBuffer) {
      try {
        doc.roundedRect(34, 34, 62, 62, 8).fill("#FFFFFF");
        doc.image(logoBuffer, 37, 37, { fit: [56, 56], align: "center", valign: "center" });
      } catch {
        // ignore logo embed error
      }
    }
    const headerTextX = logoBuffer ? 106 : 40;
    const headerTextWidth = logoBuffer ? contentWidth - 96 : contentWidth - 32;
    doc.fillColor("#38BDF8").fontSize(9).font("Times-Bold").text("OFFICIAL DIGITAL ENTRY PASS", headerTextX, 38, {
      characterSpacing: 1.5,
    });
    doc.fillColor("#FFFFFF").fontSize(14).font("Times-Bold").text(params.eventName, headerTextX, 54, {
      width: headerTextWidth,
      ellipsis: true,
    });
    const formattedDate = params.eventDate.toLocaleDateString("en-IN", {
      weekday: "short",
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
    doc
      .fillColor("#CBD5E1")
      .fontSize(8.5)
      .font("Times-Roman")
      .text(`${formattedDate}  |  ${params.venue}`, headerTextX, 82, { width: headerTextWidth, ellipsis: true });
    doc.restore();

    // Pass ID & Category Strip
    doc.save();
    doc.roundedRect(24, 116, contentWidth, 34, 8).fill("#EFF6FF").stroke("#BFDBFE");
    doc.fillColor("#1E3A8A").fontSize(9).font("Times-Bold").text(`PASS ID: ${params.passCode}`, 36, 128);
    doc
      .fillColor("#1D4ED8")
      .fontSize(9)
      .font("Times-Bold")
      .text(`CATEGORY: ${params.categoryName.toUpperCase()}`, 24, 128, {
        width: contentWidth - 12,
        align: "right",
      });
    doc.restore();

    // Student Photo + Core Identity Card
    const cardTop = 162;
    doc.save();
    doc.roundedRect(24, cardTop, contentWidth, 162, 10).fill("#FFFFFF").stroke("#E2E8F0");

    // Photo frame
    doc.roundedRect(38, cardTop + 16, 92, 112, 8).fill("#F1F5F9").stroke("#CBD5E1");
    if (photoBuffer) {
      try {
        doc.image(photoBuffer, 40, cardTop + 18, {
          fit: [88, 108],
          align: "center",
          valign: "center",
        });
      } catch {
        doc.fillColor("#64748B").fontSize(8).text("PHOTO ON FILE", 44, cardTop + 65, { width: 80, align: "center" });
      }
    } else {
      doc.fillColor("#64748B").fontSize(8).text("PHOTO ON FILE", 44, cardTop + 65, { width: 80, align: "center" });
    }
    doc.fillColor("#475569").fontSize(7.5).font("Times-Bold").text(params.registrationCode, 38, cardTop + 134, {
      width: 92,
      align: "center",
    });

    // Student details column
    const infoX = 144;
    const infoWidth = contentWidth - 134;
    doc.fillColor("#64748B").fontSize(8).font("Times-Bold").text("ATTENDEE NAME", infoX, cardTop + 16);
    doc.fillColor("#0F172A").fontSize(13).font("Times-Bold").text(params.studentName, infoX, cardTop + 28, {
      width: infoWidth,
      ellipsis: true,
    });

    const rows = [
      ["MOBILE", params.mobileNumber],
      ["COLLEGE", params.collegeName],
      ["DEPARTMENT", params.department],
      ["CLASS / YEAR", `${params.className} (${params.academicYear})`],
    ];

    let yOffset = cardTop + 54;
    for (const [label, value] of rows) {
      doc.fillColor("#64748B").fontSize(7).font("Times-Bold").text(label, infoX, yOffset);
      doc.fillColor("#1E293B").fontSize(9).font("Times-Roman").text(value, infoX, yOffset + 9, {
        width: infoWidth,
        ellipsis: true,
      });
      yOffset += 25;
    }
    doc.restore();

    // QR Code Verification Box
    const qrTop = 336;
    doc.save();
    doc.roundedRect(24, qrTop, contentWidth, 210, 10).fill("#F8FAFC").stroke("#CBD5E1");
    doc.image(qrBuffer, (pageWidth - 140) / 2, qrTop + 16, { width: 140, height: 140 });
    doc
      .fillColor("#0F172A")
      .fontSize(10)
      .font("Times-Bold")
      .text("SCAN AT EVENT GATE FOR ENTRY", 36, qrTop + 164, { width: contentWidth - 24, align: "center" });
    doc
      .fillColor("#64748B")
      .fontSize(7.5)
      .font("Times-Roman")
      .text("Single-use verified QR pass. Present original Student Photo ID with this pass.", 36, qrTop + 180, {
        width: contentWidth - 24,
        align: "center",
      });
    doc.restore();

    // Footer Page 1
    doc
      .fillColor("#94A3B8")
      .fontSize(7.5)
      .font("Times-Roman")
      .text("Page 1 of 2 — Front Side  |  Powered by Enterprenex Solutions Pvt. Ltd.", 24, doc.page.height - 34, {
        width: contentWidth,
        align: "center",
      });

    // ==================== PAGE 2: BACK SIDE ====================
    doc.addPage({ size: "A5", layout: "portrait", margin: 24 });

    doc.save();
    doc.roundedRect(24, 24, contentWidth, 54, 10).fill("#0F172A");
    doc
      .fillColor("#38BDF8")
      .fontSize(8.5)
      .font("Times-Bold")
      .text("EVENT ENTRY GUIDELINES & POLICIES", 40, 36, { characterSpacing: 1.2 });
    doc.fillColor("#FFFFFF").fontSize(12).font("Times-Bold").text(`${params.eventName} — Back Side`, 40, 50, {
      width: contentWidth - 32,
      ellipsis: true,
    });
    doc.restore();

    const inst = params.instructions ?? {
      reportingTime: "As announced by organizer",
      entryTiming: "As announced by organizer",
      studentIdRequirement: "Original College ID Card mandatory at gate.",
      nonTransferablePolicy: "Pass is strictly non-transferable.",
      oneTimeEntryPolicy: "One-time entry only; re-entry not permitted.",
      prohibitedItems: "Alcohol, sharp objects, outside beverages, unauthorized gear.",
      dressCode: "Formal / Smart Ethnic",
      emergencyContact: "Contact Event Security Desk",
      organizerContact: "Contact Event Committee",
      generalGuidelines: "Follow gate staff instructions at all times.",
    };

    const backSections = [
      ["Reporting & Entry Timings", `Reporting: ${inst.reportingTime} | Entry: ${inst.entryTiming}`],
      ["Student ID Requirements", inst.studentIdRequirement],
      ["Non-Transferable Policy", inst.nonTransferablePolicy],
      ["One-Time Entry Policy", inst.oneTimeEntryPolicy],
      ["Dress Code", inst.dressCode],
      ["Prohibited Items", inst.prohibitedItems],
      ["General Event Guidelines", inst.generalGuidelines],
      ["Emergency Contact", inst.emergencyContact],
      ["Organizer Contact Details", inst.organizerContact],
    ];

    let backY = 92;
    for (const [heading, body] of backSections) {
      doc.save();
      doc.roundedRect(24, backY, contentWidth, 46, 6).fill("#F8FAFC").stroke("#E2E8F0");
      doc.fillColor("#1E3A8A").fontSize(8).font("Times-Bold").text(heading.toUpperCase(), 34, backY + 7);
      doc.fillColor("#334155").fontSize(8).font("Times-Roman").text(body, 34, backY + 19, {
        width: contentWidth - 20,
        height: 24,
        ellipsis: true,
      });
      doc.restore();
      backY += 52;
    }

    doc
      .fillColor("#94A3B8")
      .fontSize(7.5)
      .font("Times-Roman")
      .text(`Page 2 of 2 — Back Side  |  Pass ID: ${params.passCode}`, 24, doc.page.height - 34, {
        width: contentWidth,
        align: "center",
      });

    doc.end();
  });
}

export async function formatPassForClient(pass: {
  id: string;
  passCode: string;
  status: string;
  entryStatus: string;
  version: number;
  pdfUrl: string | null;
  generatedAt: Date;
  checkedInAt: Date | null;
  checkedInGate: string | null;
  qrToken?: { token: string } | null;
}) {
  const qrDataUrl =
    pass.qrToken && pass.status === "ACTIVE"
      ? await generateQrCodeDataUrl(buildVerifyUrl(pass.qrToken.token))
      : null;
  return {
    id: pass.id,
    passCode: pass.passCode,
    status: pass.status,
    entryStatus: pass.entryStatus,
    version: pass.version,
    pdfUrl: pass.pdfUrl,
    generatedAt: pass.generatedAt,
    checkedInAt: pass.checkedInAt,
    checkedInGate: pass.checkedInGate,
    qrDataUrl,
  };
}

export async function issueOrEnsurePassForRegistration(params: {
  registrationId: string;
  paymentId?: string | null;
  regenerate?: boolean;
  deferArtifacts?: boolean;
  actorRole?: "SUPER_ADMIN" | "EVENT_STAFF" | "SYSTEM" | "RAZORPAY_WEBHOOK" | "STUDENT";
  actorId?: string | null;
  actorEmail?: string | null;
}) {
  const registration = await prisma.registration.findUnique({
    where: { id: params.registrationId },
    include: {
      student: true,
      event: { include: { instructions: true } },
      category: true,
      payments: {
        where: { status: "SUCCESSFUL" },
        orderBy: { paidAt: "desc" },
        take: 1,
      },
      passes: {
        orderBy: { version: "desc" },
        include: { qrToken: true },
      },
    },
  });

  if (!registration) {
    throw new Error("Registration not found.");
  }

  const verifiedPayment =
    (params.paymentId
      ? await prisma.payment.findUnique({ where: { id: params.paymentId } })
      : registration.payments[0]) ?? null;

  if (!verifiedPayment || verifiedPayment.status !== "SUCCESSFUL") {
    throw new Error("Cannot generate pass: verified successful payment is required.");
  }

  if (registration.status === "CANCELLED" || registration.status === "REFUNDED") {
    throw new Error(`Cannot generate pass for ${registration.status.toLowerCase()} registration.`);
  }

  if (registration.status !== "PAID") {
    throw new Error("Cannot generate pass: registration payment is not completed.");
  }

  const existingActive = registration.passes.find((p) => p.status === "ACTIVE");
  if (existingActive && !params.regenerate) {
    return existingActive;
  }

  const latestAny = registration.passes[0];
  // Generate unique token + pass code across all historical pass versions
  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
  const verifyUrl = buildVerifyUrl(rawToken);
  const nextVersion = latestAny ? latestAny.version + 1 : 1;
  const passCode =
    nextVersion === 1
      ? `PASS-${registration.registrationCode}`
      : `PASS-${registration.registrationCode}-V${nextVersion}`;

  const deferArtifacts = params.deferArtifacts ?? !params.regenerate;
  const pdfParams = {
    passCode,
    registrationCode: registration.registrationCode,
    verifyUrl,
    eventName: registration.event.name,
    eventDate: registration.event.eventDate,
    venue: registration.event.venue,
    studentName: registration.student.fullName,
    mobileNumber: registration.student.mobileNumber,
    collegeName: registration.student.collegeName,
    department: registration.student.department,
    academicYear: registration.student.academicYear,
    className: registration.student.className,
    categoryName: registration.category.name,
    studentPhotoKey: registration.student.photoKey,
    instructions: registration.event.instructions,
  };

  let uploaded: { key: string; url: string } | null = null;
  if (!deferArtifacts) {
    const pdfBuffer = await renderPassPdfBuffer(pdfParams);
    uploaded = await uploadObject({
      folder: "passes",
      filenameHint: `${passCode}.pdf`,
      contentType: "application/pdf",
      body: pdfBuffer,
    });
  }

  let createdPass;
  try {
    createdPass = await prisma.$transaction(async (tx) => {
      // Supersede prior active passes & revoke prior active tokens atomically
      await tx.pass.updateMany({
        where: { registrationId: registration.id, status: "ACTIVE" },
        data: { status: "SUPERSEDED" },
      });
      await tx.qrToken.updateMany({
        where: { registrationId: registration.id, isActive: true },
        data: { isActive: false, revokedAt: new Date() },
      });

      const newPass = await tx.pass.create({
        data: {
          passCode,
          registrationId: registration.id,
          paymentId: verifiedPayment.id,
          status: "ACTIVE",
          entryStatus: existingActive?.entryStatus ?? latestAny?.entryStatus ?? "NOT_CHECKED_IN",
          pdfStorageKey: uploaded?.key ?? null,
          pdfUrl: uploaded?.url ?? null,
          version: nextVersion,
          qrToken: {
            create: {
              token: rawToken,
              tokenHash,
              registrationId: registration.id,
              isActive: true,
            },
          },
        },
        include: { qrToken: true },
      });

      return newPass;
    }, TX_OPTIONS);
  } catch (err) {
    const code = err && typeof err === "object" && "code" in err ? String((err as { code?: unknown }).code) : "";
    if (code === "P2002" && !params.regenerate) {
      const concurrentActive = await prisma.pass.findFirst({
        where: { registrationId: registration.id, status: "ACTIVE" },
        include: { qrToken: true },
        orderBy: { version: "desc" },
      });
      if (concurrentActive) return concurrentActive;
    }
    throw err;
  }

  await runInBackground(`pass-${passCode}`, async () => {
    if (deferArtifacts) {
      const pdfBuffer = await renderPassPdfBuffer(pdfParams);
      const stored = await uploadObject({
        folder: "passes",
        filenameHint: `${passCode}.pdf`,
        contentType: "application/pdf",
        body: pdfBuffer,
      });
      await prisma.pass.update({
        where: { id: createdPass.id },
        data: { pdfStorageKey: stored.key, pdfUrl: stored.url },
      });
    }

    await recordAuditLog({
      actorRole: params.actorRole ?? "SYSTEM",
      actorId: params.actorId ?? null,
      actorEmail: params.actorEmail ?? null,
      action: params.regenerate ? "PASS_REGENERATED" : "PASS_GENERATED",
      entityType: "Pass",
      entityId: createdPass.id,
      details: {
        passCode: createdPass.passCode,
        registrationId: registration.id,
        registrationCode: registration.registrationCode,
        version: nextVersion,
      },
    });

    const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/+$/, "");
    const passPageUrl = `${appUrl}/student`;
    const pdfDownloadUrl = `${appUrl}/api/passes/${createdPass.id}/download`;

    if (registration.event.emailEnabled) {
      await sendEmailNotification({
        registrationId: registration.id,
        toEmail: registration.student.email,
        eventType: "PASS_GENERATED",
        subject: `Your Event Pass is Ready (${createdPass.passCode}) — ${registration.event.name}`,
        text: `Hi ${registration.student.fullName}, your pass (${createdPass.passCode}) is ready. View your digital pass at ${passPageUrl} or download PDF at ${pdfDownloadUrl}.`,
        html: `<p>Hi <strong>${registration.student.fullName}</strong>,</p><p>Your payment is verified and your official pass <strong>${createdPass.passCode}</strong> for <strong>${registration.event.name}</strong> is ready.</p><p><a href="${passPageUrl}">Open Digital Pass</a> | <a href="${pdfDownloadUrl}">Download Printable PDF</a></p>`,
      });
    }

    await sendWhatsAppNotification({
      registrationId: registration.id,
      toPhone: registration.student.mobileNumber,
      eventType: "PASS_GENERATED",
      message: `Hi ${registration.student.fullName}, your ${registration.event.name} pass (${createdPass.passCode}) is ready! View & download: ${passPageUrl}`,
      eventWhatsAppEnabled: registration.event.whatsappEnabled,
    });
  });

  return createdPass;
}
