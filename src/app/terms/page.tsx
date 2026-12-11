import {
  PolicyPageShell,
  PolicySuspenseWrapper,
  loadPolicyEventContext,
} from "@/components/PolicyPageShell";

async function TermsContent() {
  const ctx = await loadPolicyEventContext();

  return (
    <PolicyPageShell
      title="Terms & Conditions"
      subtitle={`Governing online registration, payment collection, and entry pass usage for ${ctx.eventName}.`}
      eventName={ctx.eventName}
      logoUrl={ctx.logoUrl}
    >
      <section className="space-y-2">
        <h2 className="text-base font-bold text-[#0B192C]">1. Platform Operator &amp; Organizer</h2>
        <p>
          This registration portal is operated by <strong>Enterprenex Solutions Pvt. Ltd.</strong> on
          behalf of <strong>{ctx.organizerName}</strong> for the event hosted at{" "}
          <strong>{ctx.venue}</strong> on <strong>{ctx.eventDateText}</strong>.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-[#0B192C]">2. Eligibility &amp; Pass Pricing Tiers</h2>
        <p>
          All fees are displayed in Indian Rupees (INR). Registration categories are strictly locked by
          academic year or role (<strong>1st Year Student: ₹99</strong>,{" "}
          <strong>2nd &amp; 3rd Year Student: ₹149</strong>, <strong>Guest / Staff: ₹249</strong>).
          Selecting an incorrect category or submitting false academic details may result in pass
          cancellation at the verification gate.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-[#0B192C]">3. Payment Verification &amp; Digital Pass</h2>
        <p>
          Submitting registration details does not guarantee entry. A Digital Entry Pass and printable
          QR PDF are issued <strong>only after</strong> online payment is completed and cryptographically
          verified through Razorpay.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-[#0B192C]">4. Single-Entry &amp; Non-Transferable Pass</h2>
        <p>
          Each digital QR pass is issued to a single named registrant, is strictly non-transferable, and
          permits one-time entry at the event gate. Valid College ID / Government Photo ID is mandatory
          alongside the QR pass during check-in.
        </p>
      </section>

      {ctx.termsAndConditions && (
        <section className="space-y-2">
          <h2 className="text-base font-bold text-[#0B192C]">5. Additional Event Terms</h2>
          <p className="whitespace-pre-line">{ctx.termsAndConditions}</p>
        </section>
      )}
    </PolicyPageShell>
  );
}

export default function TermsPage() {
  return (
    <PolicySuspenseWrapper>
      <TermsContent />
    </PolicySuspenseWrapper>
  );
}
