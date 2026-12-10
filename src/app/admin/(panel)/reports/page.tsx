"use client";

import { useState } from "react";
import { Download, Eye, FileSpreadsheet, FileText } from "lucide-react";

const REPORTS = [
  { id: "student-database", label: "Complete Student Database", desc: "All student personal, academic, category & status details" },
  { id: "category-registrations", label: "Category-wise Registration Report", desc: "Registrations, capacities, remaining slots & revenue per tier" },
  { id: "revenue", label: "Revenue & Reconciliation Report", desc: "Gross collections, refunds & net revenue by category" },
  { id: "payment-transactions", label: "Payment Transaction Report", desc: "Full Razorpay order/payment IDs & settlement states" },
  { id: "successful-payments", label: "Successful Payment Report", desc: "Verified captured transactions" },
  { id: "failed-payments", label: "Failed Payment Report", desc: "Declined or failed payment attempts" },
  { id: "pass-generation", label: "Pass Generation Report", desc: "Issued pass IDs, versions, statuses & entry states" },
  { id: "entry-verification", label: "Entry Verification Report", desc: "Detailed gate verification & staff scan logs" },
  { id: "gate-check-ins", label: "Gate-wise & Staff Check-in Report", desc: "Approved, duplicate & denied scan counts per gate" },
];

interface ReportPreview {
  title: string;
  columns: { header: string; key: string }[];
  rows: Record<string, string | number>[];
}

export default function AdminReportsPage() {
  const [preview, setPreview] = useState<ReportPreview | null>(null);
  const [loadingId, setLoadingId] = useState<string | null>(null);

  async function handlePreview(reportId: string) {
    setLoadingId(reportId);
    try {
      const res = await fetch(`/api/admin/reports?type=${reportId}&format=json`);
      if (res.ok) {
        const d = await res.json();
        setPreview(d.report);
      }
    } finally {
      setLoadingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {REPORTS.map((r) => (
          <div
            key={r.id}
            className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
          >
            <div>
              <h3 className="text-sm font-bold text-[#0B192C]">{r.label}</h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">{r.desc}</p>
            </div>

            <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => void handlePreview(r.id)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Eye className="h-3.5 w-3.5 text-blue-600" />
                {loadingId === r.id ? "Loading..." : "Preview"}
              </button>
              <a
                href={`/api/admin/reports?type=${r.id}&format=xlsx`}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" /> Excel
              </a>
              <a
                href={`/api/admin/reports?type=${r.id}&format=csv`}
                className="inline-flex items-center gap-1 rounded-lg bg-[#0B192C] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <Download className="h-3.5 w-3.5" /> CSV
              </a>
              <a
                href={`/api/admin/reports?type=${r.id}&format=pdf`}
                className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <FileText className="h-3.5 w-3.5" /> PDF
              </a>
            </div>
          </div>
        ))}
      </div>

      {preview && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
            <div>
              <h3 className="text-sm font-bold text-[#0B192C]">{preview.title}</h3>
              <p className="text-xs text-slate-500">{preview.rows.length} rows</p>
            </div>
            <button
              type="button"
              onClick={() => setPreview(null)}
              className="text-xs font-semibold text-slate-500 hover:text-slate-900"
            >
              Close Preview
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <tr>
                  {preview.columns.map((c) => (
                    <th key={c.key} className="px-4 py-2.5 font-semibold whitespace-nowrap">
                      {c.header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {preview.rows.length === 0 ? (
                  <tr>
                    <td colSpan={preview.columns.length} className="px-4 py-8 text-center text-slate-400">
                      Report contains 0 records.
                    </td>
                  </tr>
                ) : (
                  preview.rows.slice(0, 50).map((row, idx) => (
                    <tr key={idx}>
                      {preview.columns.map((c) => (
                        <td key={c.key} className="px-4 py-2.5 whitespace-nowrap">
                          {String(row[c.key] ?? "-")}
                        </td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
