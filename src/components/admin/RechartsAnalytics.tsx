"use client";

import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";

const PIE_COLORS = ["#10B981", "#2563EB", "#F59E0B", "#EF4444", "#64748B"];

function ChartEmptyState({ message }: { message: string }) {
  return (
    <div className="flex h-60 items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-400">
      {message}
    </div>
  );
}

export function RegistrationTrendsChart({ data }: { data: { date: string; count: number }[] }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="mb-4">
        <h3 className="text-sm font-bold text-[#0B192C]">Registration Trends</h3>
        <p className="text-xs text-slate-500">Daily student registration volume</p>
      </div>
      {data.length === 0 ? (
        <ChartEmptyState message="No registrations submitted yet" />
      ) : (
        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <AreaChart data={data} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
              <defs>
                <linearGradient id="regArea" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#2563EB" stopOpacity={0.25} />
                  <stop offset="95%" stopColor="#2563EB" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#64748B" }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#64748B" }} />
              <Tooltip contentStyle={{ fontSize: 12, borderRadius: 10, borderColor: "#E2E8F0" }} />
              <Area
                type="monotone"
                dataKey="count"
                name="Registrations"
                stroke="#2563EB"
                strokeWidth={2.5}
                fillOpacity={1}
                fill="url(#regArea)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

export function RevenueAnalyticsChart({
  data,
}: {
  data: { name: string; revenue: number; count: number; capacity: number }[];
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="mb-4">
        <h3 className="text-sm font-bold text-[#0B192C]">Revenue Analytics</h3>
        <p className="text-xs text-slate-500">Net verified Razorpay collections by category (INR)</p>
      </div>
      {data.length === 0 ? (
        <ChartEmptyState message="No categories configured" />
      ) : (
        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <BarChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#64748B" }} />
              <YAxis tick={{ fontSize: 11, fill: "#64748B" }} />
              <Tooltip
                formatter={(val) => [`₹${Number(val ?? 0).toLocaleString("en-IN")}`, "Revenue"]}
                contentStyle={{ fontSize: 12, borderRadius: 10, borderColor: "#E2E8F0" }}
              />
              <Bar dataKey="revenue" fill="#0B192C" radius={[6, 6, 0, 0]} maxBarSize={44} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

export function CategoryRegistrationsChart({
  data,
}: {
  data: { name: string; count: number; capacity: number }[];
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="mb-4">
        <h3 className="text-sm font-bold text-[#0B192C]">Category-wise Registrations</h3>
        <p className="text-xs text-slate-500">Active seats filled vs configured capacity</p>
      </div>
      {data.length === 0 ? (
        <ChartEmptyState message="No registration categories available" />
      ) : (
        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <BarChart data={data} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#64748B" }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#64748B" }} />
              <Tooltip contentStyle={{ fontSize: 12, borderRadius: 10, borderColor: "#E2E8F0" }} />
              <Bar dataKey="count" name="Registered" fill="#2563EB" radius={[6, 6, 0, 0]} maxBarSize={36} />
              <Bar dataKey="capacity" name="Capacity" fill="#CBD5E1" radius={[6, 6, 0, 0]} maxBarSize={36} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

export function PaymentDistributionChart({
  data,
}: {
  data: { status: string; count: number }[];
}) {
  const total = data.reduce((sum, d) => sum + d.count, 0);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="mb-4">
        <h3 className="text-sm font-bold text-[#0B192C]">Payment Status Distribution</h3>
        <p className="text-xs text-slate-500">Breakdown across Razorpay order & payment states</p>
      </div>
      {total === 0 ? (
        <ChartEmptyState message="No payment transactions recorded yet" />
      ) : (
        <div className="grid items-center gap-4 sm:grid-cols-2">
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <PieChart>
                <Pie
                  data={data}
                  dataKey="count"
                  nameKey="status"
                  cx="50%"
                  cy="50%"
                  innerRadius={45}
                  outerRadius={76}
                  paddingAngle={3}
                >
                  {data.map((entry, idx) => (
                    <Cell key={entry.status} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ fontSize: 12, borderRadius: 10, borderColor: "#E2E8F0" }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="space-y-2">
            {data.map((entry, idx) => (
              <div key={entry.status} className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                  />
                  <span className="font-medium text-slate-700">{entry.status.replace(/_/g, " ")}</span>
                </div>
                <span className="font-bold text-slate-900">{entry.count}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function DailyCheckInsChart({
  dailyData,
  gateData,
}: {
  dailyData: { date: string; count: number }[];
  gateData: { gateId: string; count: number }[];
}) {
  const chartData =
    dailyData.length > 0
      ? dailyData.map((d) => ({ label: d.date, count: d.count }))
      : gateData.map((g) => ({ label: g.gateId, count: g.count }));

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="mb-4">
        <h3 className="text-sm font-bold text-[#0B192C]">Daily Check-in Statistics</h3>
        <p className="text-xs text-slate-500">Approved gate entries over time</p>
      </div>
      {chartData.length === 0 ? (
        <ChartEmptyState message="Gate check-in metrics will appear once event entry begins" />
      ) : (
        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <BarChart data={chartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#64748B" }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#64748B" }} />
              <Tooltip contentStyle={{ fontSize: 12, borderRadius: 10, borderColor: "#E2E8F0" }} />
              <Bar dataKey="count" name="Check-ins" fill="#10B981" radius={[6, 6, 0, 0]} maxBarSize={44} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
