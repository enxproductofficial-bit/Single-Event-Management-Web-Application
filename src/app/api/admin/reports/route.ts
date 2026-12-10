import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import {
  buildReportDataset,
  exportReportToCsv,
  exportReportToExcel,
  exportReportToPdf,
  type ReportType,
} from "@/lib/reports";

const VALID_TYPES = new Set<ReportType>([
  "student-database",
  "category-registrations",
  "payment-transactions",
  "revenue",
  "successful-payments",
  "failed-payments",
  "pass-generation",
  "entry-verification",
  "gate-check-ins",
]);

export async function GET(req: NextRequest) {
  try {
    const auth = await requireRole(req, ["SUPER_ADMIN"]);
    if ("error" in auth) return auth.error;

    const type = (req.nextUrl.searchParams.get("type") || "student-database") as ReportType;
    const format = (req.nextUrl.searchParams.get("format") || "json").toLowerCase();

    if (!VALID_TYPES.has(type)) {
      return NextResponse.json({ error: "Unsupported report type" }, { status: 400 });
    }

    const dataset = await buildReportDataset(type);

    if (format === "json") {
      return NextResponse.json({ report: dataset });
    }

    const fileBase = `${type}-${new Date().toISOString().slice(0, 10)}`;

    if (format === "xlsx") {
      const buf = await exportReportToExcel(dataset);
      return new Response(new Uint8Array(buf), {
        status: 200,
        headers: {
          "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="${fileBase}.xlsx"`,
        },
      });
    }

    if (format === "csv") {
      const buf = exportReportToCsv(dataset);
      return new Response(new Uint8Array(buf), {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="${fileBase}.csv"`,
        },
      });
    }

    if (format === "pdf") {
      const buf = await exportReportToPdf(dataset);
      return new Response(new Uint8Array(buf), {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="${fileBase}.pdf"`,
        },
      });
    }

    return NextResponse.json({ error: "Unsupported export format (use json, xlsx, csv, pdf)" }, { status: 400 });
  } catch (err) {
    console.error("[api/admin/reports] Error:", err);
    return NextResponse.json({ error: "Failed to generate report" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  // Optional summary metadata check for audit logs
  const auth = await requireRole(req, ["SUPER_ADMIN"]);
  if ("error" in auth) return auth.error;
  const counts = await prisma.registration.count();
  return NextResponse.json({ ok: true, registrationCount: counts });
}
