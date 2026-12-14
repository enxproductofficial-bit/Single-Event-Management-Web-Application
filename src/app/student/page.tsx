"use client";

import { useEffect, useState } from "react";
import {
  KeyRound,
  LogOut,
  CreditCard,
  RefreshCw,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Lock,
  Edit3,
  Save,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { DigitalPassCard } from "@/components/PassCard";
import {
  loadRazorpayScript,
  RAZORPAY_UPI_ONLY_CONFIG,
  syncPaymentWithRetry,
} from "@/lib/razorpay-checkout";

interface StudentRegistrationData {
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
  };
  category: { id: string; name: string; feeAmount: number };
  event: {
    name: string;
    logoUrl: string | null;
    eventDate: string;
    venue: string;
    instructions: {
      reportingTime: string;
      entryTiming: string;
      studentIdRequirement: string;
      nonTransferablePolicy: string;
      oneTimeEntryPolicy: string;
      prohibitedItems: string;
      dressCode: string;
      emergencyContact: string;
      organizerContact: string;
      generalGuidelines: string;
    } | null;
  };
  payments: {
    id: string;
    internalPaymentId: string;
    amount: number;
    status: string;
    failureReason?: string | null;
    paidAt: string | null;
  }[];
  activePass: {
    id: string;
    passCode: string;
    status: string;
    entryStatus: string;
    version: number;
    qrDataUrl: string | null;
  } | null;
}

export default function StudentPortalPage() {
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [registration, setRegistration] = useState<StudentRegistrationData | null>(null);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  // OTP login state
  const [identifier, setIdentifier] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [devOtpHint, setDevOtpHint] = useState("");
  const [authBusy, setAuthBusy] = useState(false);

  // Edit profile state
  const [editing, setEditing] = useState(false);
  const [editFields, setEditFields] = useState({
    fullName: "",
    collegeName: "",
    department: "",
    className: "",
  });

  async function loadCurrentRegistration() {
    setCheckingAuth(true);
    try {
      const meRes = await fetch("/api/auth/me");
      const meData = await meRes.json();
      if (meData.user?.role === "STUDENT" && meData.user?.registrationId) {
        const regRes = await fetch(`/api/registrations/${meData.user.registrationId}`);
        const regData = await regRes.json();
        if (regRes.ok && regData.registration) {
          setRegistration(regData.registration);
          setEditFields({
            fullName: regData.registration.student.fullName,
            collegeName: regData.registration.student.collegeName,
            department: regData.registration.student.department,
            className: regData.registration.student.className,
          });
        }
      } else {
        setRegistration(null);
      }
    } catch {
      setError("Failed to verify session");
    } finally {
      setCheckingAuth(false);
    }
  }

  useEffect(() => {
    void loadRazorpayScript();
    let active = true;
    (async () => {
      try {
        const meRes = await fetch("/api/auth/me");
        const meData = await meRes.json();
        if (!active) return;
        if (meData.user?.role === "STUDENT" && meData.user?.registrationId) {
          const regRes = await fetch(`/api/registrations/${meData.user.registrationId}`);
          const regData = await regRes.json();
          if (active && regRes.ok && regData.registration) {
            setRegistration(regData.registration);
            setEditFields({
              fullName: regData.registration.student.fullName,
              collegeName: regData.registration.student.collegeName,
              department: regData.registration.student.department,
              className: regData.registration.student.className,
            });
          }
        } else if (active) {
          setRegistration(null);
        }
      } catch {
        if (active) setError("Failed to verify session");
      } finally {
        if (active) setCheckingAuth(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  async function handleRequestOtp(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setInfo("");
    setAuthBusy(true);
    try {
      const res = await fetch("/api/auth/request-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to send OTP");
      setOtpSent(true);
      setInfo(`OTP sent to ${data.emailMasked}. Valid for 10 minutes.`);
      if (data.devOtpHint) setDevOtpHint(data.devOtpHint);
    } catch (err) {
      setError(err instanceof Error ? err.message : "OTP request failed");
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setAuthBusy(true);
    try {
      const res = await fetch("/api/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier, otp: otpCode }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Invalid OTP");
      await loadCurrentRegistration();
    } catch (err) {
      setError(err instanceof Error ? err.message : "OTP verification failed");
    } finally {
      setAuthBusy(false);
    }
  }

  async function handlePayNow() {
    if (!registration) return;
    setError("");
    try {
      const [orderRes, loaded] = await Promise.all([
        fetch("/api/payments/create-order", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ registrationId: registration.id }),
        }),
        loadRazorpayScript(),
      ]);
      const orderData = await orderRes.json();
      if (!orderRes.ok) throw new Error(orderData.error || "Unable to initiate Razorpay order");
      if (!loaded || !window.Razorpay) {
        throw new Error("Razorpay Checkout script failed to load. Check internet connection.");
      }

      const rzp = new window.Razorpay({
        key: orderData.keyId,
        amount: orderData.amount,
        currency: orderData.currency,
        name: orderData.eventName,
        description: `Registration ${orderData.registrationCode}`,
        image: `${window.location.origin}/images/antyodaya-2026-logo.jpg`,
        order_id: orderData.razorpayOrderId,
        prefill: orderData.prefill,
        config: RAZORPAY_UPI_ONLY_CONFIG,
        theme: { color: "#4F46E5" },
        handler: async (resp: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          const vRes = await fetch("/api/payments/verify", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              registrationId: registration.id,
              razorpayOrderId: resp.razorpay_order_id,
              razorpayPaymentId: resp.razorpay_payment_id,
              razorpaySignature: resp.razorpay_signature,
            }),
          });
          const vData = await vRes.json();
          if (!vRes.ok) {
            setError(vData.error || "Payment verification failed");
            return;
          }
          setInfo("Payment verified and digital pass generated!");
          if (vData.activePass) {
            setRegistration((prev) =>
              prev ? { ...prev, status: "PAID", activePass: vData.activePass } : prev
            );
          } else {
            await loadCurrentRegistration();
          }
        },
        modal: {
          ondismiss: async () => {
            await handleSyncPayment(false, undefined, [500, 2500, 4000]);
          },
        },
      });
      rzp.on?.("payment.failed", async (resp: unknown) => {
        const errResp = resp as { error?: { description?: string } };
        await handleSyncPayment(false, errResp?.error?.description, [500, 2500]);
      });
      rzp.open();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Payment error");
    }
  }

  async function handleSyncPayment(
    showNotFoundMsg = true,
    fallbackError?: string,
    delaysMs?: number[]
  ) {
    if (!registration) return;
    setError("");
    try {
      const data = await syncPaymentWithRetry(registration.id, {
        delaysMs: delaysMs ?? [0],
      });
      if (data.ok && data.status === "SUCCESSFUL") {
        setInfo(`Payment verified and digital pass ${data.passCode} is ready!`);
        if (data.activePass) {
          setRegistration((prev) =>
            prev ? { ...prev, status: "PAID", activePass: data.activePass! } : prev
          );
        } else {
          await loadCurrentRegistration();
        }
        return;
      }
      if (data.ok && data.status === "FAILED") {
        setError(data.failureReason || fallbackError || "Payment failed at Razorpay.");
        await loadCurrentRegistration();
        return;
      }
      if (fallbackError) {
        setError(fallbackError);
      } else if (showNotFoundMsg && data.message) {
        setInfo(data.message);
      }
    } catch {
      if (fallbackError) setError(fallbackError);
    }
  }

  async function handleSaveProfile() {
    if (!registration) return;
    setError("");
    try {
      const res = await fetch(`/api/registrations/${registration.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editFields),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update profile");
      setEditing(false);
      setInfo("Profile updated successfully.");
      await loadCurrentRegistration();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Profile update failed");
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setRegistration(null);
    setOtpSent(false);
    setOtpCode("");
  }

  const latestPayment = registration?.payments[0] ?? null;
  const canEdit = registration ? registration.status !== "PAID" || registration.profileEditUnlocked : false;

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar eventName={registration?.event.name} logoUrl={registration?.event.logoUrl} />

      <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
        {checkingAuth ? (
          <div className="flex items-center justify-center py-20 text-sm text-slate-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading student portal...
          </div>
        ) : !registration ? (
          <div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <KeyRound className="h-5 w-5" />
            </div>
            <h1 className="mt-4 text-xl font-bold text-slate-900">Student Portal Access</h1>
            <p className="mt-1 text-xs text-slate-500">
              Sign in securely with your registered email or mobile number via 6-digit OTP to view your payment status and download your QR pass.
            </p>

            {error && (
              <div className="mt-4 flex items-start gap-2 rounded-xl bg-rose-50 p-3 text-xs text-rose-700">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}
            {info && (
              <div className="mt-4 rounded-xl bg-emerald-50 p-3 text-xs text-emerald-700">{info}</div>
            )}
            {devOtpHint && (
              <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                Local Dev Mode (SMTP unconfigured): Use OTP <strong>{devOtpHint}</strong>
              </div>
            )}

            {!otpSent ? (
              <form onSubmit={handleRequestOtp} className="mt-5 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Registered Email or Mobile Number
                  </label>
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="student@college.edu or +919876543210"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {authBusy ? "Sending OTP..." : "Send Verification OTP"}
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyOtp} className="mt-5 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">6-Digit OTP</label>
                  <input
                    type="text"
                    required
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    placeholder="Enter 6-digit code"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-center font-mono text-lg tracking-widest focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {authBusy ? "Verifying..." : "Verify & Open Profile"}
                </button>
              </form>
            )}
          </div>
        ) : (
          <div className="space-y-6">
            {error && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}
            {info && (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{info}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex items-center gap-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={registration.student.photoUrl}
                  alt={registration.student.fullName}
                  className="h-16 w-16 rounded-2xl border border-slate-200 object-cover"
                />
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-xl font-bold text-slate-900">{registration.student.fullName}</h1>
                    <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-bold text-indigo-700">
                      {registration.registrationCode}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">
                    {registration.category.name} • Fee: ₹{registration.feeSnapshot.toLocaleString("en-IN")} • Status:{" "}
                    <strong>{registration.status}</strong>
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={loadCurrentRegistration}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Refresh Status
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <LogOut className="h-3.5 w-3.5" /> Sign Out
                </button>
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-12">
              {/* Left column: Profile & Payment */}
              <div className="space-y-6 lg:col-span-6">
                <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <h2 className="text-sm font-bold text-slate-900">Registration & Payment Status</h2>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                        registration.status === "PAID"
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-amber-50 text-amber-700"
                      }`}
                    >
                      {latestPayment?.status ?? "UNPAID"}
                    </span>
                  </div>

                  {registration.status !== "PAID" && registration.status !== "CANCELLED" && registration.status !== "REFUNDED" ? (
                    <div className="mt-4 space-y-3">
                      <p className="text-xs text-slate-600">
                        Complete payment of <strong>₹{registration.feeSnapshot.toLocaleString("en-IN")}</strong> via Razorpay to automatically generate your digital & PDF QR pass.
                      </p>
                      {latestPayment?.failureReason && (
                        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                          Last Razorpay Error: {latestPayment.failureReason}
                        </div>
                      )}
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={handlePayNow}
                          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-bold text-white shadow hover:bg-indigo-700"
                        >
                          <CreditCard className="h-4 w-4" />
                          Pay ₹{registration.feeSnapshot.toLocaleString("en-IN")} Now
                        </button>
                        {latestPayment && (
                          <button
                            type="button"
                            onClick={() => void handleSyncPayment(true)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <RefreshCw className="h-3.5 w-3.5" /> Verify Payment
                          </button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="mt-4 space-y-1 text-xs text-slate-600">
                      <p>
                        Internal Payment Ref: <strong>{latestPayment?.internalPaymentId ?? "-"}</strong>
                      </p>
                      <p>
                        Amount Paid: <strong>₹{(latestPayment?.amount ?? registration.feeSnapshot).toLocaleString("en-IN")}</strong>
                      </p>
                    </div>
                  )}
                </div>

                {/* Profile Details */}
                <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <h2 className="text-sm font-bold text-slate-900">Student Profile Details</h2>
                    {canEdit ? (
                      editing ? (
                        <button
                          type="button"
                          onClick={handleSaveProfile}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1 text-xs font-semibold text-white"
                        >
                          <Save className="h-3.5 w-3.5" /> Save
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setEditing(true)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-700"
                        >
                          <Edit3 className="h-3.5 w-3.5" /> Edit
                        </button>
                      )
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-400">
                        <Lock className="h-3.5 w-3.5" /> Locked after payment
                      </span>
                    )}
                  </div>

                  {editing ? (
                    <div className="mt-4 space-y-3 text-sm">
                      <input
                        value={editFields.fullName}
                        onChange={(e) => setEditFields({ ...editFields, fullName: e.target.value })}
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                        placeholder="Full Name"
                      />
                      <input
                        value={editFields.collegeName}
                        onChange={(e) => setEditFields({ ...editFields, collegeName: e.target.value })}
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                        placeholder="College Name"
                      />
                      <input
                        value={editFields.department}
                        onChange={(e) => setEditFields({ ...editFields, department: e.target.value })}
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                        placeholder="Department"
                      />
                      <input
                        value={editFields.className}
                        onChange={(e) => setEditFields({ ...editFields, className: e.target.value })}
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                        placeholder="Class"
                      />
                    </div>
                  ) : (
                    <dl className="mt-4 grid grid-cols-2 gap-3 text-xs">
                      <div>
                        <dt className="text-slate-400">Email</dt>
                        <dd className="font-semibold text-slate-800">{registration.student.email}</dd>
                      </div>
                      <div>
                        <dt className="text-slate-400">Mobile</dt>
                        <dd className="font-semibold text-slate-800">{registration.student.mobileNumber}</dd>
                      </div>
                      <div>
                        <dt className="text-slate-400">College</dt>
                        <dd className="font-semibold text-slate-800">{registration.student.collegeName}</dd>
                      </div>
                      <div>
                        <dt className="text-slate-400">Department</dt>
                        <dd className="font-semibold text-slate-800">{registration.student.department}</dd>
                      </div>
                      <div>
                        <dt className="text-slate-400">Class / Year</dt>
                        <dd className="font-semibold text-slate-800">
                          {registration.student.className} ({registration.student.academicYear})
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-400">Roll Number</dt>
                        <dd className="font-semibold text-slate-800">{registration.student.rollNumber}</dd>
                      </div>
                    </dl>
                  )}
                </div>
              </div>

              {/* Right column: Digital Pass */}
              <div className="lg:col-span-6">
                {registration.activePass ? (
                  <DigitalPassCard
                    pass={registration.activePass}
                    registrationCode={registration.registrationCode}
                    categoryName={registration.category.name}
                    event={registration.event}
                    student={registration.student}
                  />
                ) : (
                  <div className="flex h-full min-h-[260px] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
                    <Lock className="h-8 w-8 text-slate-300" />
                    <h3 className="mt-3 text-sm font-bold text-slate-800">Digital Pass Not Issued Yet</h3>
                    <p className="mt-1 max-w-xs text-xs text-slate-500">
                      Passes are generated automatically only after verified Razorpay payment. Complete payment on the left to unlock your mobile & PDF QR pass.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
