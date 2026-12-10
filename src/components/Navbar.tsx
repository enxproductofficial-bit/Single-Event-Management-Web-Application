"use client";

import Link from "next/link";
import { ShieldCheck, QrCode, Menu, X, ArrowRight } from "lucide-react";
import { useState } from "react";

interface NavbarProps {
  eventName?: string;
  logoUrl?: string | null;
  onOpenInstructions?: () => void;
}

export function Navbar({
  eventName = "Antyodaya 2026 – Freshers Party",
  logoUrl = "/images/antyodaya-2026-logo.jpg",
  onOpenInstructions,
}: NavbarProps) {
  const [open, setOpen] = useState(false);
  const resolvedLogo = logoUrl || "/images/antyodaya-2026-logo.jpg";

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-2.5 sm:px-6 lg:px-8">
        {/* Left Brand */}
        <Link href="/" className="flex items-center gap-3 min-w-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={resolvedLogo}
            alt={eventName}
            className="h-10 w-auto max-w-[120px] shrink-0 rounded-lg border border-slate-200 bg-white p-0.5 object-contain shadow-xs"
          />
          <div className="min-w-0">
            <p className="truncate text-sm font-bold tracking-tight text-[#0B192C]">
              Antyodaya 2026 – Freshers Party
            </p>
            <p className="truncate text-[11px] font-medium text-slate-500">
              Enterprenex Event Platform
            </p>
          </div>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden items-center gap-1 xl:gap-2 lg:flex">
          <Link
            href="/"
            className="rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 hover:text-[#0B192C]"
          >
            Home
          </Link>
          <Link
            href="/#event-details"
            className="rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 hover:text-[#0B192C]"
          >
            Event Details
          </Link>
          <Link
            href="/#categories"
            className="rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 hover:text-[#0B192C]"
          >
            Registration
          </Link>
          {onOpenInstructions ? (
            <button
              type="button"
              onClick={onOpenInstructions}
              className="rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 hover:text-[#0B192C]"
            >
              Registration Instructions
            </button>
          ) : (
            <Link
              href="/#instructions"
              className="rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 hover:text-[#0B192C]"
            >
              Registration Instructions
            </Link>
          )}
          <Link
            href="/staff"
            prefetch={false}
            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 hover:text-[#0B192C]"
          >
            <QrCode className="h-3.5 w-3.5 text-emerald-600" />
            Staff Scanner
          </Link>
          <Link
            href="/admin/login"
            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 hover:text-[#0B192C]"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-[#0B192C]" />
            Admin
          </Link>
          <Link
            href="/register"
            className="ml-1 inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:from-blue-700 hover:to-violet-700"
          >
            Register Now
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </nav>

        {/* Mobile Toggle */}
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
          aria-label="Toggle Menu"
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {open && (
        <div className="border-t border-slate-200 bg-white px-4 py-3 lg:hidden">
          <div className="flex flex-col gap-1.5">
            <Link
              href="/"
              onClick={() => setOpen(false)}
              className="rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              Home
            </Link>
            <Link
              href="/#event-details"
              onClick={() => setOpen(false)}
              className="rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              Event Details
            </Link>
            <Link
              href="/#categories"
              onClick={() => setOpen(false)}
              className="rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              Registration Categories
            </Link>
            {onOpenInstructions ? (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onOpenInstructions();
                }}
                className="rounded-lg px-3 py-2 text-left text-sm font-medium text-slate-700 hover:bg-slate-100"
              >
                Registration Instructions
              </button>
            ) : (
              <Link
                href="/#instructions"
                onClick={() => setOpen(false)}
                className="rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
              >
                Registration Instructions
              </Link>
            )}
            <Link
              href="/staff"
              prefetch={false}
              onClick={() => setOpen(false)}
              className="rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              Staff Scanner
            </Link>
            <Link
              href="/admin/login"
              onClick={() => setOpen(false)}
              className="rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              Admin
            </Link>
            <Link
              href="/register"
              onClick={() => setOpen(false)}
              className="mt-1 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-3 py-2.5 text-center text-sm font-bold text-white"
            >
              Register Now
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
