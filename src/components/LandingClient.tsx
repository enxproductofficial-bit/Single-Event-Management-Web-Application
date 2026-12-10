"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Calendar,
  MapPin,
  Clock,
  ArrowRight,
  PhoneCall,
  Mail,
  Download,
  ShieldCheck,
  Ticket,
  X,
  AlertTriangle,
  UserPlus,
  CreditCard,
  QrCode,
  ScanLine,
  Users,
  CheckCircle2,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";

export interface PublicEventData {
  id: string;
  name: string;
  tagline: string | null;
  description: string;
  logoUrl: string | null;
  bannerUrl: string | null;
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
  registrationQrDataUrl: string;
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
  categories: {
    id: string;
    name: string;
    description: string;
    feeAmount: number;
    capacity: number;
    registeredCount: number;
    availableSlots: number;
    isActive: boolean;
    isAvailable: boolean;
  }[];
}

function CountdownTimer({ targetIso }: { targetIso: string }) {
  const [left, setLeft] = useState<{ days: number; hours: number; minutes: number; seconds: number } | null>(
    null
  );

  useEffect(() => {
    const compute = () => {
      const diff = Math.max(0, new Date(targetIso).getTime() - Date.now());
      const days = Math.floor(diff / (1000 * 60 * 60 * 24));
      const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
      const minutes = Math.floor((diff / (1000 * 60)) % 60);
      const seconds = Math.floor((diff / 1000) % 60);
      setLeft({ days, hours, minutes, seconds });
    };
    const t0 = setTimeout(compute, 0);
    const id = setInterval(compute, 1000);
    return () => {
      clearTimeout(t0);
      clearInterval(id);
    };
  }, [targetIso]);

  const boxes = [
    { label: "Days", value: left ? String(left.days).padStart(2, "0") : "--" },
    { label: "Hours", value: left ? String(left.hours).padStart(2, "0") : "--" },
    { label: "Minutes", value: left ? String(left.minutes).padStart(2, "0") : "--" },
    { label: "Seconds", value: left ? String(left.seconds).padStart(2, "0") : "--" },
  ];

  return (
    <div className="mt-6 flex flex-wrap gap-3">
      {boxes.map((b) => (
        <div
          key={b.label}
          className="min-w-[68px] rounded-xl border border-white/20 bg-slate-950/75 px-3.5 py-2.5 text-center backdrop-blur-md shadow-inner"
        >
          <p className="font-mono text-2xl font-extrabold tracking-tight text-white">{b.value}</p>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-purple-200">{b.label}</p>
        </div>
      ))}
    </div>
  );
}

const HOW_IT_WORKS = [
  {
    step: "01",
    title: "Student Registration",
    desc: "Enter personal and academic details.",
    icon: UserPlus,
    accent: "bg-blue-50 text-blue-600",
  },
  {
    step: "02",
    title: "Online Payment",
    desc: "Complete secure Razorpay payment.",
    icon: CreditCard,
    accent: "bg-violet-50 text-violet-600",
  },
  {
    step: "03",
    title: "Digital Pass",
    desc: "Receive personalized QR entry pass.",
    icon: QrCode,
    accent: "bg-indigo-50 text-indigo-600",
  },
  {
    step: "04",
    title: "Event Entry",
    desc: "Show your QR pass at the registration counter for verification.",
    icon: ScanLine,
    accent: "bg-emerald-50 text-emerald-600",
  },
];

export function LandingClient({ event }: { event: PublicEventData | null }) {
  const [showInstructions, setShowInstructions] = useState(false);
  const [showContact, setShowContact] = useState(false);
  const [deadlinePassed, setDeadlinePassed] = useState(false);

  useEffect(() => {
    if (!event) return;
    const t = setTimeout(() => {
      setDeadlinePassed(new Date(event.registrationDeadline).getTime() < Date.now());
    }, 0);
    return () => clearTimeout(t);
  }, [event]);

  if (!event) {
    return (
      <div className="min-h-screen bg-slate-50">
        <Navbar />
        <main className="mx-auto max-w-3xl px-4 py-20 text-center">
          <h1 className="text-2xl font-bold text-slate-900">Event Setup Pending</h1>
          <p className="mt-2 text-sm text-slate-600">
            No active event has been configured yet. Please sign in to the Admin Portal to configure event details.
          </p>
          <Link
            href="/admin/login"
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white"
          >
            Go to Admin Portal
          </Link>
        </main>
      </div>
    );
  }

  const registrationActive = event.isRegistrationOpen && !deadlinePassed;
  const activeCategories = event.categories.filter((c) => c.isActive);

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F8FC] text-slate-900">
      <Navbar
        eventName={event.name}
        logoUrl={event.logoUrl}
        onOpenInstructions={() => setShowInstructions(true)}
      />

      {/* 1. HERO SECTION — PROFESSIONAL EVENT PORTAL */}
      <section className="relative overflow-hidden bg-gradient-to-br from-[#0B192C] via-[#102542] to-[#162F56] text-white">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              "radial-gradient(circle at 20% 20%, rgba(59,130,246,0.35), transparent 45%), radial-gradient(circle at 80% 80%, rgba(99,102,241,0.3), transparent 45%)",
          }}
        />

        <div className="relative mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
          <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
            {/* Left Content */}
            <div className="lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-3.5 py-1 text-xs font-bold tracking-wide text-emerald-200">
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                {registrationActive ? "ONLINE REGISTRATION OPEN" : "REGISTRATION CLOSED"}
              </div>

              <h1 className="mt-4 text-4xl font-bold tracking-tight text-white sm:text-5xl lg:text-6xl leading-[1.08]">
                <span className="block text-white">ANTYODAYA 2026</span>
                <span className="mt-1 block text-2xl font-bold tracking-wide text-amber-300 sm:text-3xl">
                  FRESHERS PARTY
                </span>
              </h1>

              <p className="mt-3.5 text-base font-semibold text-blue-100 sm:text-lg">
                Welcome Night at Shreeyash College of Engineering &amp; Technology.
              </p>

              <p className="mt-2.5 max-w-xl text-sm leading-relaxed text-slate-300 sm:text-base">
                Official online registration, Razorpay payment verification, and digital QR entry pass portal for students, faculty, and invited guests.
              </p>

              {/* Countdown Timer */}
              <CountdownTimer targetIso={event.eventDate} />

              {/* Hero CTAs */}
              <div className="mt-7 flex flex-wrap gap-3">
                {registrationActive ? (
                  <Link
                    href="/register"
                    className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-blue-600/25 transition hover:bg-blue-500"
                  >
                    Register Now
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                ) : (
                  <span className="inline-flex items-center gap-2 rounded-xl bg-slate-700 px-6 py-3 text-sm font-bold text-slate-300 cursor-not-allowed">
                    Registration Closed
                  </span>
                )}

                <a
                  href="#categories"
                  className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/20"
                >
                  View Pass Tiers
                </a>

                <button
                  type="button"
                  onClick={() => setShowContact(true)}
                  className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/20"
                >
                  <PhoneCall className="h-4 w-4 text-emerald-300" />
                  Contact Organizers
                </button>
              </div>
            </div>

            {/* Right Professional Event Overview Dashboard Card */}
            <div className="lg:col-span-5">
              <div className="rounded-2xl border border-white/15 bg-slate-900/80 p-5 shadow-2xl backdrop-blur-md">
                <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-4">
                  <div className="flex items-center gap-3">
                    <div className="rounded-xl bg-white p-1.5 shadow-sm">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={event.logoUrl || "/images/antyodaya-2026-logo.jpg"}
                        alt={event.name}
                        className="h-10 w-auto object-contain"
                      />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-white">Event Pass Portal</p>
                      <p className="text-xs text-slate-300">SYCET • Chhatrapati Sambhajinagar</p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-1 text-[11px] font-bold text-emerald-300">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Verified
                  </span>
                </div>

                {/* Live Summary Metrics */}
                <div className="mt-4 grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-white/10 bg-white/5 p-3">
                    <p className="text-[11px] uppercase tracking-wider text-slate-400">Available Seats</p>
                    <p className="mt-1 text-xl font-bold text-white">
                      {activeCategories.reduce((sum, c) => sum + c.availableSlots, 0)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-white/5 p-3">
                    <p className="text-[11px] uppercase tracking-wider text-slate-400">Active Categories</p>
                    <p className="mt-1 text-xl font-bold text-white">{activeCategories.length} Tiers</p>
                  </div>
                </div>

                {/* Live Tier Summary List */}
                <div className="mt-4 space-y-2">
                  {activeCategories.map((c) => (
                    <div
                      key={c.id}
                      className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-3.5 py-2.5 text-xs"
                    >
                      <span className="font-semibold text-slate-100">{c.name}</span>
                      <div className="flex items-center gap-3">
                        <span className="text-[11px] text-emerald-300">{c.availableSlots} left</span>
                        <span className="font-bold text-amber-300">
                          ₹{c.feeAmount.toLocaleString("en-IN")}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3 text-[11px] text-slate-300">
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="h-3.5 w-3.5 text-blue-400" />
                    Year-Locked Razorpay Checkout
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <QrCode className="h-3.5 w-3.5 text-emerald-400" />
                    Instant PDF &amp; QR Pass
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. EVENT DETAILS CARDS */}
      <section id="event-details" className="mx-auto -mt-8 relative z-10 w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid gap-5 md:grid-cols-3">
          <div className="flex items-start gap-4 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-md transition hover:-translate-y-0.5 hover:shadow-lg">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
              <Calendar className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-blue-600">Event Date</p>
              <p className="mt-1 text-lg font-extrabold text-[#0B192C]">
                {new Date(event.eventDate).toLocaleDateString("en-IN", {
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                })}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Reporting: {event.instructions?.reportingTime || "5:00 PM IST"}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-4 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-md transition hover:-translate-y-0.5 hover:shadow-lg">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-purple-50 text-purple-600">
              <MapPin className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-purple-600">Venue</p>
              <p className="mt-1 text-base font-extrabold text-[#0B192C] leading-snug">
                {event.venue}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-4 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-md transition hover:-translate-y-0.5 hover:shadow-lg">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
              <Clock className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-amber-600">
                Registration Deadline
              </p>
              <p className="mt-1 text-lg font-extrabold text-[#0B192C]">
                {new Date(event.registrationDeadline).toLocaleDateString("en-IN", {
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                })}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">Limited seats per pass category</p>
            </div>
          </div>
        </div>
      </section>

      <main className="mx-auto w-full max-w-7xl flex-1 space-y-20 px-4 py-16 sm:px-6 lg:px-8">
        {/* 4. REGISTRATION CATEGORIES */}
        <section id="categories">
          <div className="text-center max-w-2xl mx-auto">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-blue-700">
              <Ticket className="h-3.5 w-3.5" /> Pass Tiers &amp; Pricing
            </span>
            <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-[#0B192C]">
              Choose Your Registration Category
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              Live seat availability synced directly with the event database. Receive your digital QR &amp; printable PDF pass immediately upon payment.
            </p>
          </div>

          <div
            className={`mt-10 grid gap-6 sm:grid-cols-2 ${
              activeCategories.length <= 3 ? "lg:grid-cols-3" : "lg:grid-cols-4"
            }`}
          >
            {activeCategories.map((cat, idx) => {
              const pct = Math.min(100, Math.round((cat.registeredCount / Math.max(1, cat.capacity)) * 100));
              const featured = cat.name.toLowerCase().includes("vip") || idx === 1;
              return (
                <div
                  key={cat.id}
                  className={`flex flex-col justify-between rounded-2xl border p-6 transition hover:-translate-y-1 hover:shadow-xl ${
                    featured
                      ? "border-purple-300 bg-gradient-to-b from-white to-purple-50/50 shadow-md ring-1 ring-purple-200"
                      : "border-slate-200 bg-white shadow-sm"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-bold ${
                          featured ? "bg-purple-100 text-purple-800" : "bg-blue-50 text-blue-700"
                        }`}
                      >
                        {cat.name}
                      </span>
                      <span
                        className={`text-xs font-bold ${
                          cat.availableSlots > 0 ? "text-emerald-600" : "text-rose-600"
                        }`}
                      >
                        {cat.availableSlots > 0 ? `${cat.availableSlots} seats left` : "Sold Out"}
                      </span>
                    </div>

                    <p className="mt-5 text-3xl font-black tracking-tight text-[#0B192C]">
                      ₹{cat.feeAmount.toLocaleString("en-IN")}
                    </p>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600">{cat.description}</p>
                  </div>

                  <div className="mt-6 border-t border-slate-100 pt-4">
                    <div className="mb-1.5 flex items-center justify-between text-xs text-slate-500">
                      <span>Available Seats</span>
                      <span className="font-semibold text-slate-700">
                        {cat.availableSlots} / {cat.capacity}
                      </span>
                    </div>
                    <div className="mb-4 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full ${
                          featured ? "bg-purple-600" : "bg-blue-600"
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>

                    {cat.isAvailable ? (
                      <Link
                        href={`/register?category=${cat.id}`}
                        className={`block w-full rounded-xl py-2.5 text-center text-xs font-bold text-white transition ${
                          featured
                            ? "bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700"
                            : "bg-[#0B192C] hover:bg-blue-600"
                        }`}
                      >
                        Register — {cat.name}
                      </Link>
                    ) : (
                      <button
                        type="button"
                        disabled
                        className="w-full rounded-xl bg-slate-100 py-2.5 text-center text-xs font-bold text-slate-400 cursor-not-allowed"
                      >
                        Unavailable
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* 5. HOW IT WORKS */}
        <section id="how-it-works">
          <div className="text-center max-w-2xl mx-auto">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-purple-50 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-purple-700">
              Simple 4-Step Flow
            </span>
            <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-[#0B192C]">
              How It Works
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              From online signup to smooth QR entry at the Freshers Party gate.
            </p>
          </div>

          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {HOW_IT_WORKS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.step}
                  className="relative rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:shadow-md"
                >
                  <div className="flex items-center justify-between">
                    <div className={`flex h-12 w-12 items-center justify-center rounded-2xl ${item.accent}`}>
                      <Icon className="h-6 w-6" />
                    </div>
                    <span className="font-mono text-2xl font-black text-slate-200">{item.step}</span>
                  </div>
                  <h3 className="mt-5 text-base font-bold text-[#0B192C]">
                    {item.step} – {item.title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* 6. PORTAL SYSTEM & GATE ENTRY OVERVIEW */}
        <section id="experience" className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-6 sm:flex-row sm:items-end">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-xs font-bold uppercase tracking-wider text-blue-700">
                <ShieldCheck className="h-3.5 w-3.5" /> Event Portal Capabilities
              </span>
              <h2 className="mt-3 text-2xl font-bold tracking-tight text-[#0B192C] sm:text-3xl">
                Centralized Registration &amp; Gate Verification System
              </h2>
              <p className="mt-1.5 max-w-2xl text-sm text-slate-600">
                Designed for fast student signup, automated payment reconciliation, and secure one-time QR gate entry at Shreeyash College of Engineering &amp; Technology.
              </p>
            </div>
            {registrationActive && (
              <Link
                href="/register"
                className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-[#0B192C] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-blue-600"
              >
                Open Registration Form <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>

          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-5">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-100 text-blue-700">
                <Users className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-sm font-bold text-[#0B192C]">Year-Locked Tiers</h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Strict validation locks 1st Year (₹99), 2nd &amp; 3rd Year (₹149), and Guest / Staff (₹249) pricing.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-5">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-100 text-indigo-700">
                <CreditCard className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-sm font-bold text-[#0B192C]">Razorpay Verification</h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Every payment is cryptographically verified server-side before issuing an active event pass.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-5">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
                <ScanLine className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-sm font-bold text-[#0B192C]">Live Gate QR Scanner</h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Gate staff scan student QR codes cleanly in real time with atomic duplicate-entry prevention.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-5">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
                <Ticket className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-sm font-bold text-[#0B192C]">Digital &amp; PDF Pass</h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Students immediately receive a personalized digital QR pass and print-ready front/back PDF ticket.
              </p>
            </div>
          </div>
        </section>

        {/* 7. REGISTRATION CTA BANNER */}
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#0B192C] via-indigo-900 to-purple-900 px-6 py-12 text-center text-white shadow-xl sm:px-12">
          <div className="relative z-10 mx-auto max-w-2xl">
            <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
              Your Freshers Experience Starts Here!
            </h2>
            <p className="mt-3 text-sm text-indigo-100 sm:text-base">
              Complete your registration and get your personalized digital entry pass.
            </p>
            <div className="mt-7 flex flex-wrap justify-center gap-3">
              {registrationActive ? (
                <Link
                  href="/register"
                  className="inline-flex items-center gap-2 rounded-full bg-white px-8 py-3.5 text-sm font-extrabold tracking-wide text-[#0B192C] shadow-lg transition hover:bg-blue-50"
                >
                  REGISTER NOW
                  <ArrowRight className="h-4 w-4 text-blue-600" />
                </Link>
              ) : (
                <span className="inline-flex items-center rounded-full bg-white/20 px-8 py-3.5 text-sm font-bold text-white/80">
                  REGISTRATION CLOSED
                </span>
              )}
              <button
                type="button"
                onClick={() => setShowInstructions(true)}
                className="rounded-full border border-white/30 bg-white/10 px-6 py-3.5 text-sm font-semibold text-white hover:bg-white/20"
              >
                Read Instructions
              </button>
            </div>
          </div>
        </section>

        {/* INSTRUCTIONS, TERMS, ORGANIZERS & REGISTRATION QR */}
        <section id="instructions" className="grid gap-6 lg:grid-cols-12">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-5">
            <div className="flex items-center gap-2 text-sm font-bold text-[#0B192C]">
              <ShieldCheck className="h-5 w-5 text-blue-600" />
              Terms &amp; Entry Guidelines
            </div>
            <pre className="mt-3 whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-600">
              {event.termsAndConditions}
            </pre>
            {event.instructions && (
              <div className="mt-4 space-y-2 border-t border-slate-100 pt-4 text-xs text-slate-600">
                <p>
                  <strong className="text-slate-900">Dress Code:</strong> {event.instructions.dressCode}
                </p>
                <p>
                  <strong className="text-slate-900">ID Required:</strong>{" "}
                  {event.instructions.studentIdRequirement}
                </p>
                <p>
                  <strong className="text-slate-900">Prohibited:</strong>{" "}
                  {event.instructions.prohibitedItems}
                </p>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-4">
            <div className="flex items-center gap-2 text-sm font-bold text-[#0B192C]">
              <PhoneCall className="h-5 w-5 text-emerald-600" />
              Organizers Contact
            </div>
            <div className="mt-4 space-y-3 text-xs">
              <div className="rounded-xl bg-slate-50 p-3.5">
                <p className="font-bold text-[#0B192C]">Organizing Team</p>
                <p className="mt-1 text-slate-600 leading-relaxed">{event.organizerName}</p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3.5">
                <p className="font-bold text-[#0B192C]">Helpline Numbers</p>
                <p className="mt-1 text-slate-600">{event.organizerPhone}</p>
              </div>
              <div className="rounded-xl bg-rose-50 p-3.5">
                <p className="font-bold text-rose-900">Faculty Co-Ordinator / Emergency</p>
                <p className="mt-1 text-rose-800">{event.emergencyContact}</p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm lg:col-span-3">
            <p className="text-xs font-bold uppercase tracking-wider text-blue-600">
              Share Registration QR
            </p>
            <div className="mx-auto mt-3 inline-block rounded-xl border border-slate-200 bg-slate-50 p-2.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={event.registrationQrDataUrl}
                alt="Event Registration QR Code"
                className="h-32 w-32"
              />
            </div>
            <p className="mt-2 break-all text-[11px] text-slate-500">{event.registrationUrl}</p>
            <a
              href={event.registrationQrDataUrl}
              download="antyodaya-2026-registration-qr.png"
              className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[#0B192C] px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-600"
            >
              <Download className="h-3.5 w-3.5" /> Download QR
            </a>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white py-6 text-center text-xs text-slate-500">
        Antyodaya 2026 — Shreeyash College of Engineering &amp; Technology • Powered by Enterprenex Solutions Pvt. Ltd.
      </footer>

      {/* Instructions Modal */}
      {showInstructions && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="max-h-[85vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-bold text-[#0B192C]">Registration &amp; Entry Instructions</h3>
              <button
                type="button"
                onClick={() => setShowInstructions(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-sm">
              {event.instructions ? (
                <>
                  <div className="rounded-xl bg-slate-50 p-3">
                    <p className="font-semibold text-slate-800">Reporting &amp; Entry Timings</p>
                    <p className="text-slate-600">
                      Reporting: {event.instructions.reportingTime} | Entry: {event.instructions.entryTiming}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3">
                    <p className="font-semibold text-slate-800">Student ID Requirement</p>
                    <p className="text-slate-600">{event.instructions.studentIdRequirement}</p>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3">
                    <p className="font-semibold text-slate-800">Dress Code</p>
                    <p className="text-slate-600">{event.instructions.dressCode}</p>
                  </div>
                  <div className="rounded-xl bg-amber-50 p-3">
                    <p className="flex items-center gap-1.5 font-semibold text-amber-900">
                      <AlertTriangle className="h-4 w-4" /> Prohibited Items &amp; Policies
                    </p>
                    <p className="mt-1 text-amber-800">{event.instructions.prohibitedItems}</p>
                    <p className="mt-1 text-xs text-amber-700">
                      {event.instructions.nonTransferablePolicy} {event.instructions.oneTimeEntryPolicy}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3">
                    <p className="font-semibold text-slate-800">General Guidelines</p>
                    <p className="text-slate-600">{event.instructions.generalGuidelines}</p>
                  </div>
                </>
              ) : (
                <p className="text-slate-600">Instructions will be published by the organizer shortly.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Contact Organizers Modal */}
      {showContact && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-bold text-[#0B192C]">Contact Event Organizers</h3>
              <button
                type="button"
                onClick={() => setShowContact(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-sm">
              <div className="rounded-xl bg-slate-50 p-3.5">
                <p className="text-xs font-semibold uppercase text-slate-400">Organizing Team</p>
                <p className="mt-0.5 font-bold text-slate-900">{event.organizerName}</p>
              </div>
              <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-3.5">
                <Mail className="h-4 w-4 text-blue-600 shrink-0" />
                <div>
                  <p className="text-xs text-slate-500">Email</p>
                  <p className="font-semibold text-slate-900">{event.organizerEmail}</p>
                </div>
              </div>
              <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-3.5">
                <PhoneCall className="h-4 w-4 text-emerald-600 shrink-0" />
                <div>
                  <p className="text-xs text-slate-500">Student Organizing Team</p>
                  <p className="font-semibold text-slate-900">{event.organizerPhone}</p>
                </div>
              </div>
              <div className="flex items-center gap-3 rounded-xl bg-rose-50 p-3.5">
                <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />
                <div>
                  <p className="text-xs text-rose-600">Faculty Co-Ordinator / Emergency</p>
                  <p className="font-semibold text-rose-900">{event.emergencyContact}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
