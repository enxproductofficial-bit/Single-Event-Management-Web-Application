import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";
import { prisma } from "@/lib/prisma";

export type ReportType =
  | "student-database"
  | "category-registrations"
  | "payment-transactions"
  | "revenue"
  | "successful-payments"
  | "failed-payments"
  | "pass-generation"
  | "entry-verification"
  | "gate-check-ins";

export interface ReportDataset {
  title: string;
  columns: { header: string; key: string; width?: number }[];
  rows: Record<string, string | number>[];
}

export async function buildReportDataset(type: ReportType): Promise<ReportDataset> {
  switch (type) {
    case "student-database": {
      const regs = await prisma.registration.findMany({
        include: { student: true, category: true },
        orderBy: { createdAt: "desc" },
      });
      return {
        title: "Complete Student Database",
        columns: [
          { header: "Registration ID", key: "registrationCode", width: 18 },
          { header: "Full Name", key: "fullName", width: 24 },
          { header: "Email", key: "email", width: 28 },
          { header: "Mobile", key: "mobileNumber", width: 16 },
          { header: "College", key: "collegeName", width: 26 },
          { header: "Department", key: "department", width: 18 },
          { header: "Class / Year", key: "classYear", width: 18 },
          { header: "Roll Number", key: "rollNumber", width: 14 },
          { header: "Category", key: "category", width: 18 },
          { header: "Fee (INR)", key: "fee", width: 12 },
          { header: "Status", key: "status", width: 16 },
        ],
        rows: regs.map((r) => ({
          registrationCode: r.registrationCode,
          fullName: r.student.fullName,
          email: r.student.email,
          mobileNumber: r.student.mobileNumber,
          collegeName: r.student.collegeName,
          department: r.student.department,
          classYear: `${r.student.className} / ${r.student.academicYear}`,
          rollNumber: r.student.rollNumber,
          category: r.category.name,
          fee: Number(r.feeSnapshot),
          status: r.status,
        })),
      };
    }

    case "category-registrations": {
      const categories = await prisma.registrationCategory.findMany({
        include: {
          registrations: {
            include: { payments: { where: { status: "SUCCESSFUL" } } },
          },
        },
        orderBy: { sortOrder: "asc" },
      });
      return {
        title: "Category-wise Registration Report",
        columns: [
          { header: "Category", key: "name", width: 22 },
          { header: "Current Fee (INR)", key: "fee", width: 16 },
          { header: "Capacity", key: "capacity", width: 12 },
          { header: "Total Registrations", key: "totalRegs", width: 18 },
          { header: "Paid Registrations", key: "paidRegs", width: 18 },
          { header: "Remaining Slots", key: "remaining", width: 16 },
          { header: "Collected Revenue (INR)", key: "revenue", width: 22 },
        ],
        rows: categories.map((c) => {
          const activeRegs = c.registrations.filter((r) => r.status !== "CANCELLED" && r.status !== "REFUNDED");
          const paidRegs = c.registrations.filter((r) => r.status === "PAID");
          const revenue = paidRegs.reduce(
            (acc, r) => acc + r.payments.reduce((pAcc, p) => pAcc + Number(p.amount) - Number(p.refundAmount), 0),
            0
          );
          return {
            name: c.name,
            fee: Number(c.feeAmount),
            capacity: c.capacity,
            totalRegs: activeRegs.length,
            paidRegs: paidRegs.length,
            remaining: Math.max(0, c.capacity - activeRegs.length),
            revenue,
          };
        }),
      };
    }

    case "payment-transactions":
    case "successful-payments":
    case "failed-payments": {
      const where =
        type === "successful-payments"
          ? { status: "SUCCESSFUL" as const }
          : type === "failed-payments"
            ? { status: "FAILED" as const }
            : undefined;
      const payments = await prisma.payment.findMany({
        where,
        include: { registration: { include: { student: true, category: true } } },
        orderBy: { createdAt: "desc" },
      });
      const titles: Record<string, string> = {
        "payment-transactions": "Payment Transaction Report",
        "successful-payments": "Successful Payment Report",
        "failed-payments": "Failed Payment Report",
      };
      return {
        title: titles[type],
        columns: [
          { header: "Internal Payment ID", key: "internalPaymentId", width: 22 },
          { header: "Registration ID", key: "registrationCode", width: 18 },
          { header: "Student Name", key: "studentName", width: 22 },
          { header: "Category", key: "category", width: 18 },
          { header: "Amount (INR)", key: "amount", width: 14 },
          { header: "Refunded (INR)", key: "refundAmount", width: 14 },
          { header: "Status", key: "status", width: 16 },
          { header: "Razorpay Order ID", key: "orderId", width: 24 },
          { header: "Razorpay Payment ID", key: "paymentId", width: 24 },
          { header: "Timestamp", key: "timestamp", width: 22 },
        ],
        rows: payments.map((p) => ({
          internalPaymentId: p.internalPaymentId,
          registrationCode: p.registration.registrationCode,
          studentName: p.registration.student.fullName,
          category: p.registration.category.name,
          amount: Number(p.amount),
          refundAmount: Number(p.refundAmount),
          status: p.status,
          orderId: p.razorpayOrderId ?? "-",
          paymentId: p.razorpayPaymentId ?? "-",
          timestamp: (p.paidAt ?? p.createdAt).toISOString(),
        })),
      };
    }

    case "revenue": {
      const payments = await prisma.payment.findMany({
        where: { status: { in: ["SUCCESSFUL", "REFUNDED", "PARTIALLY_REFUNDED"] } },
        include: { registration: { include: { category: true } } },
        orderBy: { createdAt: "desc" },
      });
      const byCategory = new Map<string, { count: number; gross: number; refunds: number }>();
      for (const p of payments) {
        const cat = p.registration.category.name;
        const curr = byCategory.get(cat) ?? { count: 0, gross: 0, refunds: 0 };
        curr.count += 1;
        curr.gross += Number(p.amount);
        curr.refunds += Number(p.refundAmount);
        byCategory.set(cat, curr);
      }
      return {
        title: "Revenue & Reconciliation Report",
        columns: [
          { header: "Category", key: "category", width: 24 },
          { header: "Transactions", key: "count", width: 14 },
          { header: "Gross Collected (INR)", key: "gross", width: 20 },
          { header: "Refunds (INR)", key: "refunds", width: 16 },
          { header: "Net Revenue (INR)", key: "net", width: 20 },
        ],
        rows: Array.from(byCategory.entries()).map(([category, v]) => ({
          category,
          count: v.count,
          gross: v.gross,
          refunds: v.refunds,
          net: v.gross - v.refunds,
        })),
      };
    }

    case "pass-generation": {
      const passes = await prisma.pass.findMany({
        include: { registration: { include: { student: true, category: true } } },
        orderBy: { generatedAt: "desc" },
      });
      return {
        title: "Pass Generation Report",
        columns: [
          { header: "Pass Code", key: "passCode", width: 22 },
          { header: "Registration ID", key: "registrationCode", width: 18 },
          { header: "Student Name", key: "studentName", width: 22 },
          { header: "Category", key: "category", width: 18 },
          { header: "Version", key: "version", width: 10 },
          { header: "Pass Status", key: "status", width: 14 },
          { header: "Entry Status", key: "entryStatus", width: 16 },
          { header: "Generated At", key: "generatedAt", width: 22 },
        ],
        rows: passes.map((p) => ({
          passCode: p.passCode,
          registrationCode: p.registration.registrationCode,
          studentName: p.registration.student.fullName,
          category: p.registration.category.name,
          version: p.version,
          status: p.status,
          entryStatus: p.entryStatus,
          generatedAt: p.generatedAt.toISOString(),
        })),
      };
    }

    case "entry-verification": {
      const logs = await prisma.entryLog.findMany({
        include: {
          staff: true,
          pass: { include: { registration: { include: { student: true, category: true } } } },
        },
        orderBy: { scannedAt: "desc" },
      });
      return {
        title: "Entry Verification Report",
        columns: [
          { header: "Scanned At", key: "scannedAt", width: 22 },
          { header: "Gate", key: "gateId", width: 22 },
          { header: "Staff Name", key: "staffName", width: 20 },
          { header: "Pass Code", key: "passCode", width: 22 },
          { header: "Student Name", key: "studentName", width: 22 },
          { header: "Category", key: "category", width: 16 },
          { header: "Scan Result", key: "scanResult", width: 18 },
          { header: "Action", key: "actionTaken", width: 14 },
        ],
        rows: logs.map((l) => ({
          scannedAt: l.scannedAt.toISOString(),
          gateId: l.gateId,
          staffName: l.staff.name,
          passCode: l.pass?.passCode ?? "-",
          studentName: l.pass?.registration.student.fullName ?? "Unknown",
          category: l.pass?.registration.category.name ?? "-",
          scanResult: l.scanResult,
          actionTaken: l.actionTaken,
        })),
      };
    }

    case "gate-check-ins": {
      const logs = await prisma.entryLog.findMany({
        orderBy: { scannedAt: "desc" },
      });
      const gateMap = new Map<string, { approved: number; rejected: number; duplicate: number; total: number }>();
      for (const log of logs) {
        const curr = gateMap.get(log.gateId) ?? { approved: 0, rejected: 0, duplicate: 0, total: 0 };
        curr.total += 1;
        if (log.actionTaken === "CHECKED_IN" || log.scanResult === "APPROVED") curr.approved += 1;
        else if (log.scanResult === "DUPLICATE_ENTRY") curr.duplicate += 1;
        else if (log.actionTaken === "DENIED" || log.scanResult === "REJECTED") curr.rejected += 1;
        gateMap.set(log.gateId, curr);
      }
      return {
        title: "Gate-wise Check-in Report",
        columns: [
          { header: "Gate ID", key: "gateId", width: 26 },
          { header: "Total Scans", key: "total", width: 14 },
          { header: "Approved Check-ins", key: "approved", width: 18 },
          { header: "Duplicate Alerts", key: "duplicate", width: 18 },
          { header: "Denied / Rejected", key: "rejected", width: 18 },
        ],
        rows: Array.from(gateMap.entries()).map(([gateId, s]) => ({
          gateId,
          total: s.total,
          approved: s.approved,
          duplicate: s.duplicate,
          rejected: s.rejected,
        })),
      };
    }
  }
}

export async function exportReportToExcel(dataset: ReportDataset): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Enterprenex Solutions Pvt. Ltd.";
  const sheet = workbook.addWorksheet(dataset.title.slice(0, 31));

  sheet.columns = dataset.columns.map((c) => ({
    header: c.header,
    key: c.key,
    width: c.width ?? 18,
  }));

  sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  sheet.getRow(1).fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF0F172A" },
  };

  for (const row of dataset.rows) {
    sheet.addRow(row);
  }

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

export function exportReportToCsv(dataset: ReportDataset): Buffer {
  const escapeCsv = (val: string | number) => {
    const str = String(val ?? "");
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const headerLine = dataset.columns.map((c) => escapeCsv(c.header)).join(",");
  const dataLines = dataset.rows.map((row) =>
    dataset.columns.map((c) => escapeCsv(row[c.key] ?? "")).join(",")
  );
  return Buffer.from([headerLine, ...dataLines].join("\r\n"), "utf8");
}

export async function exportReportToPdf(dataset: ReportDataset): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", layout: "landscape", margin: 28 });
    const chunks: Buffer[] = [];
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    doc.fontSize(15).font("Times-Bold").fillColor("#0F172A").text(dataset.title);
    doc
      .fontSize(9)
      .font("Times-Roman")
      .fillColor("#64748B")
      .text(`Generated: ${new Date().toISOString()}  |  Total Rows: ${dataset.rows.length}`);
    doc.moveDown(0.8);

    const colCount = Math.min(dataset.columns.length, 8);
    const activeCols = dataset.columns.slice(0, colCount);
    const usableWidth = doc.page.width - 56;
    const colWidth = usableWidth / colCount;

    const drawHeader = (y: number) => {
      doc.save();
      doc.rect(28, y, usableWidth, 20).fill("#0F172A");
      activeCols.forEach((col, idx) => {
        doc
          .fillColor("#FFFFFF")
          .fontSize(7.5)
          .font("Times-Bold")
          .text(col.header, 32 + idx * colWidth, y + 6, { width: colWidth - 6, ellipsis: true });
      });
      doc.restore();
    };

    let y = doc.y;
    drawHeader(y);
    y += 22;

    for (let i = 0; i < dataset.rows.length; i++) {
      if (y > doc.page.height - 45) {
        doc.addPage({ size: "A4", layout: "landscape", margin: 28 });
        y = 32;
        drawHeader(y);
        y += 22;
      }
      const row = dataset.rows[i];
      if (i % 2 === 1) {
        doc.save();
        doc.rect(28, y, usableWidth, 18).fill("#F8FAFC");
        doc.restore();
      }
      activeCols.forEach((col, idx) => {
        doc
          .fillColor("#1E293B")
          .fontSize(7.5)
          .font("Times-Roman")
          .text(String(row[col.key] ?? "-"), 32 + idx * colWidth, y + 5, {
            width: colWidth - 6,
            ellipsis: true,
          });
      });
      y += 18;
    }

    doc.end();
  });
}
