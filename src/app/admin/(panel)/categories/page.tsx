"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, Edit3, X, Tags, Power } from "lucide-react";
import { ToastBanner } from "@/components/admin/AdminUi";

interface CategoryRow {
  id: string;
  name: string;
  description: string;
  feeAmount: number;
  capacity: number;
  isActive: boolean;
  _count?: { registrations: number };
}

interface BreakdownStat {
  id: string;
  count: number;
  capacity: number;
  revenue: number;
}

export default function AdminCategoriesPage() {
  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [statsMap, setStatsMap] = useState<Record<string, BreakdownStat>>({});
  const [toast, setToast] = useState<{ type: "ok" | "err"; msg: string } | null>(null);
  const [form, setForm] = useState({ name: "", description: "", feeAmount: 500, capacity: 100 });
  const [editing, setEditing] = useState<CategoryRow | null>(null);

  const loadAll = useCallback(async () => {
    const [catRes, dashRes] = await Promise.all([
      fetch("/api/admin/categories"),
      fetch("/api/admin/dashboard"),
    ]);
    if (catRes.ok) {
      const c = await catRes.json();
      setCategories(c.categories);
    }
    if (dashRes.ok) {
      const d = await dashRes.json();
      const map: Record<string, BreakdownStat> = {};
      for (const b of d.charts.categoryBreakdown) {
        map[b.id] = b;
      }
      setStatsMap(map);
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
    const res = await fetch("/api/admin/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const d = await res.json();
    if (!res.ok) {
      setToast({ type: "err", msg: d.error || "Failed to add category" });
      return;
    }
    setForm({ name: "", description: "", feeAmount: 500, capacity: 100 });
    setToast({ type: "ok", msg: `Category "${d.category.name}" created.` });
    await loadAll();
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    const res = await fetch(`/api/admin/categories/${editing.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: editing.name,
        description: editing.description,
        feeAmount: editing.feeAmount,
        capacity: editing.capacity,
        isActive: editing.isActive,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      setToast({ type: "err", msg: d.error || "Failed to update category" });
      return;
    }
    setEditing(null);
    setToast({ type: "ok", msg: "Category updated (existing paid fees remain snapshotted)." });
    await loadAll();
  }

  async function handleToggleActive(cat: CategoryRow) {
    const res = await fetch(`/api/admin/categories/${cat.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !cat.isActive }),
    });
    if (!res.ok) {
      setToast({ type: "err", msg: "Failed to toggle category status" });
      return;
    }
    setToast({
      type: "ok",
      msg: `${cat.name} ${cat.isActive ? "disabled" : "enabled"}.`,
    });
    await loadAll();
  }

  return (
    <div className="space-y-6">
      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Create Category Form */}
        <form
          onSubmit={handleCreate}
          className="h-fit space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-4"
        >
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
              <Tags className="h-4 w-4" />
            </div>
            <h2 className="text-sm font-bold text-[#0B192C]">Add Registration Category</h2>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700">Category Name</label>
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. Early Bird Pass"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700">Description</label>
            <textarea
              required
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Included perks and eligibility..."
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-700">Fee (INR ₹)</label>
              <input
                type="number"
                min={0}
                required
                value={form.feeAmount}
                onChange={(e) => setForm({ ...form, feeAmount: Number(e.target.value) })}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700">Max Capacity</label>
              <input
                type="number"
                min={1}
                required
                value={form.capacity}
                onChange={(e) => setForm({ ...form, capacity: Number(e.target.value) })}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
          </div>

          <button
            type="submit"
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-blue-600 py-2.5 text-xs font-semibold text-white hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" /> Create Category
          </button>
        </form>

        {/* Category Cards Grid */}
        <div className="grid gap-4 sm:grid-cols-2 lg:col-span-8">
          {categories.map((cat) => {
            const st = statsMap[cat.id];
            const used = st?.count ?? cat._count?.registrations ?? 0;
            const available = Math.max(0, cat.capacity - used);
            const pct = Math.min(100, Math.round((used / Math.max(1, cat.capacity)) * 100));

            return (
              <div
                key={cat.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-[#0B192C]">{cat.name}</h3>
                      <span
                        className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          cat.isActive ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {cat.isActive ? "Enabled" : "Disabled"}
                      </span>
                    </div>
                    <p className="text-xl font-extrabold text-blue-700">
                      ₹{cat.feeAmount.toLocaleString("en-IN")}
                    </p>
                  </div>

                  <p className="mt-2.5 text-xs leading-relaxed text-slate-600">{cat.description}</p>

                  <div className="mt-4 space-y-2">
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-500">
                        Registered: <strong className="text-slate-900">{used}</strong> / {cat.capacity}
                      </span>
                      <span className="font-semibold text-emerald-700">{available} slots left</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div className="h-full rounded-full bg-blue-600" style={{ width: `${pct}%` }} />
                    </div>
                    <p className="text-xs text-slate-500">
                      Category Revenue:{" "}
                      <strong className="text-[#0B192C]">
                        ₹{(st?.revenue ?? 0).toLocaleString("en-IN")}
                      </strong>
                    </p>
                  </div>
                </div>

                <div className="mt-5 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    onClick={() => setEditing(cat)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Edit3 className="h-3.5 w-3.5 text-blue-600" /> Edit Fee / Cap
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleToggleActive(cat)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Power className="h-3.5 w-3.5" /> {cat.isActive ? "Disable" : "Enable"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-[#0B192C]">Edit {editing.name}</h3>
              <button type="button" onClick={() => setEditing(null)}>
                <X className="h-4 w-4 text-slate-400" />
              </button>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700">Name</label>
              <input
                required
                value={editing.name}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700">Description</label>
              <textarea
                required
                rows={2}
                value={editing.description}
                onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-slate-700">Fee (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={editing.feeAmount}
                  onChange={(e) => setEditing({ ...editing, feeAmount: Number(e.target.value) })}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700">Capacity</label>
                <input
                  type="number"
                  min={1}
                  value={editing.capacity}
                  onChange={(e) => setEditing({ ...editing, capacity: Number(e.target.value) })}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={editing.isActive}
                onChange={(e) => setEditing({ ...editing, isActive: e.target.checked })}
              />
              Category Enabled
            </label>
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
                className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
