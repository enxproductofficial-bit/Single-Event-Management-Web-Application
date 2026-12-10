"use client";

import { useEffect, useState } from "react";
import { ShieldAlert, RefreshCw, Search } from "lucide-react";

interface AuditRow {
  id: string;
  actorRole: string;
  actorEmail: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  ipAddress: string | null;
  createdAt: string;
}

export default function AdminAuditLogsPage() {
  const [logs, setLogs] = useState<AuditRow[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  async function refresh() {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/audit-logs");
      if (res.ok) {
        const d = await res.json();
        setLogs(d.logs);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetch("/api/admin/audit-logs")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) setLogs(d.logs);
      })
      .finally(() => setLoading(false));
  }, []);

  const filtered = search.trim()
    ? logs.filter((l) =>
        `${l.actorRole} ${l.actorEmail ?? ""} ${l.action} ${l.entityType}`
          .toLowerCase()
          .includes(search.toLowerCase())
      )
    : logs;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
            <ShieldAlert className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-[#0B192C]">Security & System Audit Logs</h2>
            <p className="text-xs text-slate-500">
              Immutable trail of logins, Razorpay verifications, pass changes, and gate check-ins
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter action or actor..."
              className="rounded-xl border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs"
            />
          </div>
          <button
            type="button"
            onClick={() => void refresh()}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
          </button>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Timestamp</th>
                <th className="px-4 py-3 font-semibold">Actor</th>
                <th className="px-4 py-3 font-semibold">Action</th>
                <th className="px-4 py-3 font-semibold">Entity</th>
                <th className="px-4 py-3 font-semibold">IP Address</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-slate-400">
                    No audit log entries match your filter.
                  </td>
                </tr>
              ) : (
                filtered.map((a) => (
                  <tr key={a.id}>
                    <td className="px-4 py-3 text-slate-500 whitespace-nowrap">
                      {new Date(a.createdAt).toLocaleString("en-IN")}
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-semibold text-slate-900">{a.actorRole}</span>{" "}
                      <span className="text-slate-500">{a.actorEmail || ""}</span>
                    </td>
                    <td className="px-4 py-3 font-mono font-bold text-blue-700">{a.action}</td>
                    <td className="px-4 py-3">
                      {a.entityType}{" "}
                      {a.entityId ? <span className="text-slate-400">({a.entityId.slice(0, 12)}…)</span> : ""}
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-500">{a.ipAddress || "-"}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
