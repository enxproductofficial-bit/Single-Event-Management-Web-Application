"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  User,
  GraduationCap,
  Ticket,
  CheckCircle2,
  Upload,
  ArrowLeft,
  ArrowRight,
  Loader2,
  AlertCircle,
  CreditCard,
  Lock,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { DigitalPassCard, type DigitalPassProps } from "@/components/PassCard";
import {
  getCategoryLockReason,
  getLockedCategorySlugForYear,
  LOCKED_CATEGORY_SLUGS,
} from "@/lib/category-lock";
import {
  loadRazorpayScript,
  RAZORPAY_UPI_ONLY_CONFIG,
  syncPaymentWithRetry,
  type SyncedActivePass,
} from "@/lib/razorpay-checkout";

interface CategoryOption {
  id: string;
  slug: string;
  name: string;
  description: string;
  feeAmount: number;
  capacity: number;
  availableSlots: number;
  isActive: boolean;
  isAvailable: boolean;
}

interface EventInfo {
  id: string;
  name: string;
  logoUrl: string | null;
  eventDate: string;
  venue: string;
  instructions?: DigitalPassProps["event"]["instructions"];
  termsAndConditions: string;
  isRegistrationOpen: boolean;
  registrationDeadline: string;
  categories: CategoryOption[];
}

function RegisterFormInner() {
  const searchParams = useSearchParams();
  const preselectedCategory = searchParams.get("category") || "";

  const [event, setEvent] = useState<EventInfo | null>(null);
  const [loadingEvent, setLoadingEvent] = useState(true);
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5 | 6>(1);
  const [error, setError] = useState("");
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [paying, setPaying] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [issuedPassProps, setIssuedPassProps] = useState<DigitalPassProps | null>(null);

  const [createdReg, setCreatedReg] = useState<{
    id: string;
    registrationCode: string;
    feeSnapshot: number;
    category: { name: string };
  } | null>(null);

  const [form, setForm] = useState({
    fullName: "",
    photoKey: "",
    photoUrl: "",
    mobileNumber: "",
    email: "",
    gender: "",
    dateOfBirth: "",
    address: "",
    collegeName: "",
    department: "",
    academicYear: "First Year",
    className: "",
    division: "",
    rollNumber: "",
    studentIdCode: "",
    categoryId: preselectedCategory,
    termsAccepted: false,
    consentAccepted: false,
  });

  useEffect(() => {
    void loadRazorpayScript();
    fetch("/api/events/active")
      .then((r) => r.json())
      .then((data) => {
        if (data.event) {
          setEvent(data.event);
          const cats: CategoryOption[] = data.event.categories || [];
          const preCat = cats.find((c) => c.id === preselectedCategory && c.isAvailable);
          let initialYear = "First Year";
          if (preCat?.slug === LOCKED_CATEGORY_SLUGS.SECOND_THIRD_YEAR) {
            initialYear = "Second Year";
          } else if (preCat?.slug === LOCKED_CATEGORY_SLUGS.GUEST_STAFF) {
            initialYear = "Guest / Staff";
          }
          const requiredSlug = getLockedCategorySlugForYear(initialYear);
          const matchingCat =
            preCat ||
            cats.find((c) => c.isAvailable && (!requiredSlug || c.slug === requiredSlug)) ||
            cats.find((c) => c.isAvailable);
          setForm((prev) => ({
            ...prev,
            academicYear: initialYear,
            categoryId: matchingCat ? matchingCat.id : "",
          }));
        }
      })
      .catch(() => setError("Unable to load event information."))
      .finally(() => setLoadingEvent(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleAcademicYearChange(nextYear: string) {
    const requiredSlug = getLockedCategorySlugForYear(nextYear);
    const matched = event?.categories.find(
      (c) => c.isActive && c.isAvailable && (!requiredSlug || c.slug === requiredSlug)
    );
    setForm((prev) => ({
      ...prev,
      academicYear: nextYear,
      categoryId: matched ? matched.id : "",
    }));
  }

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    setUploadingPhoto(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("folder", "photos");
      const res = await fetch("/api/uploads/photo", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Upload failed");
      setForm((prev) => ({ ...prev, photoKey: data.key, photoUrl: data.url }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to upload photograph");
    } finally {
      setUploadingPhoto(false);
    }
  }

  function validateStep(targetStep: number): boolean {
    setError("");
    if (targetStep > 1) {
      if (!form.fullName.trim() || !form.mobileNumber.trim() || !form.email.trim() || !form.photoKey) {
        setError("Full Name, Profile Photograph, Mobile Number, and Email are mandatory.");
        return false;
      }
    }
    if (targetStep > 2) {
      if (!form.collegeName.trim() || !form.department.trim() || !form.className.trim() || !form.rollNumber.trim()) {
        setError("College Name, Department, Class, and Roll Number are mandatory.");
        return false;
      }
    }
    if (targetStep > 3) {
      const chosenCat = event?.categories.find((c) => c.id === form.categoryId);
      if (!chosenCat || !chosenCat.isAvailable) {
        setError("Please select an available registration category.");
        return false;
      }
      const lockMsg = getCategoryLockReason(chosenCat.slug, form.academicYear);
      if (lockMsg) {
        setError(lockMsg);
        return false;
      }
    }
    return true;
  }

  async function handleConfirmRegistration() {
    setError("");
    if (!form.termsAccepted || !form.consentAccepted) {
      setError("Please accept the event Terms & Conditions and Data Privacy Consent.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/registrations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Registration failed");
      setCreatedReg(data.registration);
      setStep(5);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit registration");
    } finally {
      setSubmitting(false);
    }
  }

  function applyPassToView(activePass?: SyncedActivePass | null): boolean {
    if (!activePass || !createdReg || !event) return false;
    setIssuedPassProps({
      pass: activePass,
      registrationCode: createdReg.registrationCode,
      categoryName: createdReg.category.name,
      event: {
        name: event.name,
        logoUrl: event.logoUrl,
        eventDate: event.eventDate,
        venue: event.venue,
        instructions: event.instructions ?? null,
      },
      student: {
        fullName: form.fullName,
        photoUrl: form.photoUrl,
        mobileNumber: form.mobileNumber,
        collegeName: form.collegeName,
        department: form.department,
        className: form.className,
        academicYear: form.academicYear,
      },
    });
    setStep(6);
    return true;
  }

  async function revealPassAfterSuccess(activePass?: SyncedActivePass | null) {
    if (applyPassToView(activePass)) return;
    if (!createdReg) return;
    const regDetailRes = await fetch(`/api/registrations/${createdReg.id}`);
    const regDetailData = await regDetailRes.json();
    if (regDetailRes.ok && regDetailData.registration?.activePass) {
      const reg = regDetailData.registration;
      setIssuedPassProps({
        pass: reg.activePass,
        registrationCode: reg.registrationCode,
        categoryName: reg.category.name,
        event: reg.event,
        student: reg.student,
      });
      setStep(6);
    }
  }

  async function handleCheckPendingStatus(delaysMs?: number[]) {
    if (!createdReg) return;
    setError("");
    setPaying(true);
    setStatusMessage("Checking UPI payment confirmation with Razorpay...");
    try {
      const syncData = await syncPaymentWithRetry(createdReg.id, {
        delaysMs,
        onAttempt: (attempt, total) => {
          setStatusMessage(
            attempt === 1
              ? "Confirming UPI payment with Razorpay..."
              : `Confirming UPI payment with Razorpay (attempt ${attempt}/${total})...`
          );
        },
      });

      if (syncData.ok && syncData.status === "SUCCESSFUL") {
        await revealPassAfterSuccess(syncData.activePass);
      } else if (syncData.ok && syncData.status === "FAILED" && syncData.failureReason) {
        setError(syncData.failureReason);
      } else if (syncData.inProgress || syncData.status === "PENDING") {
        setError(
          "Your UPI payment is still pending confirmation at the bank. Wait a few seconds and click \"Already Paid? Check Status\"."
        );
      } else if (delaysMs?.length === 1) {
        setError("No completed payment received yet. Click Pay Now to pay via UPI.");
      }
    } finally {
      setStatusMessage("");
      setPaying(false);
    }
  }

  async function handleStartRazorpayPayment() {
    if (!createdReg) return;
    setError("");
    setStatusMessage("Preparing Razorpay UPI checkout...");
    setPaying(true);
    try {
      const [orderRes, loaded] = await Promise.all([
        fetch("/api/payments/create-order", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ registrationId: createdReg.id }),
        }),
        loadRazorpayScript(),
      ]);
      const orderData = await orderRes.json();
      if (!orderRes.ok) {
        throw new Error(orderData.error || "Failed to initialize payment");
      }
      if (!loaded || !window.Razorpay) {
        throw new Error("Razorpay Checkout script failed to load. Check internet connection.");
      }

      setStatusMessage("");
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
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          setStatusMessage("Verifying payment & issuing your QR pass...");
          const verifyRes = await fetch("/api/payments/verify", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              registrationId: createdReg.id,
              razorpayOrderId: response.razorpay_order_id,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySignature: response.razorpay_signature,
            }),
          });
          const verifyData = await verifyRes.json();
          if (!verifyRes.ok) {
            setStatusMessage("");
            setError(verifyData.error || "Payment verification failed");
            setPaying(false);
            return;
          }
          await revealPassAfterSuccess(verifyData.activePass);
          setStatusMessage("");
          setPaying(false);
        },
        modal: {
          ondismiss: async () => {
            await handleCheckPendingStatus([500, 2500, 4000, 5000]);
          },
        },
      });

      rzp.on?.("payment.failed", async (resp: unknown) => {
        const errResp = resp as { error?: { description?: string } };
        const fallbackMsg = errResp?.error?.description || "Payment failed at Razorpay. Please try again.";
        setStatusMessage("Checking UPI payment confirmation...");
        try {
          const syncData = await syncPaymentWithRetry(createdReg.id, {
            delaysMs: [500, 2500, 4000],
          });
          if (syncData.ok && syncData.status === "SUCCESSFUL") {
            await revealPassAfterSuccess(syncData.activePass);
            return;
          }
          setError(syncData.failureReason || fallbackMsg);
        } catch {
          setError(fallbackMsg);
        } finally {
          setStatusMessage("");
          setPaying(false);
        }
      });

      rzp.open();
    } catch (err) {
      setStatusMessage("");
      setError(err instanceof Error ? err.message : "Unable to start Razorpay checkout");
      setPaying(false);
    }
  }

  const selectedCategory = event?.categories.find((c) => c.id === form.categoryId);

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar eventName={event?.name} logoUrl={event?.logoUrl} />

      <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        {loadingEvent ? (
          <div className="flex items-center justify-center py-20 text-sm text-slate-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading registration form...
          </div>
        ) : !event ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
            <p className="font-semibold text-slate-800">Registration portal is unavailable.</p>
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            <div className="mb-6">
              <h1 className="text-2xl font-bold text-slate-900">Student Event Registration</h1>
              <p className="mt-1 text-sm text-slate-500">{event.name}</p>

              {/* Stepper */}
              <div className="mt-6 grid grid-cols-4 gap-2">
                {[
                  { num: 1, label: "Personal", icon: User },
                  { num: 2, label: "Academic", icon: GraduationCap },
                  { num: 3, label: "Category", icon: Ticket },
                  { num: 4, label: "Confirm", icon: CheckCircle2 },
                ].map((s) => {
                  const Icon = s.icon;
                  const active = step === s.num;
                  const done = step > s.num;
                  return (
                    <div
                      key={s.num}
                      className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold ${
                        active
                          ? "border-indigo-600 bg-indigo-50 text-indigo-700"
                          : done
                            ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                            : "border-slate-200 bg-slate-50 text-slate-400"
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{s.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {error && (
              <div className="mb-5 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* STEP 1 */}
            {step === 1 && (
              <div className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700">Full Name *</label>
                    <input
                      type="text"
                      value={form.fullName}
                      onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                      placeholder="e.g. Aarav Sharma"
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700">Mobile Number *</label>
                    <input
                      type="tel"
                      value={form.mobileNumber}
                      onChange={(e) => setForm({ ...form, mobileNumber: e.target.value })}
                      placeholder="+91 9876543210"
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700">Email Address *</label>
                    <input
                      type="email"
                      value={form.email}
                      onChange={(e) => setForm({ ...form, email: e.target.value })}
                      placeholder="student@college.edu"
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700">Gender</label>
                    <select
                      value={form.gender}
                      onChange={(e) => setForm({ ...form, gender: e.target.value })}
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none"
                    >
                      <option value="">Select Gender</option>
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Other">Other</option>
                      <option value="Prefer not to say">Prefer not to say</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700">Date of Birth</label>
                    <input
                      type="date"
                      value={form.dateOfBirth}
                      onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })}
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700">Address</label>
                    <input
                      type="text"
                      value={form.address}
                      onChange={(e) => setForm({ ...form, address: e.target.value })}
                      placeholder="City / Hostel / Residential Address"
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700">
                      Profile Photograph * (JPEG, PNG, or WebP, max 5 MB)
                    </label>
                    <div className="mt-1.5 flex items-center gap-4">
                      {form.photoUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={form.photoUrl}
                          alt="Uploaded preview"
                          className="h-20 w-20 rounded-xl border border-slate-200 object-cover"
                        />
                      ) : (
                        <div className="flex h-20 w-20 items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 text-xs text-slate-400">
                          Photo
                        </div>
                      )}
                      <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50">
                        {uploadingPhoto ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Upload className="h-4 w-4 text-indigo-600" />
                        )}
                        {uploadingPhoto ? "Uploading..." : form.photoUrl ? "Change Photograph" : "Upload Photograph"}
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={handlePhotoUpload}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>
                </div>

                <div className="flex justify-end pt-4">
                  <button
                    type="button"
                    onClick={() => validateStep(2) && setStep(2)}
                    className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
                  >
                    Next: Academic Info <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}

            {/* STEP 2 */}
            {step === 2 && (
              <div className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700">
                      {form.academicYear === "Guest / Staff" ? "College / Organization *" : "College Name *"}
                    </label>
                    <input
                      type="text"
                      value={form.collegeName}
                      onChange={(e) => setForm({ ...form, collegeName: e.target.value })}
                      placeholder="e.g. Shreeyash College of Engineering & Technology"
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      {form.academicYear === "Guest / Staff" ? "Department / Role *" : "Department *"}
                    </label>
                    <input
                      type="text"
                      value={form.department}
                      onChange={(e) => setForm({ ...form, department: e.target.value })}
                      placeholder={form.academicYear === "Guest / Staff" ? "e.g. Faculty / Admin / Guest" : "e.g. Computer Engineering"}
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700">Academic Year / Role *</label>
                    <select
                      value={form.academicYear}
                      onChange={(e) => handleAcademicYearChange(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none"
                    >
                      <option value="First Year">1st Year Student (Locked to ₹99)</option>
                      <option value="Second Year">2nd Year Student (Locked to ₹149)</option>
                      <option value="Third Year">3rd Year Student (Locked to ₹149)</option>
                      <option value="Guest / Staff">Guest / Staff (Locked to ₹249)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      {form.academicYear === "Guest / Staff" ? "Designation / Guest Type *" : "Class *"}
                    </label>
                    <input
                      type="text"
                      value={form.className}
                      onChange={(e) => setForm({ ...form, className: e.target.value })}
                      placeholder={form.academicYear === "Guest / Staff" ? "e.g. Professor / Alumni / Guest" : "e.g. FE-CS / SY-CS / TY-CS"}
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700">Division (Optional)</label>
                    <input
                      type="text"
                      value={form.division}
                      onChange={(e) => setForm({ ...form, division: e.target.value })}
                      placeholder="e.g. A"
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      {form.academicYear === "Guest / Staff" ? "Staff Code / ID Number *" : "Roll Number *"}
                    </label>
                    <input
                      type="text"
                      value={form.rollNumber}
                      onChange={(e) => setForm({ ...form, rollNumber: e.target.value })}
                      placeholder={form.academicYear === "Guest / Staff" ? "e.g. STF-102 or GUEST" : "e.g. 2026CS042"}
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700">Student ID (Optional)</label>
                    <input
                      type="text"
                      value={form.studentIdCode}
                      onChange={(e) => setForm({ ...form, studentIdCode: e.target.value })}
                      placeholder="College ID Card No."
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex justify-between pt-4">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <ArrowLeft className="h-4 w-4" /> Back
                  </button>
                  <button
                    type="button"
                    onClick={() => validateStep(3) && setStep(3)}
                    className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
                  >
                    Next: Category <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}

            {/* STEP 3 */}
            {step === 3 && (
              <div className="space-y-4">
                <div className="flex items-start gap-2.5 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-xs text-indigo-900">
                  <Lock className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
                  <div>
                    <p className="font-bold">
                      Payment Tier Locked for {form.academicYear}
                    </p>
                    <p className="mt-0.5 text-indigo-800">
                      Only the matching category for your selected Academic Year / Role is unlocked. Change your Academic Year / Role in Step 2 if needed.
                    </p>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  {event.categories
                    .filter((c) => c.isActive)
                    .map((cat) => {
                      const lockReason = getCategoryLockReason(cat.slug, form.academicYear);
                      const selectable = cat.isAvailable && !lockReason;
                      const selected = form.categoryId === cat.id && selectable;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          disabled={!selectable}
                          onClick={() => selectable && setForm({ ...form, categoryId: cat.id })}
                          className={`rounded-2xl border p-4 text-left transition ${
                            !selectable
                              ? "cursor-not-allowed border-slate-200 bg-slate-100 opacity-55"
                              : selected
                                ? "border-indigo-600 bg-indigo-50/70 ring-2 ring-indigo-600/20"
                                : "border-slate-200 bg-white hover:border-indigo-300"
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-slate-900">{cat.name}</span>
                            <span className="text-lg font-extrabold text-indigo-700">
                              ₹{cat.feeAmount.toLocaleString("en-IN")}
                            </span>
                          </div>
                          <p className="mt-1.5 text-xs text-slate-600">{cat.description}</p>
                          {lockReason ? (
                            <p className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-slate-500">
                              <Lock className="h-3.5 w-3.5" /> {lockReason}
                            </p>
                          ) : (
                            <p className="mt-2 text-xs font-semibold text-emerald-700">
                              {cat.isAvailable
                                ? `Unlocked for ${form.academicYear} • Available`
                                : "Full / Unavailable"}
                            </p>
                          )}
                        </button>
                      );
                    })}
                </div>

                {selectedCategory && (
                  <div className="flex items-center justify-between rounded-xl bg-slate-900 px-5 py-3.5 text-white">
                    <span className="text-sm font-medium">Total Payable Amount ({selectedCategory.name})</span>
                    <span className="text-xl font-extrabold">
                      ₹{selectedCategory.feeAmount.toLocaleString("en-IN")}
                    </span>
                  </div>
                )}

                <div className="flex justify-between pt-4">
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <ArrowLeft className="h-4 w-4" /> Back
                  </button>
                  <button
                    type="button"
                    onClick={() => validateStep(4) && setStep(4)}
                    className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
                  >
                    Review & Confirm <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}

            {/* STEP 4 */}
            {step === 4 && (
              <div className="space-y-5">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="flex items-center gap-4">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={form.photoUrl}
                      alt={form.fullName}
                      className="h-16 w-16 rounded-xl border border-slate-200 object-cover"
                    />
                    <div>
                      <p className="text-base font-bold text-slate-900">{form.fullName}</p>
                      <p className="text-xs text-slate-600">
                        {form.email} • {form.mobileNumber}
                      </p>
                      <p className="text-xs text-slate-600">
                        {form.collegeName} — {form.department} ({form.className}, Roll: {form.rollNumber})
                      </p>
                    </div>
                  </div>
                </div>

                {selectedCategory && (
                  <div className="flex items-center justify-between rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm">
                    <span className="font-semibold text-indigo-950">
                      Selected Category: {selectedCategory.name}
                    </span>
                    <span className="font-extrabold text-indigo-700">
                      ₹{selectedCategory.feeAmount.toLocaleString("en-IN")}
                    </span>
                  </div>
                )}

                <label className="flex items-start gap-2.5 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={form.termsAccepted}
                    onChange={(e) => setForm({ ...form, termsAccepted: e.target.checked })}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600"
                  />
                  <span>
                    I have verified all personal and academic details and accept the official event Terms & Conditions.
                  </span>
                </label>

                <label className="flex items-start gap-2.5 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={form.consentAccepted}
                    onChange={(e) => setForm({ ...form, consentAccepted: e.target.checked })}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600"
                  />
                  <span>
                    I consent to the storage of my photograph and registration details for pass issuance and gate security verification.
                  </span>
                </label>

                <div className="flex justify-between pt-4">
                  <button
                    type="button"
                    onClick={() => setStep(3)}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <ArrowLeft className="h-4 w-4" /> Back
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleConfirmRegistration}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-2.5 text-sm font-bold text-white shadow hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                    Save Details &amp; Proceed to Pay
                  </button>
                </div>
              </div>
            )}

            {/* STEP 5: Checkout */}
            {step === 5 && createdReg && (
              <div className="space-y-5 text-center py-4">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-amber-100 text-amber-700">
                  <CreditCard className="h-7 w-7" />
                </div>
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-amber-700">
                    Payment Required • Digital Pass Locked
                  </p>
                  <h2 className="mt-1 text-2xl font-extrabold text-slate-900">
                    {createdReg.registrationCode}
                  </h2>
                  <p className="mt-1 text-sm text-slate-600">
                    Category: <strong>{createdReg.category.name}</strong> • Payable:{" "}
                    <strong>₹{createdReg.feeSnapshot.toLocaleString("en-IN")}</strong>
                  </p>
                  <p className="mt-2 text-xs text-slate-500">
                    Your digital QR pass will be issued only after Razorpay payment succeeds.
                  </p>
                </div>

                {statusMessage && (
                  <div className="mx-auto max-w-md rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs font-semibold text-blue-800">
                    {statusMessage}
                  </div>
                )}

                <div className="flex flex-wrap justify-center gap-3 pt-2">
                  <button
                    type="button"
                    disabled={paying}
                    onClick={handleStartRazorpayPayment}
                    className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-3 text-sm font-bold text-white shadow-lg hover:bg-indigo-700 disabled:opacity-50"
                  >
                    {paying ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <CreditCard className="h-4 w-4" />
                    )}
                    Pay Now via Razorpay
                  </button>
                  <button
                    type="button"
                    disabled={paying}
                    onClick={() => void handleCheckPendingStatus([0])}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    Already Paid? Check Status
                  </button>
                </div>
              </div>
            )}

            {/* STEP 6: Digital Pass Issued */}
            {step === 6 && issuedPassProps && (
              <div className="space-y-6 py-2">
                <div className="text-center">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">
                    <CheckCircle2 className="h-4 w-4" /> Payment Verified & Pass Generated
                  </span>
                  <h2 className="mt-2 text-xl font-extrabold text-slate-900">
                    Your Digital Entry Pass is Ready
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Download your printable PDF pass below or present this QR code at the entry gate.
                  </p>
                </div>

                <DigitalPassCard {...issuedPassProps} />
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-500">
          Loading registration wizard...
        </div>
      }
    >
      <RegisterFormInner />
    </Suspense>
  );
}
