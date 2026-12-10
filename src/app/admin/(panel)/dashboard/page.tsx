"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Users,
  CheckCircle2,
  IndianRupee,
  UserCheck,
  Clock,
  AlertTriangle,
  Ticket,
  QrCode,
  Calendar,
  MapPin,
  Search,
  Eye,
  X,
  ArrowRight,
  RefreshCw,
} from "lucide-react";
import { StatusBadge } from "@/components/admin/AdminUi";
import {
  RegistrationTrendsChart,
  RevenueAnalyticsChart,
  CategoryRegistrationsChart,
  PaymentDistributionChart,
  DailyCheckInsChart,
} from "@/components/admin/RechartsAnalytics";

interface DashboardResponse {
  kpis: {
    totalRegistrations: number;
    successfulPayments: number;
    pendingPayments: number;
    failedPayments: number;
    totalRevenue: number;
    totalRefunded: number;
    totalPasses: number;
    totalCheckIns: number;
    remainingEntries: number;
  };
  charts: {
    registrationTrends: { date: string; count: number }[];
    categoryBreakdown: { id: string; name: string; count: number; capacity: number; revenue: number }[];
    paymentDistribution: { status: string; count: number }[];
    gateCheckIns: { gateId: string; count: number }[];
    dailyCheckIns: { date: string; count: number }[];
  };
  recentTransactions: {
    id: string;
    internalPaymentId: string;
    razorpayPaymentId: string | null;
    studentName: string;
    registrationCode: string;
    amount: number;
    method: string;
    status: string;
    transactionDate: string;
  }[];
}

interface StudentListRow {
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
    className: string;
    academicYear: string;
    rollNumber: string;
  };
  category: { id: string; name: string };
  latestPayment: { status: string; amount: number } | null;
  activePass: { id: string; passCode: string; status: string } | null;
}

interface EventSummary {
  name: string;
  venue: string;
  eventDate: string;
  isRegistrationOpen: boolean;
  razorpayConfigured?: boolean;
}

export default function AdminDashboardOverviewPage() {
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [eventInfo, setEventInfo] = useState<EventSummary | null>(null);
  const [categories, setCategories] = useState<{ id: string; name: string }[]>([]);
  const [loading, setLoading] = useState(true);

  // Recent Registrations table controls
  const [regSearch, setRegSearch] = useState("");
  const [regCat, setRegCat] = useState("");
  const [regPay, setRegPay] = useState("");
  const [regPage, setRegPage] = useState(1);
  const [regRows, setRegRows] = useState<StudentListRow[]>([]);
  const [regTotal, setRegTotal] = useState(0);
  const [selectedRow, setSelectedRow] = useState<StudentListRow | null>(null);

  const loadRegistrationsTable = useCallback(async () => {
    const qs = new URLSearchParams({
      page: String(regPage),
      pageSize: "6",
      ...(regSearch ? { search: regSearch } : {}),
      ...(regCat ? { categoryId: regCat } : {}),
      ...(regPay ? { paymentStatus: regPay } : {}),
    });
    const res = await fetch(`/api/admin/students?${qs.toString()}`);
    if (res.ok) {
      const json = await res.json();
      setRegRows(json.items);
      setRegTotal(json.total);
    }
  }, [regCat, regPage, regPay, regSearch]);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const [dashRes, evRes, catRes] = await Promise.all([
        fetch("/api/admin/dashboard"),
        fetch("/api/events/settings"),
        fetch("/api/admin/categories"),
      ]);
      if (dashRes.ok) setData(await dashRes.json());
      if (evRes.ok) {
        const evJson = await evRes.json();
        setEventInfo(evJson.event);
      }
      if (catRes.ok) {
        const catJson = await catRes.json();
        setCategories(catJson.categories);
      }
      await loadRegistrationsTable();
    } finally {
      setLoading(false);
    }
  }, [loadRegistrationsTable]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadOverview();
    }, 0);
    return () => clearTimeout(t);
  }, [loadOverview]);

  return (
    <div className="space-y-6">
      {/* Event Summary Banner */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl bg-[#0B192C] p-6 text-white shadow-sm lg:flex-row lg:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                eventInfo?.isRegistrationOpen
                  ? "bg-emerald-500/20 text-emerald-300"
                  : "bg-rose-500/20 text-rose-300"
              }`}
            >
              {eventInfo?.isRegistrationOpen ? "Registration Open" : "Registration Closed"}
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                eventInfo?.razorpayConfigured
                  ? "bg-blue-500/20 text-blue-200"
                  : "bg-amber-500/20 text-amber-200"
              }`}
            >
              {eventInfo?.razorpayConfigured ? "Razorpay Connected" : "Razorpay Keys Pending (.env)"}
            </span>
          </div>
          <h2 className="mt-2.5 text-lg font-bold tracking-tight sm:text-xl">
            {eventInfo?.name || "Freshers Party Event"}
          </h2>
          {eventInfo && (
            <div className="mt-2 flex flex-wrap gap-4 text-xs text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-blue-400" />
                {new Date(eventInfo.eventDate).toLocaleDateString("en-IN", {
                  day: "2-digit",
                  month: "short",
                  year: "numeric",
                })}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-blue-400" />
                {eventInfo.venue}
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void loadOverview()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-white/20"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <Link
            href="/admin/settings"
            className="rounded-xl border border-white/15 bg-white/10 px-4 py-2 text-xs font-semibold text-white transition hover:bg-white/20"
          >
            Event Settings
          </Link>
          <Link
            href="/admin/reports"
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-blue-500"
          >
            Export Reports <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* 4 Primary Stat Cards */}
      {!data ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-24 animate-pulse rounded-2xl border border-slate-200 bg-white" />
          ))}
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                label: "Total Registrations",
                value: data.kpis.totalRegistrations.toLocaleString("en-IN"),
                icon: Users,
                badge: "bg-blue-50 text-blue-600",
                accent: "text-[#0B192C]",
              },
              {
                label: "Successful Payments",
                value: data.kpis.successfulPayments.toLocaleString("en-IN"),
                icon: CheckCircle2,
                badge: "bg-emerald-50 text-emerald-600",
                accent: "text-emerald-700",
              },
              {
                label: "Total Revenue",
                value: `₹${data.kpis.totalRevenue.toLocaleString("en-IN")}`,
                icon: IndianRupee,
                badge: "bg-blue-50 text-blue-600",
                accent: "text-blue-700",
              },
              {
                label: "Total Check-ins",
                value: data.kpis.totalCheckIns.toLocaleString("en-IN"),
                icon: UserCheck,
                badge: "bg-emerald-50 text-emerald-600",
                accent: "text-emerald-700",
              },
            ].map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.label}
                  className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:shadow-md"
                >
                  <div>
                    <p className="text-xs font-semibold text-slate-500">{card.label}</p>
                    <p className={`mt-1.5 text-2xl font-extrabold tracking-tight ${card.accent}`}>
                      {card.value}
                    </p>
                  </div>
                  <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${card.badge}`}>
                    <Icon className="h-5 w-5" />
                  </div>
                </div>
              );
            })}
          </div>

          {/* 4 Additional Stat Cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                label: "Pending Payments",
                value: data.kpis.pendingPayments,
                icon: Clock,
                badge: "bg-amber-50 text-amber-600",
              },
              {
                label: "Failed Payments",
                value: data.kpis.failedPayments,
                icon: AlertTriangle,
                badge: "bg-rose-50 text-rose-600",
              },
              {
                label: "Total Active Passes",
                value: data.kpis.totalPasses,
                icon: Ticket,
                badge: "bg-slate-100 text-[#0B192C]",
              },
              {
                label: "Remaining Entries",
                value: data.kpis.remainingEntries,
                icon: QrCode,
                badge: "bg-blue-50 text-blue-600",
              },
            ].map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.label}
                  className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-xs"
                >
                  <div>
                    <p className="text-xs font-medium text-slate-500">{card.label}</p>
                    <p className="mt-1 text-xl font-bold text-[#0B192C]">{card.value}</p>
                  </div>
                  <div className={`flex h-9 w-9 items-center justify-center rounded-lg ${card.badge}`}>
                    <Icon className="h-4 w-4" />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Analytics Section (Recharts) */}
          <div className="grid gap-6 lg:grid-cols-2">
            <RegistrationTrendsChart data={data.charts.registrationTrends} />
            <RevenueAnalyticsChart data={data.charts.categoryBreakdown} />
            <CategoryRegistrationsChart data={data.charts.categoryBreakdown} />
            <PaymentDistributionChart data={data.charts.paymentDistribution} />
          </div>
          <DailyCheckInsChart
            dailyData={data.charts.dailyCheckIns}
            gateData={data.charts.gateCheckIns}
          />

          {/* Recent Registrations Table */}
          <section className="rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-5">
              <div>
                <h3 className="text-sm font-bold text-[#0B192C]">Recent Registrations</h3>
                <p className="text-xs text-slate-500">Latest student event submissions</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                  <input
                    value={regSearch}
                    onChange={(e) => {
                      setRegSearch(e.target.value);
                      setRegPage(1);
                    }}
                    placeholder="Search name or ID..."
                    className="rounded-xl border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                </div>
                <select
                  value={regCat}
                  onChange={(e) => {
                    setRegCat(e.target.value);
                    setRegPage(1);
                  }}
                  className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                >
                  <option value="">All Categories</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <select
                  value={regPay}
                  onChange={(e) => {
                    setRegPay(e.target.value);
                    setRegPage(1);
                  }}
                  className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                >
                  <option value="">All Payments</option>
                  <option value="SUCCESSFUL">Successful</option>
                  <option value="PENDING">Pending</option>
                  <option value="FAILED">Failed</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50/80 text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Student</th>
                    <th className="px-4 py-3 font-semibold">Reg ID</th>
                    <th className="px-4 py-3 font-semibold">College & Dept</th>
                    <th className="px-4 py-3 font-semibold">Category</th>
                    <th className="px-4 py-3 font-semibold">Payment</th>
                    <th className="px-4 py-3 font-semibold">Date</th>
                    <th className="px-4 py-3 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {regRows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                        No student registrations recorded yet.
                      </td>
                    </tr>
                  ) : (
                    regRows.map((row) => (
                      <tr key={row.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={row.student.photoUrl}
                              alt={row.student.fullName}
                              className="h-8 w-8 rounded-lg border border-slate-200 object-cover"
                            />
                            <span className="font-semibold text-slate-900">{row.student.fullName}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono font-semibold text-blue-700">
                          {row.registrationCode}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-slate-800">{row.student.collegeName}</p>
                          <p className="text-[11px] text-slate-500">{row.student.department}</p>
                        </td>
                        <td className="px-4 py-3 font-medium">{row.category.name}</td>
                        <td className="px-4 py-3">
                          <StatusBadge
                            status={row.latestPayment?.status ?? (row.status === "PAID" ? "SUCCESSFUL" : "UNPAID")}
                          />
                        </td>
                        <td className="px-4 py-3 text-slate-500">
                          {new Date(row.createdAt).toLocaleDateString("en-IN")}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => setSelectedRow(row)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                          >
                            <Eye className="h-3.5 w-3.5 text-blue-600" /> View Details
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
              <span>Showing {regRows.length} of {regTotal}</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={regPage <= 1}
                  onClick={() => setRegPage((p) => p - 1)}
                  className="rounded-lg border border-slate-200 px-3 py-1 font-medium disabled:opacity-40"
                >
                  Prev
                </button>
                <button
                  type="button"
                  disabled={regPage * 6 >= regTotal}
                  onClick={() => setRegPage((p) => p + 1)}
                  className="rounded-lg border border-slate-200 px-3 py-1 font-medium disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          </section>

          {/* Recent Transactions Table */}
          <section className="rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="flex items-center justify-between border-b border-slate-200 p-5">
              <div>
                <h3 className="text-sm font-bold text-[#0B192C]">Recent Transactions</h3>
                <p className="text-xs text-slate-500">Latest Razorpay order and capture records</p>
              </div>
              <Link
                href="/admin/payments"
                className="text-xs font-semibold text-blue-600 hover:text-blue-700"
              >
                View All Payments →
              </Link>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50/80 text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Transaction ID</th>
                    <th className="px-4 py-3 font-semibold">Student Name</th>
                    <th className="px-4 py-3 font-semibold">Amount</th>
                    <th className="px-4 py-3 font-semibold">Method</th>
                    <th className="px-4 py-3 font-semibold">Payment Status</th>
                    <th className="px-4 py-3 font-semibold">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.recentTransactions.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                        No payment transactions recorded yet.
                      </td>
                    </tr>
                  ) : (
                    data.recentTransactions.map((tx) => (
                      <tr key={tx.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-mono font-semibold text-slate-900">
                          {tx.razorpayPaymentId || tx.internalPaymentId}
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-800">{tx.studentName}</td>
                        <td className="px-4 py-3 font-bold text-[#0B192C]">
                          ₹{tx.amount.toLocaleString("en-IN")}
                        </td>
                        <td className="px-4 py-3 uppercase text-slate-600">{tx.method}</td>
                        <td className="px-4 py-3">
                          <StatusBadge status={tx.status} />
                        </td>
                        <td className="px-4 py-3 text-slate-500">
                          {new Date(tx.transactionDate).toLocaleString("en-IN")}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {/* Student Quick View Modal */}
      {selectedRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-[#0B192C]">
                Registration {selectedRow.registrationCode}
              </h3>
              <button
                type="button"
                onClick={() => setSelectedRow(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 flex gap-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={selectedRow.student.photoUrl}
                alt={selectedRow.student.fullName}
                className="h-24 w-20 rounded-xl border border-slate-200 object-cover"
              />
              <div className="space-y-1 text-xs">
                <p className="text-base font-bold text-slate-900">{selectedRow.student.fullName}</p>
                <p className="text-slate-600">{selectedRow.student.email}</p>
                <p className="text-slate-600">{selectedRow.student.mobileNumber}</p>
                <p className="text-slate-600">
                  {selectedRow.student.collegeName} • {selectedRow.student.department}
                </p>
                <p className="text-slate-600">
                  {selectedRow.student.className} ({selectedRow.student.academicYear}) • Roll:{" "}
                  {selectedRow.student.rollNumber}
                </p>
                <div className="pt-1 flex gap-2">
                  <StatusBadge status={selectedRow.status} />
                  <span className="font-semibold text-slate-700">
                    {selectedRow.category.name} (₹{selectedRow.feeSnapshot})
                  </span>
                </div>
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <Link
                href={`/admin/students?search=${encodeURIComponent(selectedRow.registrationCode)}`}
                className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Open in Student Management
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
