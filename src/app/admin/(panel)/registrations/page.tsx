"use client";

import { useCallback, useEffect, useState } from "react";
import { Search, Eye, CheckCircle2, Ban, X } from "lucide-react";
import { ConfirmDialog, StatusBadge, ToastBanner } from "@/components/admin/AdminUi";

interface RegRecord {
  id: string;
  registrationCode: string;
  status: string;
  feeSnapshot: number;
  createdAt: string;
  student: {
    fullName: string;
    email: string;
    mobileNumber: string;
    photoUrl: string;
    collegeName: string;
    department: string;
    academicYear: string;
    className: string;
    division: string | null;
    rollNumber: string;
  };
  category: { id: string; name: string };
  latestPayment: { status: string; amount: number } | null;
  activePass: { id: string; passCode: string; status: string; entryStatus: string } | null;
}

export default function AdminRegistrationsPage() {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [rows, setRows] = useState<RegRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState<RegRecord | null>(null);
  const [cancelTarget, setCancelTarget] = useState<RegRecord | null>(null);
  const [toast, setToast] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  const loadRows = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        pageSize: "50",
        ...(search ? { search } : {}),
        ...(statusFilter ? { paymentStatus: statusFilter } : {}),
      });
      const res = await fetch(`/api/admin/students?${qs.toString()}`);
      if (res.ok) {
        const d = await res.json();
        setRows(d.items);
      }
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadRows();
    }, 0);
    return () => clearTimeout(t);
  }, [loadRows]);

  async function handleConfirm(regId: string) {
    const res = await fetch(`/api/registrations/${regId}/confirm`, { method: "POST" });
    if (!res.ok) {
      setToast({ type: "err", msg: "Unable to confirm registration" });
      return;
    }
    setToast({ type: "ok", msg: "Registration confirmed." });
    await loadRows();
  }

  async function handleCancel() {
    if (!cancelTarget) return;
    const res = await fetch(`/api/admin/students/${cancelTarget.id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "CANCEL" }),
    });
    setCancelTarget(null);
    if (!res.ok) {
      setToast({ type: "err", msg: "Failed to cancel registration" });
      return;
    }
    setToast({ type: "ok", msg: "Registration cancelled." });
    setDetail(null);
    await loadRows();
  }

  return (
    <div className="space-y-5">
      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="relative min-w-[240px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by Registration ID (FR26-...), student name, or email..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs focus:border-blue-600 focus:bg-white focus:outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
        >
          <option value="">All Payment States</option>
          <option value="SUCCESSFUL">Paid</option>
          <option value="PENDING">Pending</option>
          <option value="FAILED">Failed</option>
          <option value="REFUNDED">Refunded</option>
        </select>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Registration ID</th>
                <th className="px-4 py-3 font-semibold">Personal & Academic</th>
                <th className="px-4 py-3 font-semibold">Category</th>
                <th className="px-4 py-3 font-semibold">Reg Status</th>
                <th className="px-4 py-3 font-semibold">Payment Status</th>
                <th className="px-4 py-3 font-semibold">Pass Status</th>
                <th className="px-4 py-3 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                    Loading registrations...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                    No registrations found.
                  </td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono font-bold text-blue-700">{r.registrationCode}</td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{r.student.fullName}</p>
                      <p className="text-[11px] text-slate-500">
                        {r.student.collegeName} • {r.student.department} ({r.student.className})
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      {r.category.name} <span className="text-slate-400">(₹{r.feeSnapshot})</span>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={r.status} />
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={r.latestPayment?.status ?? "UNPAID"} />
                    </td>
                    <td className="px-4 py-3">
                      {r.activePass ? (
                        <StatusBadge status={r.activePass.status} />
                      ) : (
                        <span className="text-slate-400">Not Generated</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right space-x-1.5">
                      <button
                        type="button"
                        onClick={() => setDetail(r)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        <Eye className="h-3.5 w-3.5 text-blue-600" /> Inspect
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {detail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-[#0B192C]">
                Registration Details — {detail.registrationCode}
              </h3>
              <button type="button" onClick={() => setDetail(null)}>
                <X className="h-4 w-4 text-slate-400" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-xs">
              <div className="rounded-xl bg-slate-50 p-3.5">
                <p className="font-bold text-slate-900">Personal Information</p>
                <p className="mt-1 text-slate-600">
                  {detail.student.fullName} • {detail.student.email} • {detail.student.mobileNumber}
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3.5">
                <p className="font-bold text-slate-900">Academic Information</p>
                <p className="mt-1 text-slate-600">
                  {detail.student.collegeName} • {detail.student.department} • {detail.student.className} (
                  {detail.student.academicYear}) • Roll: {detail.student.rollNumber}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <StatusBadge status={detail.status} />
                <StatusBadge status={detail.latestPayment?.status ?? "UNPAID"} />
                <StatusBadge status={detail.activePass?.status ?? "NO_PASS"} />
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              {detail.status === "DRAFT" && (
                <button
                  type="button"
                  onClick={() => void handleConfirm(detail.id)}
                  className="inline-flex items-center gap-1 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" /> Confirm
                </button>
              )}
              {detail.status !== "CANCELLED" && (
                <button
                  type="button"
                  onClick={() => setCancelTarget(detail)}
                  className="inline-flex items-center gap-1 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white"
                >
                  <Ban className="h-3.5 w-3.5" /> Cancel Registration
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="Cancel Registration?"
        message={`Cancel ${cancelTarget?.registrationCode ?? ""} and revoke its active QR pass?`}
        confirmLabel="Confirm Cancellation"
        onConfirm={() => void handleCancel()}
        onCancel={() => setCancelTarget(null)}
      />
    </div>
  );
}
