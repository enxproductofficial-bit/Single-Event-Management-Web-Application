"use client";

import { useCallback, useEffect, useState } from "react";
import { UserCog, Plus, Edit3, Power, X } from "lucide-react";
import { StatusBadge, ToastBanner } from "@/components/admin/AdminUi";

interface StaffRow {
  id: string;
  staffCode: string;
  name: string;
  email: string;
  phone: string | null;
  assignedGate: string;
  isActive: boolean;
  lastLoginAt: string | null;
  _count?: { entryLogs: number };
}

interface EntryLogRow {
  id: string;
  gateId: string;
  scanResult: string;
  actionTaken: string;
  scannedAt: string;
  staff: { id: string; name: string; staffCode: string };
  pass: { passCode: string; registration: { student: { fullName: string } } } | null;
}

export default function AdminStaffPage() {
  const [staffList, setStaffList] = useState<StaffRow[]>([]);
  const [logs, setLogs] = useState<EntryLogRow[]>([]);
  const [toast, setToast] = useState<{ type: "ok" | "err"; msg: string } | null>(null);
  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    assignedGate: "Gate 2 - Side Entrance",
    password: "",
  });
  const [editing, setEditing] = useState<(StaffRow & { newPassword?: string }) | null>(null);

  const loadAll = useCallback(async () => {
    const [stRes, logRes] = await Promise.all([
      fetch("/api/admin/staff"),
      fetch("/api/entry/history?limit=25"),
    ]);
    if (stRes.ok) {
      const s = await stRes.json();
      setStaffList(s.staff);
    }
    if (logRes.ok) {
      const l = await logRes.json();
      setLogs(l.logs);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadAll();
    }, 0);
    return () => clearTimeout(t);
  }, [loadAll]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/staff", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const d = await res.json();
    if (!res.ok) {
      setToast({ type: "err", msg: d.error || "Failed to create staff" });
      return;
    }
    setForm({ name: "", email: "", phone: "", assignedGate: "Gate 2 - Side Entrance", password: "" });
    setToast({ type: "ok", msg: `Staff account ${d.staff.staffCode} created.` });
    await loadAll();
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    const res = await fetch(`/api/admin/staff/${editing.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: editing.name,
        phone: editing.phone || null,
        assignedGate: editing.assignedGate,
        ...(editing.newPassword ? { password: editing.newPassword } : {}),
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      setToast({ type: "err", msg: d.error || "Failed to update staff" });
      return;
    }
    setEditing(null);
    setToast({ type: "ok", msg: "Staff account updated." });
    await loadAll();
  }

  async function handleToggle(s: StaffRow) {
    const res = await fetch(`/api/admin/staff/${s.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !s.isActive }),
    });
    if (!res.ok) {
      setToast({ type: "err", msg: "Failed to toggle staff status" });
      return;
    }
    setToast({ type: "ok", msg: `${s.name} ${s.isActive ? "deactivated" : "activated"}.` });
    await loadAll();
  }

  return (
    <div className="space-y-6">
      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />

      <div className="grid gap-6 lg:grid-cols-12">
        <form
          onSubmit={handleCreate}
          className="h-fit space-y-3.5 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-4"
        >
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
              <UserCog className="h-4 w-4" />
            </div>
            <h2 className="text-sm font-bold text-[#0B192C]">Add Event Staff</h2>
          </div>

          <input
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder="Full Name"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
          />
          <input
            type="email"
            required
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            placeholder="Staff Email"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
          />
          <input
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            placeholder="Phone (Optional)"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
          />
          <input
            required
            value={form.assignedGate}
            onChange={(e) => setForm({ ...form, assignedGate: e.target.value })}
            placeholder="Assigned Gate (e.g. Gate 1 - Main Entrance)"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
          />
          <input
            type="password"
            required
            minLength={8}
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
            placeholder="Initial Password (min 8 chars)"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
          />
          <button
            type="submit"
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-blue-600 py-2.5 text-xs font-semibold text-white hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" /> Assign Staff Account
          </button>
          <p className="text-[11px] text-slate-400">
            Staff accounts are strictly restricted to QR scanning and gate entry verification.
          </p>
        </form>

        <div className="space-y-4 lg:col-span-8">
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="border-b border-slate-200 px-5 py-3.5">
              <h3 className="text-sm font-bold text-[#0B192C]">Gate Staff Roster</h3>
            </div>
            <div className="divide-y divide-slate-100">
              {staffList.map((s) => (
                <div key={s.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900">{s.name}</span>
                      <span className="font-mono text-xs text-blue-700">{s.staffCode}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          s.isActive ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"
                        }`}
                      >
                        {s.isActive ? "Active" : "Inactive"}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {s.email} • {s.assignedGate} • Scans: {s._count?.entryLogs ?? 0}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setEditing(s)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Edit3 className="h-3.5 w-3.5 text-blue-600" /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggle(s)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Power className="h-3.5 w-3.5" /> {s.isActive ? "Deactivate" : "Activate"}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="border-b border-slate-200 px-5 py-3.5">
              <h3 className="text-sm font-bold text-[#0B192C]">Recent Staff Entry Activity</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Time</th>
                    <th className="px-4 py-2.5">Staff</th>
                    <th className="px-4 py-2.5">Gate</th>
                    <th className="px-4 py-2.5">Pass / Student</th>
                    <th className="px-4 py-2.5">Result</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {logs.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                        No staff entry activity yet.
                      </td>
                    </tr>
                  ) : (
                    logs.map((l) => (
                      <tr key={l.id}>
                        <td className="px-4 py-2.5 text-slate-500">
                          {new Date(l.scannedAt).toLocaleTimeString("en-IN")}
                        </td>
                        <td className="px-4 py-2.5 font-semibold">{l.staff.name}</td>
                        <td className="px-4 py-2.5">{l.gateId}</td>
                        <td className="px-4 py-2.5">
                          {l.pass?.passCode ?? "-"} ({l.pass?.registration.student.fullName ?? "Unknown"})
                        </td>
                        <td className="px-4 py-2.5">
                          <StatusBadge status={l.scanResult} />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-md space-y-3 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-[#0B192C]">Edit Staff — {editing.staffCode}</h3>
              <button type="button" onClick={() => setEditing(null)}>
                <X className="h-4 w-4 text-slate-400" />
              </button>
            </div>
            <input
              required
              value={editing.name}
              onChange={(e) => setEditing({ ...editing, name: e.target.value })}
              placeholder="Name"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <input
              value={editing.phone ?? ""}
              onChange={(e) => setEditing({ ...editing, phone: e.target.value })}
              placeholder="Phone"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <input
              required
              value={editing.assignedGate}
              onChange={(e) => setEditing({ ...editing, assignedGate: e.target.value })}
              placeholder="Assigned Gate"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <input
              type="password"
              minLength={8}
              value={editing.newPassword ?? ""}
              onChange={(e) => setEditing({ ...editing, newPassword: e.target.value })}
              placeholder="New Password (leave blank to keep existing)"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white"
              >
                Save Staff
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
