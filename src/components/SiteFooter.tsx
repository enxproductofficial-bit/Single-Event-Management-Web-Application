import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="border-t border-slate-200 bg-white py-8 text-xs text-slate-600">
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 sm:flex-row sm:px-6 lg:px-8">
        <p className="text-center sm:text-left">
          Antyodaya 2026 — Shreeyash College of Engineering &amp; Technology • Operated by{" "}
          <strong className="text-[#0B192C]">Enterprenex Solutions Pvt. Ltd.</strong>
        </p>
        <nav aria-label="Legal and support" className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 font-medium text-slate-600">
          <Link href="/terms" className="transition hover:text-blue-700 hover:underline">
            Terms &amp; Conditions
          </Link>
          <Link href="/privacy" className="transition hover:text-blue-700 hover:underline">
            Privacy Policy
          </Link>
          <Link href="/refund-policy" className="transition hover:text-blue-700 hover:underline">
            Refund &amp; Cancellation Policy
          </Link>
          <Link href="/contact" className="transition hover:text-blue-700 hover:underline">
            Contact Us
          </Link>
        </nav>
      </div>
    </footer>
  );
}
