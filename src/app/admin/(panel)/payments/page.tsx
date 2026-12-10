"use client";

import { useCallback, useEffect, useState } from "react";
import { Search, RotateCcw, Download, RefreshCw } from "lucide-react";
import { ConfirmDialog, StatusBadge, ToastBanner } from "@/components/admin/AdminUi";

interface PaymentRow {
  id: string;
  internalPaymentId: string;
  razorpayOrderId: string | null;
  razorpayPaymentId: string | null;
  amount: number;
  refundAmount: number;
  method: string | null;
  status: string;
  failureReason?: string | null;
  webhookVerified: boolean;
  paidAt: string | null;
  createdAt: string;
  registration: {
    registrationCode: string;
    student: { fullName: string; email: string; mobileNumber: string };
    category: { name: string };
  };
}

interface PaymentKpis {
  totalRevenue: number;
  successfulPayments: number;
  pendingPayments: number;
  failedPayments: number;
  totalRefunded: number;
}

export default function AdminPaymentsPage() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [kpis, setKpis] = useState<PaymentKpis | null>(null);
  const [loading, setLoading] = useState(true);
  const [refundTarget, setRefundTarget] = useState<PaymentRow | null>(null);
  const [toast, setToast] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        pageSize: "50",
        ...(search ? { search } : {}),
        ...(status ? { status } : {}),
      });
      const [payRes, dashRes] = await Promise.all([
        fetch(`/api/admin/payments?${qs.toString()}`),
        fetch("/api/admin/dashboard"),
      ]);
      if (payRes.ok) {
        const d = await payRes.json();
        setPayments(d.items);
      }
      if (dashRes.ok) {
        const dash = await dashRes.json();
        setKpis(dash.kpis);
      }
    } finally {
      setLoading(false);
    }
  }, [search, status]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadData();
    }, 0);
    return () => clearTimeout(t);
  }, [loadData]);

  async function handleConfirmRefund() {
    if (!refundTarget) return;
    const res = await fetch(`/api/admin/payments/${refundTarget.id}/refund`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: "Admin initiated refund" }),
    });
    const d = await res.json();
    setRefundTarget(null);
    if (!res.ok) {
      setToast({ type: "err", msg: d.error || "Refund failed" });
      return;
    }
    setToast({
      type: "ok",
      msg: `Refund ${d.refundId} processed (${d.status}). Active pass revoked.`,
    });
    await loadData();
  }

  async function handleSyncRazorpay(paymentId: string) {
    const res = await fetch("/api/payments/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ paymentId }),
    });
    const d = await res.json();
    if (!res.ok) {
      setToast({ type: "err", msg: d.error || "Failed to sync payment with Razorpay" });
      return;
    }
    if (d.status === "SUCCESSFUL") {
      setToast({ type: "ok", msg: `Payment captured! Digital Pass ${d.passCode} issued.` });
    } else if (d.status === "FAILED") {
      setToast({ type: "err", msg: `Razorpay blocked/failed: ${d.failureReason}` });
    } else {
      setToast({ type: "ok", msg: d.message || `Payment status: ${d.status}` });
    }
    await loadData();
  }

  const refundedCount = payments.filter(
    (p) => p.status === "REFUNDED" || p.status === "PARTIALLY_REFUNDED"
  ).length;

  return (
    <div className="space-y-5">
      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />

      {/* Financial Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {[
          ["Total Net Revenue", `₹${(kpis?.totalRevenue ?? 0).toLocaleString("en-IN")}`, "text-blue-700"],
          ["Successful", kpis?.successfulPayments ?? 0, "text-emerald-700"],
          ["Pending", kpis?.pendingPayments ?? 0, "text-amber-700"],
          ["Failed", kpis?.failedPayments ?? 0, "text-rose-700"],
          ["Refunded", refundedCount, "text-slate-700"],
        ].map(([label, val, cls]) => (
          <div key={String(label)} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <p className="text-xs font-medium text-slate-500">{label}</p>
            <p className={`mt-1 text-2xl font-extrabold ${cls}`}>{val}</p>
          </div>
        ))}
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-1 flex-wrap gap-2.5">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search payment ID, Razorpay order/payment ID, student..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs focus:border-blue-600 focus:bg-white focus:outline-none"
            />
          </div>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
          >
            <option value="">All Statuses</option>
            <option value="SUCCESSFUL">Successful</option>
            <option value="CREATED">Created</option>
            <option value="PENDING">Pending</option>
            <option value="FAILED">Failed</option>
            <option value="REFUNDED">Refunded</option>
            <option value="PARTIALLY_REFUNDED">Partially Refunded</option>
          </select>
        </div>

        <a
          href="/api/admin/reports?type=payment-transactions&format=xlsx"
          className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
        >
          <Download className="h-3.5 w-3.5" /> Export Transactions (.xlsx)
        </a>
      </div>

      {/* Transactions Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Internal Pay ID</th>
                <th className="px-4 py-3 font-semibold">Student / Reg</th>
                <th className="px-4 py-3 font-semibold">Razorpay Order / Payment</th>
                <th className="px-4 py-3 font-semibold">Amount</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">Webhook</th>
                <th className="px-4 py-3 font-semibold">Date</th>
                <th className="px-4 py-3 text-right font-semibold">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-slate-400">
                    Loading transactions...
                  </td>
                </tr>
              ) : payments.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-slate-400">
                    No payment transactions match your criteria.
                  </td>
                </tr>
              ) : (
                payments.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono font-bold text-[#0B192C]">
                      {p.internalPaymentId}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{p.registration.student.fullName}</p>
                      <p className="text-[11px] text-slate-500">
                        {p.registration.registrationCode} • {p.registration.category.name}
                      </p>
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px]">
                      <p className="text-slate-700">{p.razorpayOrderId ?? "-"}</p>
                      <p className="text-slate-400">{p.razorpayPaymentId ?? "-"}</p>
                    </td>
                    <td className="px-4 py-3 font-bold text-[#0B192C]">
                      ₹{p.amount.toLocaleString("en-IN")}
                      {p.refundAmount > 0 && (
                        <span className="block text-[11px] font-medium text-rose-600">
                          Refunded ₹{p.refundAmount}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={p.status} />
                      {p.failureReason && (
                        <p className="mt-1 max-w-[220px] text-[10px] leading-snug text-rose-600">
                          {p.failureReason}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`text-[11px] font-semibold ${
                          p.webhookVerified ? "text-emerald-700" : "text-slate-400"
                        }`}
                      >
                        {p.webhookVerified ? "Verified" : "Pending"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-500">
                      {new Date(p.paidAt ?? p.createdAt).toLocaleString("en-IN")}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {["SUCCESSFUL", "PARTIALLY_REFUNDED"].includes(p.status) ? (
                        <button
                          type="button"
                          onClick={() => setRefundTarget(p)}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 font-semibold text-rose-700 hover:bg-rose-100"
                        >
                          <RotateCcw className="h-3 w-3" /> Refund
                        </button>
                      ) : p.razorpayOrderId && ["CREATED", "PENDING", "FAILED"].includes(p.status) ? (
                        <button
                          type="button"
                          onClick={() => void handleSyncRazorpay(p.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 font-semibold text-blue-700 hover:bg-blue-100"
                        >
                          <RefreshCw className="h-3 w-3" /> Sync Razorpay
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

      <ConfirmDialog
        open={Boolean(refundTarget)}
        title="Initiate Full Refund?"
        message={`Refund ₹${refundTarget?.amount ?? 0} for ${refundTarget?.internalPaymentId ?? ""}? This will automatically revoke the student's active pass and QR code.`}
        confirmLabel="Process Refund"
        onConfirm={() => void handleConfirmRefund()}
        onCancel={() => setRefundTarget(null)}
      />
    </div>
  );
}
