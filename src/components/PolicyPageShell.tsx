import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { ArrowLeft } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { SiteFooter } from "@/components/SiteFooter";
import { getActiveEventWithCategories } from "@/lib/event-data";

export interface PolicyEventContext {
  eventName: string;
  logoUrl: string | null;
  venue: string;
  eventDateText: string;
  organizerName: string;
  organizerEmail: string;
  organizerPhone: string;
  emergencyContact: string;
  termsAndConditions: string | null;
}

const FALLBACK_CONTEXT: PolicyEventContext = {
  eventName: "Antyodaya 2026 — Freshers Party",
  logoUrl: "/images/antyodaya-2026-logo.jpg",
  venue: "Shreeyash College of Engineering & Technology, Chhatrapati Sambhajinagar",
  eventDateText: "26 December 2026",
  organizerName: "Antyodaya 2026 Organizing Committee (SYCET)",
  organizerEmail: "admin@sycet.com",
  organizerPhone: "+91 8767443493",
  emergencyContact: "+91 8767443493",
  termsAndConditions: null,
};

export async function loadPolicyEventContext(): Promise<PolicyEventContext> {
  await connection();
  try {
    const event = await getActiveEventWithCategories();
    if (!event) return FALLBACK_CONTEXT;
    return {
      eventName: event.name,
      logoUrl: event.logoUrl,
      venue: event.venue,
      eventDateText: event.eventDate.toLocaleDateString("en-IN", {
        day: "numeric",
        month: "long",
        year: "numeric",
      }),
      organizerName: event.organizerName,
      organizerEmail: event.organizerEmail,
      organizerPhone: event.organizerPhone,
      emergencyContact: event.emergencyContact,
      termsAndConditions: event.termsAndConditions,
    };
  } catch {
    return FALLBACK_CONTEXT;
  }
}

export function PolicyPageShell({
  title,
  subtitle,
  eventName,
  logoUrl,
  children,
}: {
  title: string;
  subtitle: string;
  eventName?: string;
  logoUrl?: string | null;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <Navbar eventName={eventName} logoUrl={logoUrl} />

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-12 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Event Portal
        </Link>

        <article className="mt-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-10">
          <p className="text-xs font-bold uppercase tracking-wider text-blue-700">
            Enterprenex Solutions Pvt. Ltd. • Official Policy
          </p>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-[#0B192C] sm:text-3xl">
            {title}
          </h1>
          <p className="mt-2 text-sm text-slate-600">{subtitle}</p>
          <div className="mt-6 space-y-6 border-t border-slate-100 pt-6 text-sm leading-relaxed text-slate-700">
            {children}
          </div>
        </article>
      </main>

      <SiteFooter />
    </div>
  );
}

export function PolicySuspenseWrapper({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
          Loading page...
        </div>
      }
    >
      {children}
    </Suspense>
  );
}
