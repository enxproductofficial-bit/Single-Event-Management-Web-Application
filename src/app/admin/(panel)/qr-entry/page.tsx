"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  Camera,
  CameraOff,
  Search,
  CheckCircle2,
  XCircle,
  Wifi,
  WifiOff,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";
import { StatusBadge, ToastBanner } from "@/components/admin/AdminUi";

interface VerifyResult {
  eligible: boolean;
  statusLabel: string;
  color: "GREEN" | "RED";
  scanResult: string;
  message: string;
  pass: {
    id: string;
    passCode: string;
    status: string;
    entryStatus: string;
    paymentStatus: string;
    registrationCode: string;
    categoryName: string;
    student: {
      fullName: string;
      photoUrl: string;
      collegeName: string;
      department: string;
      rollNumber: string;
      mobileNumber: string;
    };
  } | null;
}

interface HistoryPayload {
  stats: {
    totalActivePasses: number;
    checkedInPasses: number;
    remainingEntries: number;
    gateWiseCounts: { gateId: string; count: number }[];
  };
  logs: {
    id: string;
    gateId: string;
    scanResult: string;
    actionTaken: string;
    scannedAt: string;
    staff: { name: string; staffCode: string };
    pass: {
      passCode: string;
      registration: { student: { fullName: string }; category: { name: string } };
    } | null;
  }[];
}

export default function AdminQrEntryPage() {
  const online = useSyncExternalStore(
    (cb) => {
      window.addEventListener("online", cb);
      window.addEventListener("offline", cb);
      return () => {
        window.removeEventListener("online", cb);
        window.removeEventListener("offline", cb);
      };
    },
    () => navigator.onLine,
    () => true
  );

  const [gateId, setGateId] = useState("Gate 1 - Main Entrance");
  const [cameraActive, setCameraActive] = useState(false);
  const [tokenInput, setTokenInput] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [acting, setActing] = useState(false);
  const [verification, setVerification] = useState<VerifyResult | null>(null);
  const [history, setHistory] = useState<HistoryPayload | null>(null);
  const [toast, setToast] = useState<{ type: "ok" | "err"; msg: string } | null>(null);
  const scannerRef = useRef<{ stop: () => Promise<void>; clear: () => void } | null>(null);

  const loadHistory = useCallback(async () => {
    const res = await fetch("/api/entry/history?limit=40");
    if (res.ok) setHistory(await res.json());
  }, []);

  useEffect(() => {
    fetch("/api/entry/history?limit=40")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setHistory(d))
      .catch(() => {});
    return () => {
      if (scannerRef.current) {
        scannerRef.current.stop().catch(() => {});
      }
    };
  }, []);

  async function verifyScan(val: string) {
    if (!val.trim() || !online) return;
    setVerifying(true);
    try {
      const res = await fetch("/api/entry/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tokenOrUrl: val.trim(), gateId }),
      });
      const d = await res.json();
      if (!res.ok) {
        setToast({ type: "err", msg: d.error || "Verification failed" });
        return;
      }
      setVerification(d);
      await loadHistory();
    } finally {
      setVerifying(false);
    }
  }

  async function toggleCamera() {
    if (cameraActive) {
      if (scannerRef.current) {
        await scannerRef.current.stop().catch(() => {});
        scannerRef.current.clear();
        scannerRef.current = null;
      }
      setCameraActive(false);
      return;
    }

    try {
      const { Html5Qrcode } = await import("html5-qrcode");
      const qr = new Html5Qrcode("admin-qr-reader");
      scannerRef.current = qr;
      setCameraActive(true);
      await qr.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        async (decodedText) => {
          setTokenInput(decodedText);
          await qr.stop().catch(() => {});
          qr.clear();
          scannerRef.current = null;
          setCameraActive(false);
          await verifyScan(decodedText);
        },
        () => {}
      );
    } catch (err) {
      setCameraActive(false);
      setToast({
        type: "err",
        msg:
          err instanceof Error
            ? `Camera unavailable (${err.message}). Use manual Pass Code lookup.`
            : "Camera permission denied.",
      });
    }
  }

  async function handleDecision(decision: "APPROVE" | "REJECT") {
    if (!verification?.pass || !online) return;
    setActing(true);
    try {
      const res = await fetch("/api/entry/check-in", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          passId: verification.pass.id,
          gateId,
          decision,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        setToast({ type: "err", msg: d.error || "Check-in blocked" });
        await verifyScan(tokenInput || verification.pass.passCode);
      } else {
        setToast({
          type: "ok",
          msg:
            decision === "APPROVE"
              ? `Entry approved for ${verification.pass.student.fullName}.`
              : `Entry rejected for ${verification.pass.student.fullName}.`,
        });
        setVerification(null);
        setTokenInput("");
      }
      await loadHistory();
    } finally {
      setActing(false);
    }
  }

  return (
    <div className="space-y-6">
      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />

      {/* Top Gate Stats & Status */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Scanner Connectivity</p>
          <p
            className={`mt-1.5 inline-flex items-center gap-1.5 text-sm font-bold ${
              online ? "text-emerald-700" : "text-rose-700"
            }`}
          >
            {online ? <Wifi className="h-4 w-4" /> : <WifiOff className="h-4 w-4" />}
            {online ? "Online (Ready)" : "Offline (Entry Blocked)"}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Active Passes</p>
          <p className="mt-1 text-2xl font-extrabold text-[#0B192C]">
            {history?.stats.totalActivePasses ?? 0}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Checked In</p>
          <p className="mt-1 text-2xl font-extrabold text-emerald-700">
            {history?.stats.checkedInPasses ?? 0}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Remaining Entries</p>
          <p className="mt-1 text-2xl font-extrabold text-blue-700">
            {history?.stats.remainingEntries ?? 0}
          </p>
        </div>
      </div>

      {/* Scanner & Verification Panel */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[#0B192C]">QR Gate Scanner</h2>
            <button
              type="button"
              disabled={!online}
              onClick={() => void toggleCamera()}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-white ${
                cameraActive ? "bg-rose-600 hover:bg-rose-700" : "bg-blue-600 hover:bg-blue-700"
              } disabled:opacity-40`}
            >
              {cameraActive ? <CameraOff className="h-4 w-4" /> : <Camera className="h-4 w-4" />}
              {cameraActive ? "Stop Camera" : "Start Camera"}
            </button>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700">Active Gate</label>
            <input
              value={gateId}
              onChange={(e) => setGateId(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
          </div>

          <div
            id="admin-qr-reader"
            className="min-h-[210px] overflow-hidden rounded-xl border border-dashed border-slate-300 bg-slate-50"
          />

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void verifyScan(tokenInput);
            }}
            className="space-y-2 border-t border-slate-100 pt-3"
          >
            <label className="text-xs font-semibold text-slate-700">
              Manual Pass ID / Token Lookup
            </label>
            <div className="flex gap-2">
              <input
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                placeholder="PASS-FR26-000001 or QR token..."
                className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
              <button
                type="submit"
                disabled={verifying || !online}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B192C] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
              >
                <Search className="h-3.5 w-3.5" /> Verify
              </button>
            </div>
          </form>
        </div>

        {/* Verification Preview */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-7">
          <h2 className="text-sm font-bold text-[#0B192C]">Verification & Check-in Decision</h2>
          {!verification ? (
            <div className="flex h-64 flex-col items-center justify-center text-center text-slate-400">
              <ShieldAlert className="h-10 w-10 text-slate-300" />
              <p className="mt-3 text-xs font-medium">
                Scan a pass QR code or enter a Pass ID to inspect eligibility.
              </p>
            </div>
          ) : (
            <div className="mt-4 space-y-4">
              <div
                className={`flex items-center justify-between rounded-xl border p-4 ${
                  verification.color === "GREEN"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                    : "border-rose-200 bg-rose-50 text-rose-900"
                }`}
              >
                <div className="flex items-center gap-3">
                  {verification.color === "GREEN" ? (
                    <CheckCircle2 className="h-6 w-6 text-emerald-600 shrink-0" />
                  ) : (
                    <XCircle className="h-6 w-6 text-rose-600 shrink-0" />
                  )}
                  <div>
                    <p className="text-sm font-extrabold">{verification.statusLabel}</p>
                    <p className="text-xs">{verification.message}</p>
                  </div>
                </div>
                <StatusBadge status={verification.scanResult} />
              </div>

              {verification.pass && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={verification.pass.student.photoUrl}
                      alt={verification.pass.student.fullName}
                      className="h-24 w-20 rounded-xl border border-slate-200 object-cover"
                    />
                    <div className="space-y-1 text-xs">
                      <p className="text-base font-bold text-[#0B192C]">
                        {verification.pass.student.fullName}
                      </p>
                      <p className="font-semibold text-blue-700">
                        {verification.pass.categoryName} • {verification.pass.passCode}
                      </p>
                      <p className="text-slate-600">
                        {verification.pass.student.collegeName} ({verification.pass.student.department})
                      </p>
                      <div className="pt-1 flex gap-2">
                        <StatusBadge status={verification.pass.paymentStatus} />
                        <StatusBadge status={verification.pass.status} />
                        <StatusBadge status={verification.pass.entryStatus} />
                      </div>
                    </div>
                  </div>

                  {verification.eligible && (
                    <div className="mt-4 flex flex-wrap gap-3">
                      <button
                        type="button"
                        disabled={acting || !online}
                        onClick={() => void handleDecision("APPROVE")}
                        className="flex-1 rounded-xl bg-emerald-600 py-2.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-40"
                      >
                        Approve Entry
                      </button>
                      <button
                        type="button"
                        disabled={acting || !online}
                        onClick={() => void handleDecision("REJECT")}
                        className="rounded-xl border border-rose-300 bg-white px-5 py-2.5 text-xs font-bold text-rose-700 hover:bg-rose-50 disabled:opacity-40"
                      >
                        Reject Entry
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Gate Stats + Entry History */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-4">
          <h3 className="text-sm font-bold text-[#0B192C]">Gate-wise Check-ins</h3>
          <div className="mt-4 space-y-3">
            {history?.stats.gateWiseCounts.length ? (
              history.stats.gateWiseCounts.map((g) => (
                <div
                  key={g.gateId}
                  className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs"
                >
                  <span className="font-semibold text-slate-700">{g.gateId}</span>
                  <span className="font-extrabold text-blue-700">{g.count}</span>
                </div>
              ))
            ) : (
              <p className="py-8 text-center text-xs text-slate-400">No gate check-ins recorded yet.</p>
            )}
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs lg:col-span-8">
          <div className="flex items-center justify-between border-b border-slate-200 p-4">
            <h3 className="text-sm font-bold text-[#0B192C]">Entry Verification History</h3>
            <button
              type="button"
              onClick={() => void loadHistory()}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Time</th>
                  <th className="px-4 py-2.5 font-semibold">Gate / Staff</th>
                  <th className="px-4 py-2.5 font-semibold">Pass / Student</th>
                  <th className="px-4 py-2.5 font-semibold">Result</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {history?.logs.length ? (
                  history.logs.map((l) => (
                    <tr key={l.id}>
                      <td className="px-4 py-2.5 text-slate-500">
                        {new Date(l.scannedAt).toLocaleTimeString("en-IN")}
                      </td>
                      <td className="px-4 py-2.5">
                        <p className="font-semibold text-slate-800">{l.gateId}</p>
                        <p className="text-[11px] text-slate-500">{l.staff.name}</p>
                      </td>
                      <td className="px-4 py-2.5">
                        <p className="font-mono font-semibold text-blue-700">{l.pass?.passCode ?? "-"}</p>
                        <p className="text-[11px] text-slate-500">
                          {l.pass?.registration.student.fullName ?? "Unknown"}
                        </p>
                      </td>
                      <td className="px-4 py-2.5">
                        <StatusBadge status={l.scanResult} />
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-slate-400">
                      No entry logs recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
