import { Suspense } from "react";
import Link from "next/link";
import { QrCode, ShieldCheck } from "lucide-react";

async function VerifyTokenCard({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;

  return (
    <div className="w-full max-w-md rounded-2xl border border-white/10 bg-slate-900 p-7 text-center shadow-2xl">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-500/20 text-indigo-400">
        <QrCode className="h-6 w-6" />
      </div>
      <h1 className="mt-4 text-lg font-bold">Protected Event Pass Verification</h1>
      <p className="mt-2 text-xs leading-relaxed text-slate-300">
        For student privacy, pass details and gate check-in can only be verified by authenticated Event Staff inside the Gate Scanner Portal.
      </p>
      <p className="mt-3 rounded-lg bg-slate-950 px-3 py-2 font-mono text-[11px] text-slate-400 truncate">
        Token Ref: {token.slice(0, 16)}...
      </p>
      <div className="mt-6 flex flex-col gap-2">
        <Link
          href={`/staff?token=${encodeURIComponent(token)}`}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500"
        >
          <ShieldCheck className="h-4 w-4" />
          Verify in Staff Scanner
        </Link>
        <Link
          href="/"
          className="rounded-xl border border-white/10 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-white/5"
        >
          Back to Event Page
        </Link>
      </div>
    </div>
  );
}

export default function PublicVerifyTokenPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-950 p-4 text-white">
      <Suspense fallback={<div className="text-xs text-slate-400">Loading pass verification...</div>}>
        <VerifyTokenCard params={params} />
      </Suspense>
    </div>
  );
}
