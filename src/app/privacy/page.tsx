import {
  PolicyPageShell,
  PolicySuspenseWrapper,
  loadPolicyEventContext,
} from "@/components/PolicyPageShell";

async function PrivacyContent() {
  const ctx = await loadPolicyEventContext();

  return (
    <PolicyPageShell
      title="Privacy Policy"
      subtitle={`How Enterprenex Solutions Pvt. Ltd. handles registrant personal, academic, and payment information for ${ctx.eventName}.`}
      eventName={ctx.eventName}
      logoUrl={ctx.logoUrl}
    >
      <section className="space-y-2">
        <h2 className="text-base font-bold text-[#0B192C]">1. Information We Collect</h2>
        <p>
          During event registration, <strong>Enterprenex Solutions Pvt. Ltd.</strong> collects your full
          name, email address, mobile number, profile photograph, and academic details (college name,
          department, academic year, class, division, and roll number) solely for generating your
          digital pass and verifying identity at the event entrance.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-[#0B192C]">2. Payment Security</h2>
        <p>
          Online payments are processed securely through <strong>Razorpay Software Private Limited</strong>.
          We do not collect, process, or store card numbers, CVV codes, UPI PINs, or net-banking
          passwords on our servers. We store only Razorpay order references, verified transaction IDs,
          and payment status timestamps.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-[#0B192C]">3. Digital Pass &amp; QR Privacy</h2>
        <p>
          Each digital pass contains an encrypted/non-guessable QR verification token. Scanning the QR
          code is restricted to authorized Event Staff and Super Administrators for entry validation and
          security audit logging.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-[#0B192C]">4. Data Retention &amp; Contact</h2>
        <p>
          Registration records are retained only for event administration, attendance reconciliation, and
          financial audit compliance. For data correction or deletion requests, contact{" "}
          <strong>{ctx.organizerEmail}</strong>.
        </p>
      </section>
    </PolicyPageShell>
  );
}

export default function PrivacyPage() {
  return (
    <PolicySuspenseWrapper>
      <PrivacyContent />
    </PolicySuspenseWrapper>
  );
}
