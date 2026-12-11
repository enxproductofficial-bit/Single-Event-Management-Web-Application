"use client";

import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Search,
  Download,
  Eye,
  Edit3,
  Lock,
  Unlock,
  Ban,
  X,
  Save,
  FileSpreadsheet,
  RefreshCw,
} from "lucide-react";
import { ConfirmDialog, StatusBadge, ToastBanner } from "@/components/admin/AdminUi";

interface StudentRow {
  id: string;
  registrationCode: string;
  status: string;
  feeSnapshot: number;
  profileEditUnlocked: boolean;
  createdAt: string;
  student: {
    id: string;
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
    studentIdCode: string | null;
  };
  category: { id: string; name: string };
  latestPayment: { id: string; internalPaymentId: string; status: string; amount: number } | null;
  activePass: { id: string; passCode: string; status: string; entryStatus: string } | null;
}

export default function AdminStudentsPage() {
  const searchParams = useSearchParams();
  const [search, setSearch] = useState(searchParams.get("search") || "");
  const [categoryId, setCategoryId] = useState("");
  const [department, setDepartment] = useState("");
  const [paymentStatus, setPaymentStatus] = useState("");
  const [page, setPage] = useState(1);

  const [rows, setRows] = useState<StudentRow[]>([]);
  const [total, setTotal] = useState(0);
  const [categories, setCategories] = useState<{ id: string; name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  const [selected, setSelected] = useState<StudentRow | null>(null);
  const [editMode, setEditMode] = useState(false);
  const [editForm, setEditForm] = useState({
    fullName: "",
    mobileNumber: "",
    collegeName: "",
    department: "",
    className: "",
    rollNumber: "",
  });
  const [cancelTarget, setCancelTarget] = useState<StudentRow | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        pageSize: "15",
        ...(search ? { search } : {}),
        ...(categoryId ? { categoryId } : {}),
        ...(department ? { department } : {}),
        ...(paymentStatus ? { paymentStatus } : {}),
      });
      const [stuRes, catRes] = await Promise.all([
        fetch(`/api/admin/students?${qs.toString()}`),
        fetch("/api/admin/categories"),
      ]);
      if (stuRes.ok) {
        const d = await stuRes.json();
        setRows(d.items);
        setTotal(d.total);
      }
      if (catRes.ok) {
        const c = await catRes.json();
        setCategories(c.categories);
      }
    } finally {
      setLoading(false);
    }
  }, [categoryId, department, page, paymentStatus, search]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadData();
    }, 0);
    return () => clearTimeout(t);
  }, [loadData]);

  function openStudentModal(row: StudentRow) {
    setSelected(row);
    setEditMode(false);
    setEditForm({
      fullName: row.student.fullName,
      mobileNumber: row.student.mobileNumber,
      collegeName: row.student.collegeName,
      department: row.student.department,
      className: row.student.className,
      rollNumber: row.student.rollNumber,
    });
  }

  async function handleSaveEdit() {
    if (!selected) return;
    const res = await fetch(`/api/registrations/${selected.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(editForm),
    });
    const d = await res.json();
    if (!res.ok) {
      setToast({ type: "err", msg: d.error || "Failed to update student profile" });
      return;
    }
    setToast({
      type: "ok",
      msg: "Student details updated. Paid passes are automatically regenerated.",
    });
    setSelected(null);
    await loadData();
  }

  async function handleToggleUnlock(row: StudentRow) {
    const res = await fetch(`/api/admin/students/${row.id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "TOGGLE_EDIT_UNLOCK",
        unlocked: !row.profileEditUnlocked,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      setToast({ type: "err", msg: d.error || "Failed to change edit lock" });
      return;
    }
    setToast({
      type: "ok",
      msg: d.profileEditUnlocked ? "Post-payment edit unlocked." : "Profile locked.",
    });
    setSelected(null);
    await loadData();
  }

  async function handleConfirmCancel() {
    if (!cancelTarget) return;
    const res = await fetch(`/api/admin/students/${cancelTarget.id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "CANCEL" }),
    });
    const d = await res.json();
    setCancelTarget(null);
    if (!res.ok) {
      setToast({ type: "err", msg: d.error || "Cancellation failed" });
      return;
    }
    setToast({ type: "ok", msg: `Registration ${cancelTarget.registrationCode} cancelled & pass revoked.` });
    setSelected(null);
    await loadData();
  }

  async function handleSyncPayment(row: StudentRow) {
    const res = await fetch("/api/payments/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ registrationId: row.id }),
    });
    const d = await res.json();
    if (!res.ok) {
      setToast({ type: "err", msg: d.error || "Razorpay sync failed" });
      return;
    }
    if (d.status === "SUCCESSFUL") {
      setToast({ type: "ok", msg: `Payment verified on Razorpay! Digital Pass ${d.passCode} is active.` });
    } else if (d.status === "FAILED") {
      setToast({ type: "err", msg: `Razorpay payment failed: ${d.failureReason}` });
    } else {
      setToast({ type: "ok", msg: d.message || `Current status: ${d.status}` });
    }
    setSelected(null);
    await loadData();
  }

  async function handleRestorePaid(row: StudentRow) {
    const res = await fetch(`/api/admin/students/${row.id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "RESTORE_PAID" }),
    });
    const d = await res.json();
    if (!res.ok) {
      setToast({ type: "err", msg: d.error || "Failed to restore registration" });
      return;
    }
    setToast({
      type: "ok",
      msg: `Restored ${row.registrationCode} to PAID and activated pass ${d.passCode}.`,
    });
    setSelected(null);
    await loadData();
  }

  return (
    <div className="space-y-5">
      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />

      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-1 flex-wrap gap-2.5">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search student name, mobile, email, or FR26 ID..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs focus:border-blue-600 focus:bg-white focus:outline-none"
            />
          </div>
          <select
            value={categoryId}
            onChange={(e) => {
              setCategoryId(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <input
            value={department}
            onChange={(e) => {
              setDepartment(e.target.value);
              setPage(1);
            }}
            placeholder="Department filter..."
            className="w-40 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
          />
          <select
            value={paymentStatus}
            onChange={(e) => {
              setPaymentStatus(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
          >
            <option value="">All Payment Status</option>
            <option value="SUCCESSFUL">Successful</option>
            <option value="CREATED">Created</option>
            <option value="PENDING">Pending</option>
            <option value="FAILED">Failed</option>
            <option value="REFUNDED">Refunded</option>
          </select>
        </div>

        <div className="flex gap-2">
          <a
            href="/api/admin/reports?type=student-database&format=xlsx"
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" /> Export Excel
          </a>
          <a
            href="/api/admin/reports?type=student-database&format=csv"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" /> CSV
          </a>
        </div>
      </div>

      {/* Students Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Student</th>
                <th className="px-4 py-3 font-semibold">Registration ID</th>
                <th className="px-4 py-3 font-semibold">Academic Info</th>
                <th className="px-4 py-3 font-semibold">Category</th>
                <th className="px-4 py-3 font-semibold">Payment</th>
                <th className="px-4 py-3 font-semibold">Pass</th>
                <th className="px-4 py-3 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                    Loading student records...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                    No students found matching your filters.
                  </td>
                </tr>
              ) : (
                rows.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={row.student.photoUrl}
                          alt={row.student.fullName}
                          className="h-9 w-9 rounded-xl border border-slate-200 object-cover"
                        />
                        <div>
                          <p className="font-semibold text-slate-900">{row.student.fullName}</p>
                          <p className="text-[11px] text-slate-500">{row.student.mobileNumber}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono font-bold text-blue-700">{row.registrationCode}</td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-800">{row.student.collegeName}</p>
                      <p className="text-[11px] text-slate-500">
                        {row.student.department} • {row.student.className}
                      </p>
                    </td>
                    <td className="px-4 py-3 font-medium">
                      {row.category.name}{" "}
                      <span className="text-slate-400">(₹{row.feeSnapshot})</span>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge
                        status={row.latestPayment?.status ?? (row.status === "PAID" ? "SUCCESSFUL" : "UNPAID")}
                      />
                    </td>
                    <td className="px-4 py-3 font-mono">{row.activePass?.passCode ?? "-"}</td>
                    <td className="px-4 py-3 text-right space-x-1.5">
                      <button
                        type="button"
                        onClick={() => openStudentModal(row)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        <Eye className="h-3.5 w-3.5 text-blue-600" /> Profile
                      </button>
                      {row.activePass?.status === "ACTIVE" && (
                        <a
                          href={`/api/passes/${row.activePass.id}/download`}
                          className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1 font-semibold text-blue-700 hover:bg-blue-100"
                        >
                          <Download className="h-3.5 w-3.5" /> PDF
                        </a>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
          <span>Total Students: {total}</span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="rounded-lg border border-slate-200 px-3 py-1 disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page * 15 >= total}
              onClick={() => setPage((p) => p + 1)}
              className="rounded-lg border border-slate-200 px-3 py-1 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* Student Profile & Authorized Edit Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-[#0B192C]">
                  Student Profile — {selected.registrationCode}
                </h3>
                <p className="text-xs text-slate-500">{selected.student.email}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5 flex flex-col gap-5 sm:flex-row">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={selected.student.photoUrl}
                alt={selected.student.fullName}
                className="h-32 w-28 shrink-0 rounded-xl border border-slate-200 object-cover"
              />
              <div className="flex-1 space-y-3 text-xs">
                {editMode ? (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="font-semibold text-slate-700">Full Name</label>
                      <input
                        value={editForm.fullName}
                        onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })}
                        className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="font-semibold text-slate-700">Mobile Number</label>
                      <input
                        value={editForm.mobileNumber}
                        onChange={(e) => setEditForm({ ...editForm, mobileNumber: e.target.value })}
                        className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="font-semibold text-slate-700">College Name</label>
                      <input
                        value={editForm.collegeName}
                        onChange={(e) => setEditForm({ ...editForm, collegeName: e.target.value })}
                        className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="font-semibold text-slate-700">Department</label>
                      <input
                        value={editForm.department}
                        onChange={(e) => setEditForm({ ...editForm, department: e.target.value })}
                        className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="font-semibold text-slate-700">Class / Roll</label>
                      <div className="mt-1 flex gap-2">
                        <input
                          value={editForm.className}
                          onChange={(e) => setEditForm({ ...editForm, className: e.target.value })}
                          className="w-1/2 rounded-xl border border-slate-300 px-2.5 py-2 text-xs"
                        />
                        <input
                          value={editForm.rollNumber}
                          onChange={(e) => setEditForm({ ...editForm, rollNumber: e.target.value })}
                          className="w-1/2 rounded-xl border border-slate-300 px-2.5 py-2 text-xs"
                        />
                      </div>
                    </div>
                  </div>
                ) : (
                  <dl className="grid grid-cols-2 gap-3">
                    <div>
                      <dt className="text-slate-400">Full Name</dt>
                      <dd className="font-bold text-slate-900">{selected.student.fullName}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-400">Mobile</dt>
                      <dd className="font-semibold text-slate-800">{selected.student.mobileNumber}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-400">College</dt>
                      <dd className="font-semibold text-slate-800">{selected.student.collegeName}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-400">Department</dt>
                      <dd className="font-semibold text-slate-800">{selected.student.department}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-400">Class & Year</dt>
                      <dd className="font-semibold text-slate-800">
                        {selected.student.className} ({selected.student.academicYear})
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-400">Roll Number</dt>
                      <dd className="font-semibold text-slate-800">{selected.student.rollNumber}</dd>
                    </div>
                  </dl>
                )}
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
              <div className="flex flex-wrap gap-2">
                {editMode ? (
                  <button
                    type="button"
                    onClick={() => void handleSaveEdit()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    <Save className="h-3.5 w-3.5" /> Save Changes
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setEditMode(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Edit3 className="h-3.5 w-3.5" /> Edit Authorized Details
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => void handleToggleUnlock(selected)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {selected.profileEditUnlocked ? (
                    <>
                      <Lock className="h-3.5 w-3.5" /> Lock Student Edit
                    </>
                  ) : (
                    <>
                      <Unlock className="h-3.5 w-3.5" /> Unlock Student Edit
                    </>
                  )}
                </button>

                {selected.status === "CANCELLED" && selected.latestPayment?.status === "SUCCESSFUL" && (
                  <button
                    type="button"
                    onClick={() => void handleRestorePaid(selected)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    <RefreshCw className="h-3.5 w-3.5" /> Restore Paid &amp; Issue Pass
                  </button>
                )}

                {selected.latestPayment && (!selected.activePass || selected.status !== "PAID") && selected.status !== "CANCELLED" && (
                  <button
                    type="button"
                    onClick={() => void handleSyncPayment(selected)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                  >
                    <RefreshCw className="h-3.5 w-3.5" /> Sync Razorpay & Pass
                  </button>
                )}
              </div>

              {selected.status !== "CANCELLED" && (
                <button
                  type="button"
                  onClick={() => setCancelTarget(selected)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700"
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
        title="Cancel Registration & Revoke Pass?"
        message={`This will cancel registration ${cancelTarget?.registrationCode ?? ""} and permanently revoke its active digital pass and QR token.`}
        confirmLabel="Cancel Registration"
        onConfirm={() => void handleConfirmCancel()}
        onCancel={() => setCancelTarget(null)}
      />
    </div>
  );
}
