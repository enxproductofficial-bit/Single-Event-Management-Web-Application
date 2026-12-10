"use client";

import { CheckCircle2, XCircle, AlertTriangle, X } from "lucide-react";

const STATUS_CLASSES: Record<string, string> = {
  PAID: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  SUCCESSFUL: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  ACTIVE: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  APPROVED: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  ENTRY_ELIGIBLE: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  CHECKED_IN: "bg-blue-50 text-blue-700 ring-blue-200",
  SENT: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  CONFIRMED: "bg-blue-50 text-blue-700 ring-blue-200",
  CREATED: "bg-slate-100 text-slate-700 ring-slate-200",
  PENDING: "bg-amber-50 text-amber-700 ring-amber-200",
  PAYMENT_PENDING: "bg-amber-50 text-amber-700 ring-amber-200",
  UNPAID: "bg-slate-100 text-slate-600 ring-slate-200",
  NOT_CHECKED_IN: "bg-slate-100 text-slate-600 ring-slate-200",
  PARTIALLY_REFUNDED: "bg-amber-50 text-amber-700 ring-amber-200",
  SKIPPED: "bg-amber-50 text-amber-700 ring-amber-200",
  FAILED: "bg-rose-50 text-rose-700 ring-rose-200",
  CANCELLED: "bg-rose-50 text-rose-700 ring-rose-200",
  CANCELLED_PASS: "bg-rose-50 text-rose-700 ring-rose-200",
  REFUNDED: "bg-rose-50 text-rose-700 ring-rose-200",
  REFUNDED_PASS: "bg-rose-50 text-rose-700 ring-rose-200",
  DUPLICATE_ENTRY: "bg-rose-50 text-rose-700 ring-rose-200",
  INVALID_QR: "bg-rose-50 text-rose-700 ring-rose-200",
  REJECTED: "bg-rose-50 text-rose-700 ring-rose-200",
  SUPERSEDED: "bg-slate-100 text-slate-500 ring-slate-200",
};

export function StatusBadge({ status }: { status: string }) {
  const cls = STATUS_CLASSES[status] ?? "bg-slate-100 text-slate-700 ring-slate-200";
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${cls}`}
    >
      {status.replace(/_/g, " ")}
    </span>
  );
}

export function ToastBanner({
  toast,
  onDismiss,
}: {
  toast: { type: "ok" | "err"; msg: string } | null;
  onDismiss?: () => void;
}) {
  if (!toast) return null;
  return (
    <div
      role="status"
      className={`mb-5 flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-medium shadow-xs ${
        toast.type === "ok"
          ? "border-emerald-200 bg-emerald-50 text-emerald-800"
          : "border-rose-200 bg-rose-50 text-rose-800"
      }`}
    >
      <div className="flex items-center gap-2">
        {toast.type === "ok" ? (
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
        ) : (
          <XCircle className="h-4 w-4 shrink-0 text-rose-600" />
        )}
        <span>{toast.msg}</span>
      </div>
      {onDismiss && (
        <button type="button" onClick={onDismiss} className="rounded p-0.5 hover:bg-black/5">
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "Confirm",
  danger = true,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
        <div className="flex items-start gap-3">
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
              danger ? "bg-rose-50 text-rose-600" : "bg-blue-50 text-blue-600"
            }`}
          >
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-[#0B192C]">{title}</h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">{message}</p>
          </div>
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`rounded-xl px-4 py-2 text-xs font-semibold text-white shadow-xs ${
              danger ? "bg-rose-600 hover:bg-rose-700" : "bg-blue-600 hover:bg-blue-700"
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
