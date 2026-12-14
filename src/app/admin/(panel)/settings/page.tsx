"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Save, Download, ArrowRight, RotateCcw } from "lucide-react";
import { ToastBanner } from "@/components/admin/AdminUi";

interface EventSettingsForm {
  id: string;
  name: string;
  tagline: string;
  description: string;
  logoUrl: string;
  bannerUrl: string;
  eventDate: string;
  venue: string;
  registrationUrl: string;
  registrationDeadline: string;
  isRegistrationOpen: boolean;
  termsAndConditions: string;
  organizerName: string;
  organizerEmail: string;
  organizerPhone: string;
  emergencyContact: string;
  emailEnabled: boolean;
  whatsappEnabled: boolean;
  retentionDays: number;
  razorpayConfigured?: boolean;
  registrationQrDataUrl?: string;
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
  };
}

function toLocalDateTimeInput(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function AdminSettingsPage() {
  const [form, setForm] = useState<EventSettingsForm | null>(null);
  const [saving, setSaving] = useState(false);
  const [resetConfirmText, setResetConfirmText] = useState("");
  const [resetPassword, setResetPassword] = useState("");
  const [resetting, setResetting] = useState(false);
  const [toast, setToast] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  useEffect(() => {
    fetch("/api/events/settings")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d?.event) return;
        const ev = d.event;
        setForm({
          ...ev,
          tagline: ev.tagline || "",
          logoUrl: ev.logoUrl || "",
          bannerUrl: ev.bannerUrl || "",
          eventDate: toLocalDateTimeInput(ev.eventDate),
          registrationDeadline: toLocalDateTimeInput(ev.registrationDeadline),
          instructions: ev.instructions || {
            reportingTime: "",
            entryTiming: "",
            studentIdRequirement: "",
            nonTransferablePolicy: "",
            oneTimeEntryPolicy: "",
            prohibitedItems: "",
            dressCode: "",
            emergencyContact: "",
            organizerContact: "",
            generalGuidelines: "",
          },
        });
      });
  }, []);

  async function handleUploadAsset(file: File, field: "logoUrl" | "bannerUrl") {
    const fd = new FormData();
    fd.append("file", file);
    fd.append("folder", "events");
    const res = await fetch("/api/uploads/photo", { method: "POST", body: fd });
    const d = await res.json();
    if (!res.ok) {
      setToast({ type: "err", msg: d.error || "Upload failed" });
      return;
    }
    setForm((prev) => (prev ? { ...prev, [field]: d.url } : prev));
    setToast({ type: "ok", msg: "Image uploaded. Save Settings to persist." });
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    try {
      const res = await fetch("/api/admin/event", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          eventDate: new Date(form.eventDate).toISOString(),
          registrationDeadline: new Date(form.registrationDeadline).toISOString(),
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        setToast({ type: "err", msg: d.error || "Failed to save settings" });
        return;
      }
      setToast({ type: "ok", msg: "Event settings and pass instructions updated." });
    } finally {
      setSaving(false);
    }
  }

  async function handleResetRegistrations() {
    if (!resetConfirmText || !resetPassword) {
      setToast({ type: "err", msg: 'Enter "RESET FR26-000001" and your Super Admin password.' });
      return;
    }
    setResetting(true);
    try {
      const res = await fetch("/api/admin/reset-registrations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          confirmText: resetConfirmText,
          password: resetPassword,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        setToast({ type: "err", msg: d.error || "Failed to reset test data" });
        return;
      }
      setResetConfirmText("");
      setResetPassword("");
      setToast({
        type: "ok",
        msg: "All registration, payment, pass, and entry test records cleared. Next registration will start at FR26-000001.",
      });
    } finally {
      setResetting(false);
    }
  }

  if (!form) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
        Loading event settings...
      </div>
    );
  }

  return (
    <div className="space-y-6">
    <form onSubmit={handleSave} className="space-y-6">
      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div>
          <h2 className="text-base font-bold text-[#0B192C]">Event & Portal Configuration</h2>
          <p className="text-xs text-slate-500">
            Razorpay Status:{" "}
            <strong className={form.razorpayConfigured ? "text-emerald-700" : "text-amber-700"}>
              {form.razorpayConfigured ? "Configured" : "Keys missing in .env"}
            </strong>
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            href="/admin/categories"
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Category Settings <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" /> {saving ? "Saving..." : "Save Event Settings"}
          </button>
        </div>
      </div>

      {/* Core Event Details */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-8">
          <h3 className="text-sm font-bold text-[#0B192C]">General Event Details</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="text-xs font-semibold text-slate-700">Event Name</label>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700">Tagline</label>
              <input
                value={form.tagline}
                onChange={(e) => setForm({ ...form, tagline: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700">Event Date & Time</label>
              <input
                type="datetime-local"
                required
                value={form.eventDate}
                onChange={(e) => setForm({ ...form, eventDate: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700">Registration Deadline</label>
              <input
                type="datetime-local"
                required
                value={form.registrationDeadline}
                onChange={(e) => setForm({ ...form, registrationDeadline: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700">Venue</label>
              <input
                required
                value={form.venue}
                onChange={(e) => setForm({ ...form, venue: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700">Configurable Registration URL</label>
              <input
                required
                value={form.registrationUrl}
                onChange={(e) => setForm({ ...form, registrationUrl: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700">Event Logo Upload</label>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => e.target.files?.[0] && void handleUploadAsset(e.target.files[0], "logoUrl")}
                className="mt-1 w-full text-xs"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700">Event Banner Upload</label>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => e.target.files?.[0] && void handleUploadAsset(e.target.files[0], "bannerUrl")}
                className="mt-1 w-full text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="text-xs font-semibold text-slate-700">Description</label>
              <textarea
                rows={3}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="text-xs font-semibold text-slate-700">Terms & Conditions</label>
              <textarea
                rows={3}
                value={form.termsAndConditions}
                onChange={(e) => setForm({ ...form, termsAndConditions: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-6 border-t border-slate-100 pt-4 text-xs font-semibold text-slate-700">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.isRegistrationOpen}
                onChange={(e) => setForm({ ...form, isRegistrationOpen: e.target.checked })}
              />
              Registration Open
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.emailEnabled}
                onChange={(e) => setForm({ ...form, emailEnabled: e.target.checked })}
              />
              Email Notifications Enabled
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.whatsappEnabled}
                onChange={(e) => setForm({ ...form, whatsappEnabled: e.target.checked })}
              />
              Optional WhatsApp Business API Enabled
            </label>
          </div>
        </div>

        {/* Shareable Registration QR & Contacts */}
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-4">
          <h3 className="text-sm font-bold text-[#0B192C]">Contacts & Registration QR</h3>
          {form.registrationQrDataUrl && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={form.registrationQrDataUrl}
                alt="Registration QR"
                className="mx-auto h-36 w-36 rounded-lg bg-white p-1.5"
              />
              <a
                href={form.registrationQrDataUrl}
                download="event-registration-qr.png"
                className="mt-3 inline-flex items-center gap-1 rounded-lg bg-[#0B192C] px-3 py-1.5 text-xs font-semibold text-white"
              >
                <Download className="h-3.5 w-3.5" /> Download QR
              </a>
            </div>
          )}

          <div>
            <label className="text-xs font-semibold text-slate-700">Organizer Name</label>
            <input
              value={form.organizerName}
              onChange={(e) => setForm({ ...form, organizerName: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-700">Organizer Email</label>
            <input
              value={form.organizerEmail}
              onChange={(e) => setForm({ ...form, organizerEmail: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-700">Organizer Phone</label>
            <input
              value={form.organizerPhone}
              onChange={(e) => setForm({ ...form, organizerPhone: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-700">Emergency Contact</label>
            <input
              value={form.emergencyContact}
              onChange={(e) => setForm({ ...form, emergencyContact: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
          </div>
        </div>
      </div>

      {/* Registration & Entry Instructions (Admin Only) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h3 className="text-sm font-bold text-[#0B192C]">
              Registration &amp; Entry Instructions &amp; Back-of-Pass Guidelines
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Super Admin only — changes saved here immediately update the public Registration &amp; Entry Instructions modal and generated PDF passes.
            </p>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" /> {saving ? "Saving..." : "Save Instructions"}
          </button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {[
            { key: "reportingTime", label: "Reporting Time", multiline: false },
            { key: "entryTiming", label: "Entry Closing / Entry Timing", multiline: false },
            { key: "studentIdRequirement", label: "Student ID Requirement", multiline: false },
            { key: "dressCode", label: "Dress Code", multiline: false },
            { key: "nonTransferablePolicy", label: "Non-Transferable Policy", multiline: false },
            { key: "oneTimeEntryPolicy", label: "One-Time Entry Policy", multiline: false },
            { key: "emergencyContact", label: "Pass Emergency Contact", multiline: false },
            { key: "organizerContact", label: "Pass Organizer Contact", multiline: false },
            { key: "prohibitedItems", label: "Prohibited Items", multiline: true },
            { key: "generalGuidelines", label: "General Guidelines", multiline: true },
          ].map(({ key, label, multiline }) => (
            <div key={key} className={multiline ? "sm:col-span-2" : ""}>
              <label className="text-xs font-semibold text-slate-700">{label}</label>
              {multiline ? (
                <textarea
                  rows={2}
                  value={form.instructions[key as keyof EventSettingsForm["instructions"]] || ""}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      instructions: { ...form.instructions, [key]: e.target.value },
                    })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              ) : (
                <input
                  value={form.instructions[key as keyof EventSettingsForm["instructions"]] || ""}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      instructions: { ...form.instructions, [key]: e.target.value },
                    })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              )}
            </div>
          ))}
        </div>
      </div>
    </form>

      <div className="rounded-2xl border border-rose-200 bg-rose-50/50 p-6 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-rose-200/70 pb-4">
          <div>
            <h3 className="text-sm font-bold text-rose-900">
              Danger Zone — Clear Test Data &amp; Reset Counter to FR26-000001
            </h3>
            <p className="mt-0.5 text-xs text-rose-700">
              Permanently deletes all student registrations, payment logs, digital passes, QR tokens, and entry scan logs while keeping event settings, categories, admin, and staff accounts intact.
            </p>
          </div>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <input
            value={resetConfirmText}
            onChange={(e) => setResetConfirmText(e.target.value)}
            placeholder='Type "RESET FR26-000001"'
            className="rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs"
          />
          <input
            type="password"
            value={resetPassword}
            onChange={(e) => setResetPassword(e.target.value)}
            placeholder="Confirm Super Admin Password"
            className="rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs"
          />
          <button
            type="button"
            disabled={resetting}
            onClick={() => void handleResetRegistrations()}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            {resetting ? "Resetting..." : "Clear All Registrations & Reset FR26-000001"}
          </button>
        </div>
      </div>
    </div>
  );
}
