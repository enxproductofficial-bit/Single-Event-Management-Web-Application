"use client";

import { useEffect, useState } from "react";
import { Bell, RefreshCw } from "lucide-react";
import { StatusBadge } from "@/components/admin/AdminUi";

interface NotificationRow {
  id: string;
  channel: string;
  eventType: string;
  recipientEmail: string | null;
  recipientPhone: string | null;
  subject: string | null;
  messagePreview: string;
  status: string;
  errorMessage: string | null;
  createdAt: string;
}

export default function AdminNotificationsPage() {
  const [rows, setRows] = useState<NotificationRow[]>([]);
  const [channel, setChannel] = useState("");
  const [loading, setLoading] = useState(true);

  async function refresh() {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/notifications");
      if (res.ok) {
        const d = await res.json();
        setRows(d.notifications);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetch("/api/admin/notifications")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) setRows(d.notifications);
      })
      .finally(() => setLoading(false));
  }, []);

  const filtered = channel ? rows.filter((r) => r.channel === channel) : rows;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
            <Bell className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-[#0B192C]">Email & WhatsApp Notification Logs</h2>
            <p className="text-xs text-slate-500">
              Delivery tracking for registration confirmations, OTPs, payment receipts, and passes
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={channel}
            onChange={(e) => setChannel(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs"
          >
            <option value="">All Channels</option>
            <option value="EMAIL">Email</option>
            <option value="WHATSAPP">WhatsApp</option>
          </select>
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
                <th className="px-4 py-3 font-semibold">Channel</th>
                <th className="px-4 py-3 font-semibold">Event Type</th>
                <th className="px-4 py-3 font-semibold">Recipient</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">Message / Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                    No notification logs recorded yet.
                  </td>
                </tr>
              ) : (
                filtered.map((n) => (
                  <tr key={n.id}>
                    <td className="px-4 py-3 text-slate-500 whitespace-nowrap">
                      {new Date(n.createdAt).toLocaleString("en-IN")}
                    </td>
                    <td className="px-4 py-3 font-semibold">{n.channel}</td>
                    <td className="px-4 py-3 font-mono">{n.eventType}</td>
                    <td className="px-4 py-3">{n.recipientEmail || n.recipientPhone || "-"}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={n.status} />
                    </td>
                    <td className="px-4 py-3 max-w-sm truncate text-slate-600">
                      {n.errorMessage ? `${n.errorMessage} — ` : ""}
                      {n.messagePreview}
                    </td>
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
