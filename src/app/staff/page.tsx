"use client";

import { Suspense, useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Camera,
  CameraOff,
  CheckCircle2,
  XCircle,
  Search,
  LogOut,
  Wifi,
  WifiOff,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";

interface VerifyResponse {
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
    checkedInAt: string | null;
    checkedInGate: string | null;
    paymentStatus: string;
    registrationCode: string;
    categoryName: string;
    student: {
      fullName: string;
      photoUrl: string;
      collegeName: string;
      department: string;
      className: string;
      academicYear: string;
      rollNumber: string;
      mobileNumber: string;
    };
  } | null;
}

interface EntryHistoryResponse {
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
    notes: string | null;
    scannedAt: string;
    staff: { name: string; staffCode: string };
    pass: {
      passCode: string;
      registration: {
        student: { fullName: string };
        category: { name: string };
      };
    } | null;
  }[];
}

function StaffScannerInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialToken = searchParams.get("token") || "";

  const [staffUser, setStaffUser] = useState<{
    name: string;
    email: string;
    assignedGate?: string;
    staffCode?: string;
  } | null>(null);
  const [gateId, setGateId] = useState("Gate 1 - Main Entrance");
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
  const [cameraActive, setCameraActive] = useState(false);
  const [manualInput, setManualInput] = useState(initialToken);
  const [verifying, setVerifying] = useState(false);
  const [acting, setActing] = useState(false);
  const [verification, setVerification] = useState<VerifyResponse | null>(null);
  const [history, setHistory] = useState<EntryHistoryResponse | null>(null);
  const [bannerMsg, setBannerMsg] = useState("");
  const scannerRef = useRef<{ stop: () => Promise<void>; clear: () => void } | null>(null);

  const loadHistory = useCallback(async () => {
    try {
      const res = await fetch("/api/entry/history?limit=30");
      if (res.status === 401 || res.status === 403) {
        router.push("/staff/login");
        return;
      }
      const data = await res.json();
      if (res.ok) setHistory(data);
    } catch {
      // ignore transient offline
    }
  }, [router]);

  const verifyTokenOrCode = useCallback(
    async (value: string) => {
      if (!value.trim() || !navigator.onLine) return;
      setVerifying(true);
      setBannerMsg("");
      try {
        const res = await fetch("/api/entry/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ tokenOrUrl: value.trim(), gateId }),
        });
        const data = await res.json();
        if (res.ok) {
          setVerification(data);
        } else {
          setBannerMsg(data.error || "Verification request failed");
        }
        await loadHistory();
      } catch {
        setBannerMsg("Network error: cannot verify QR offline.");
      } finally {
        setVerifying(false);
      }
    },
    [gateId, loadHistory]
  );

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => {
        if (!d.user || (d.user.role !== "EVENT_STAFF" && d.user.role !== "SUPER_ADMIN")) {
          router.push("/staff/login");
          return;
        }
        setStaffUser(d.user);
        if (d.user.assignedGate) setGateId(d.user.assignedGate);
      });

    fetch("/api/entry/history?limit=30")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) setHistory(data);
      })
      .catch(() => {});

    return () => {
      if (scannerRef.current) {
        scannerRef.current.stop().catch(() => {});
      }
    };
  }, [loadHistory, router]);

  useEffect(() => {
    if (!initialToken) return;
    const t = setTimeout(() => {
      void verifyTokenOrCode(initialToken);
    }, 0);
    return () => clearTimeout(t);
  }, [initialToken, verifyTokenOrCode]);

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

    setBannerMsg("");
    try {
      const { Html5Qrcode } = await import("html5-qrcode");
      const qr = new Html5Qrcode("staff-qr-reader");
      scannerRef.current = qr;
      setCameraActive(true);
      await qr.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 240, height: 240 } },
        async (decodedText) => {
          setManualInput(decodedText);
          await qr.stop().catch(() => {});
          qr.clear();
          scannerRef.current = null;
          setCameraActive(false);
          await verifyTokenOrCode(decodedText);
        },
        () => {}
      );
    } catch (err) {
      setCameraActive(false);
      setBannerMsg(
        err instanceof Error
          ? `Camera unavailable (${err.message}). Use Pass Code / Token manual lookup below.`
          : "Camera permission denied. Use manual Pass Code lookup."
      );
    }
  }

  async function handleCheckInDecision(decision: "APPROVE" | "REJECT") {
    if (!verification?.pass) return;
    if (!online) {
      setBannerMsg("Offline entry approval is blocked. Restore internet connection first.");
      return;
    }
    setActing(true);
    setBannerMsg("");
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
      const data = await res.json();
      if (!res.ok) {
        setBannerMsg(data.error || "Check-in blocked");
        await verifyTokenOrCode(manualInput || verification.pass.passCode);
      } else {
        setBannerMsg(
          decision === "APPROVE"
            ? `Entry APPROVED for ${verification.pass.student.fullName} at ${gateId}.`
            : `Entry REJECTED for ${verification.pass.student.fullName}.`
        );
        setVerification(null);
        setManualInput("");
      }
      await loadHistory();
    } catch {
      setBannerMsg("Network error during entry check-in.");
    } finally {
      setActing(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.assign("/staff/login");
  }

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <header className="border-b border-white/10 bg-slate-900/80 px-4 py-3 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-400">
              Staff Gate Entry Panel
            </p>
            <p className="text-sm font-semibold">
              {staffUser ? `${staffUser.name} (${staffUser.staffCode || "Staff"})` : "Loading..."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                online ? "bg-emerald-500/15 text-emerald-300" : "bg-rose-500/20 text-rose-300"
              }`}
            >
              {online ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
              {online ? "Online" : "OFFLINE (Approval Blocked)"}
            </span>

            <input
              type="text"
              value={gateId}
              onChange={(e) => setGateId(e.target.value)}
              aria-label="Gate ID"
              className="rounded-lg border border-white/15 bg-slate-950 px-3 py-1.5 text-xs text-white"
            />

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:bg-white/10"
            >
              <LogOut className="h-3.5 w-3.5" /> Logout
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6">
        {/* Live Gate Stats */}
        {history && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-white/10 bg-slate-900 p-4">
              <p className="text-xs text-slate-400">Active Passes</p>
              <p className="mt-1 text-2xl font-extrabold">{history.stats.totalActivePasses}</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-slate-900 p-4">
              <p className="text-xs text-slate-400">Checked In</p>
              <p className="mt-1 text-2xl font-extrabold text-emerald-400">
                {history.stats.checkedInPasses}
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-slate-900 p-4">
              <p className="text-xs text-slate-400">Remaining</p>
              <p className="mt-1 text-2xl font-extrabold text-sky-400">
                {history.stats.remainingEntries}
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-slate-900 p-4">
              <p className="text-xs text-slate-400">Current Gate Count</p>
              <p className="mt-1 text-2xl font-extrabold text-amber-300">
                {history.stats.gateWiseCounts.find((g) => g.gateId === gateId)?.count ?? 0}
              </p>
            </div>
          </div>
        )}

        {bannerMsg && (
          <div className="rounded-xl border border-sky-500/30 bg-sky-500/15 px-4 py-3 text-sm font-medium text-sky-100">
            {bannerMsg}
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Scanner & Manual Fallback */}
          <div className="space-y-4 rounded-2xl border border-white/10 bg-slate-900 p-5 lg:col-span-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold">QR Camera Scanner</h2>
              <button
                type="button"
                disabled={!online}
                onClick={toggleCamera}
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold ${
                  cameraActive
                    ? "bg-rose-600 text-white"
                    : "bg-emerald-600 text-white hover:bg-emerald-500"
                } disabled:opacity-40`}
              >
                {cameraActive ? <CameraOff className="h-4 w-4" /> : <Camera className="h-4 w-4" />}
                {cameraActive ? "Stop Camera" : "Start Camera"}
              </button>
            </div>

            <div
              id="staff-qr-reader"
              className="min-h-[220px] overflow-hidden rounded-xl border border-dashed border-white/15 bg-slate-950"
            />

            <form
              onSubmit={(e) => {
                e.preventDefault();
                verifyTokenOrCode(manualInput);
              }}
              className="space-y-2 pt-2 border-t border-white/10"
            >
              <label className="block text-xs font-semibold text-slate-300">
                Manual Fallback (QR Token, Verify URL, or Pass ID e.g. PASS-FR26-000001)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={manualInput}
                  onChange={(e) => setManualInput(e.target.value)}
                  placeholder="Paste QR token or PASS-FR26-..."
                  className="flex-1 rounded-xl border border-white/15 bg-slate-950 px-3 py-2 text-xs text-white"
                />
                <button
                  type="submit"
                  disabled={verifying || !online}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-500 disabled:opacity-40"
                >
                  <Search className="h-3.5 w-3.5" />
                  {verifying ? "..." : "Verify"}
                </button>
              </div>
            </form>
          </div>

          {/* Verification Result Card */}
          <div className="rounded-2xl border border-white/10 bg-slate-900 p-5 lg:col-span-7">
            <h2 className="text-sm font-bold">Entry Verification Result</h2>

            {!verification ? (
              <div className="flex h-64 flex-col items-center justify-center text-center text-slate-400">
                <ShieldAlert className="h-10 w-10 text-slate-600" />
                <p className="mt-3 text-sm font-medium">Scan a student QR pass or enter Pass ID to verify.</p>
              </div>
            ) : (
              <div className="mt-4 space-y-5">
                <div
                  className={`flex items-center justify-between rounded-xl border p-4 ${
                    verification.color === "GREEN"
                      ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-200"
                      : "border-rose-500/40 bg-rose-500/15 text-rose-200"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    {verification.color === "GREEN" ? (
                      <CheckCircle2 className="h-7 w-7 text-emerald-400 shrink-0" />
                    ) : (
                      <XCircle className="h-7 w-7 text-rose-400 shrink-0" />
                    )}
                    <div>
                      <p className="text-base font-extrabold tracking-wide">{verification.statusLabel}</p>
                      <p className="text-xs opacity-90">{verification.message}</p>
                    </div>
                  </div>
                  <span className="rounded-full bg-black/30 px-2.5 py-1 text-[11px] font-bold">
                    {verification.scanResult}
                  </span>
                </div>

                {verification.pass && (
                  <div className="rounded-xl border border-white/10 bg-slate-950 p-4">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={verification.pass.student.photoUrl}
                        alt={verification.pass.student.fullName}
                        className="h-28 w-24 rounded-xl border border-white/15 object-cover"
                      />
                      <div className="flex-1 space-y-1 text-xs">
                        <p className="text-lg font-bold text-white">{verification.pass.student.fullName}</p>
                        <p className="text-sky-300 font-semibold">
                          {verification.pass.categoryName} • {verification.pass.passCode}
                        </p>
                        <p className="text-slate-300">
                          {verification.pass.student.collegeName} ({verification.pass.student.department})
                        </p>
                        <p className="text-slate-400">
                          Roll: {verification.pass.student.rollNumber} • Mobile: {verification.pass.student.mobileNumber}
                        </p>
                        <p className="text-slate-400">
                          Payment: <strong>{verification.pass.paymentStatus}</strong> • Entry:{" "}
                          <strong>{verification.pass.entryStatus}</strong>
                        </p>
                      </div>
                    </div>

                    {verification.eligible && (
                      <div className="mt-5 flex flex-wrap gap-3">
                        <button
                          type="button"
                          disabled={acting || !online}
                          onClick={() => handleCheckInDecision("APPROVE")}
                          className="flex-1 rounded-xl bg-emerald-600 py-3 text-sm font-extrabold text-white hover:bg-emerald-500 disabled:opacity-40"
                        >
                          Approve Entry (Check In)
                        </button>
                        <button
                          type="button"
                          disabled={acting || !online}
                          onClick={() => handleCheckInDecision("REJECT")}
                          className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-5 py-3 text-sm font-bold text-rose-200 hover:bg-rose-500/25 disabled:opacity-40"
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

        {/* Recent Entry Logs */}
        <div className="rounded-2xl border border-white/10 bg-slate-900 p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-bold">Recent Gate Verification Logs</h2>
            <button
              type="button"
              onClick={loadHistory}
              className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-3 py-1 text-xs text-slate-300 hover:bg-white/5"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 text-slate-400">
                <tr>
                  <th className="py-2 pr-3">Time</th>
                  <th className="py-2 pr-3">Gate</th>
                  <th className="py-2 pr-3">Student</th>
                  <th className="py-2 pr-3">Pass ID</th>
                  <th className="py-2 pr-3">Result</th>
                  <th className="py-2">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {history?.logs.length ? (
                  history.logs.map((log) => (
                    <tr key={log.id}>
                      <td className="py-2.5 pr-3 text-slate-400">
                        {new Date(log.scannedAt).toLocaleTimeString("en-IN")}
                      </td>
                      <td className="py-2.5 pr-3">{log.gateId}</td>
                      <td className="py-2.5 pr-3 font-medium">
                        {log.pass?.registration.student.fullName ?? "Unknown"}
                      </td>
                      <td className="py-2.5 pr-3 font-mono">{log.pass?.passCode ?? "-"}</td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            log.scanResult === "APPROVED" || log.scanResult === "ENTRY_ELIGIBLE"
                              ? "bg-emerald-500/20 text-emerald-300"
                              : "bg-rose-500/20 text-rose-300"
                          }`}
                        >
                          {log.scanResult}
                        </span>
                      </td>
                      <td className="py-2.5">{log.actionTaken}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-slate-500">
                      No gate scan logs recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  );
}

export default function StaffDashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-slate-950 text-sm text-slate-400">
          Loading Staff Scanner...
        </div>
      }
    >
      <StaffScannerInner />
    </Suspense>
  );
}
