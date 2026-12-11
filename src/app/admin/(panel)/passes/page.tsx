"use client";

import { useCallback, useEffect, useState } from "react";
import { Search, Download, RefreshCw, QrCode, Ban, X } from "lucide-react";
import { ConfirmDialog, StatusBadge, ToastBanner } from "@/components/admin/AdminUi";

interface PassRow {
  id: string;
  passCode: string;
  registrationId: string;
  status: string;
  entryStatus: string;
  version: number;
  generatedAt: string;
  payment: { status: string; internalPaymentId: string } | null;
  registration: {
    registrationCode: string;
    status?: string;
    student: { fullName: string; email: string; mobileNumber: string; photoUrl: string };
    category: { name: string };
  };
}

export default function AdminPassesPage() {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [passes, setPasses] = useState<PassRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [qrPreview, setQrPreview] = useState<{ passCode: string; studentName: string; qrDataUrl: string | null } | null>(null);
  const [cancelTarget, setCancelTarget] = useState<PassRow | null>(null);
  const [toast, setToast] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  const loadPasses = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        ...(search ? { search } : {}),
        ...(statusFilter ? { status: statusFilter } : {}),
      });
      const res = await fetch(`/api/admin/passes?${qs.toString()}`);
      if (res.ok) {
        const d = await res.json();
        setPasses(d.passes);
      }
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadPasses();
    }, 0);
    return () => clearTimeout(t);
  }, [loadPasses]);

  async function openQrPreview(pass: PassRow) {
    const res = await fetch(`/api/passes/${pass.id}`);
    const d = await res.json();
    if (!res.ok) {
      setToast({ type: "err", msg: d.error || "Unable to load QR preview" });
      return;
    }
    setQrPreview({
      passCode: pass.passCode,
      studentName: pass.registration.student.fullName,
      qrDataUrl: d.pass.qrDataUrl,
    });
  }

  async function handleRegenerate(passId: string) {
    const res = await fetch(`/api/passes/${passId}/regenerate`, { method: "POST" });
    const d = await res.json();
    if (!res.ok) {
      setToast({ type: "err", msg: d.error || "Regeneration failed" });
      return;
    }
    setToast({ type: "ok", msg: `Regenerated pass: ${d.pass.passCode}` });
    await loadPasses();
  }

  async function handleRestorePaidPass(registrationId: string) {
    const res = await fetch(`/api/admin/students/${registrationId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "RESTORE_PAID" }),
    });
    const d = await res.json();
    if (!res.ok) {
      setToast({ type: "err", msg: d.error || "Failed to restore pass" });
      return;
    }
    setToast({ type: "ok", msg: `Restored paid pass: ${d.passCode}` });
    await loadPasses();
  }

  async function handleCancelPass() {
    if (!cancelTarget) return;
    const res = await fetch("/api/admin/passes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "CANCEL", passId: cancelTarget.id }),
    });
    setCancelTarget(null);
    if (!res.ok) {
      setToast({ type: "err", msg: "Failed to cancel pass" });
      return;
    }
    setToast({ type: "ok", msg: `Pass ${cancelTarget.passCode} cancelled & QR revoked.` });
    await loadPasses();
  }

  async function handleBulkDownload() {
    const res = await fetch("/api/admin/passes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "BULK_ZIP" }),
    });
    if (!res.ok) {
      setToast({ type: "err", msg: "Bulk ZIP download failed" });
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `active-passes-${new Date().toISOString().slice(0, 10)}.zip`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-5">
      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-1 flex-wrap gap-2.5">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Pass ID, Registration ID, or Student Name..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs focus:border-blue-600 focus:bg-white focus:outline-none"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
          >
            <option value="">All Pass Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="CANCELLED">Cancelled</option>
            <option value="REFUNDED">Refunded</option>
            <option value="SUPERSEDED">Superseded</option>
          </select>
        </div>

        <button
          type="button"
          onClick={() => void handleBulkDownload()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
        >
          <Download className="h-3.5 w-3.5" /> Bulk Download (.zip)
        </button>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Student</th>
                <th className="px-4 py-3 font-semibold">Pass ID</th>
                <th className="px-4 py-3 font-semibold">Payment Status</th>
                <th className="px-4 py-3 font-semibold">Pass Status</th>
                <th className="px-4 py-3 font-semibold">Entry Status</th>
                <th className="px-4 py-3 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                    Loading digital passes...
                  </td>
                </tr>
              ) : passes.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                    No digital passes generated yet.
                  </td>
                </tr>
              ) : (
                passes.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={p.registration.student.photoUrl}
                          alt={p.registration.student.fullName}
                          className="h-9 w-9 rounded-xl border border-slate-200 object-cover"
                        />
                        <div>
                          <p className="font-semibold text-slate-900">{p.registration.student.fullName}</p>
                          <p className="text-[11px] text-slate-500">
                            {p.registration.registrationCode} • {p.registration.category.name}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono font-bold text-blue-700">
                      {p.passCode} <span className="text-[10px] text-slate-400">(v{p.version})</span>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={p.payment?.status ?? "UNPAID"} />
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={p.status} />
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={p.entryStatus} />
                    </td>
                    <td className="px-4 py-3 text-right space-x-1.5">
                      {p.status === "ACTIVE" ? (
                        <>
                          <button
                            type="button"
                            onClick={() => void openQrPreview(p)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-100"
                          >
                            <QrCode className="h-3.5 w-3.5 text-blue-600" /> QR
                          </button>
                          <a
                            href={`/api/passes/${p.id}/download`}
                            className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1 font-semibold text-blue-700 hover:bg-blue-100"
                          >
                            <Download className="h-3.5 w-3.5" /> PDF
                          </a>
                          <button
                            type="button"
                            onClick={() => void handleRegenerate(p.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2.5 py-1 font-semibold text-amber-800 hover:bg-amber-100"
                          >
                            <RefreshCw className="h-3 w-3" /> Regenerate
                          </button>
                          <button
                            type="button"
                            onClick={() => setCancelTarget(p)}
                            className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2.5 py-1 font-semibold text-rose-700 hover:bg-rose-100"
                          >
                            <Ban className="h-3 w-3" /> Cancel
                          </button>
                        </>
                      ) : p.status === "CANCELLED" &&
                        p.payment?.status === "SUCCESSFUL" &&
                        !passes.some((other) => other.registrationId === p.registrationId && other.status === "ACTIVE") ? (
                        <button
                          type="button"
                          onClick={() => void handleRestorePaidPass(p.registrationId)}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1 font-semibold text-white hover:bg-emerald-700"
                        >
                          <RefreshCw className="h-3 w-3" /> Restore &amp; Re-issue
                        </button>
                      ) : null}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* QR Code Preview Modal */}
      {qrPreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-[#0B192C]">{qrPreview.passCode}</h3>
              <button type="button" onClick={() => setQrPreview(null)}>
                <X className="h-4 w-4 text-slate-400" />
              </button>
            </div>
            <p className="mt-3 text-xs font-semibold text-slate-700">{qrPreview.studentName}</p>
            {qrPreview.qrDataUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={qrPreview.qrDataUrl}
                alt={qrPreview.passCode}
                className="mx-auto mt-4 h-52 w-52 rounded-xl border border-slate-200 p-2"
              />
            ) : (
              <p className="py-10 text-xs text-rose-600">QR preview unavailable</p>
            )}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="Cancel Pass?"
        message={`Cancel pass ${cancelTarget?.passCode ?? ""}? Its QR token will be immediately rejected at all event gates.`}
        confirmLabel="Cancel Pass"
        onConfirm={() => void handleCancelPass()}
        onCancel={() => setCancelTarget(null)}
      />
    </div>
  );
}
