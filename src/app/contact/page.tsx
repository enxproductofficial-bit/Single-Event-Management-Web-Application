import { Mail, MapPin, PhoneCall, ShieldCheck } from "lucide-react";
import {
  PolicyPageShell,
  PolicySuspenseWrapper,
  loadPolicyEventContext,
} from "@/components/PolicyPageShell";

async function ContactContent() {
  const ctx = await loadPolicyEventContext();

  return (
    <PolicyPageShell
      title="Contact Us"
      subtitle={`Official merchant, technical platform, and event organizer support for ${ctx.eventName}.`}
      eventName={ctx.eventName}
      logoUrl={ctx.logoUrl}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-blue-700">
            <ShieldCheck className="h-4 w-4" /> Platform &amp; Payment Operator
          </div>
          <p className="mt-2 font-bold text-[#0B192C]">Enterprenex Solutions Pvt. Ltd.</p>
          <p className="mt-1 text-xs text-slate-600">
            Official Registration, Razorpay Settlement &amp; Digital Pass Infrastructure Partner
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-blue-700">
            <MapPin className="h-4 w-4" /> Event Host &amp; Venue
          </div>
          <p className="mt-2 font-bold text-[#0B192C]">{ctx.organizerName}</p>
          <p className="mt-1 text-xs text-slate-600">{ctx.venue}</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-blue-700">
            <Mail className="h-4 w-4" /> Email Support
          </div>
          <p className="mt-2 font-bold text-[#0B192C]">{ctx.organizerEmail}</p>
          <p className="mt-1 text-xs text-slate-600">
            Response SLA: within 24 hours for registration, pass, or payment queries.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-blue-700">
            <PhoneCall className="h-4 w-4" /> Helpline &amp; Emergency Contact
          </div>
          <p className="mt-2 font-bold text-[#0B192C]">{ctx.organizerPhone}</p>
          <p className="mt-1 text-xs text-slate-600">
            Faculty / Emergency Desk: {ctx.emergencyContact}
          </p>
        </div>
      </div>
    </PolicyPageShell>
  );
}

export default function ContactPage() {
  return (
    <PolicySuspenseWrapper>
      <ContactContent />
    </PolicySuspenseWrapper>
  );
}
