import {
  PolicyPageShell,
  PolicySuspenseWrapper,
  loadPolicyEventContext,
} from "@/components/PolicyPageShell";

async function RefundPolicyContent() {
  const ctx = await loadPolicyEventContext();

  return (
    <PolicyPageShell
      title="Refund &amp; Cancellation Policy"
      subtitle={`Refund and cancellation rules for ${ctx.eventName} registration fees processed by Enterprenex Solutions Pvt. Ltd.`}
      eventName={ctx.eventName}
      logoUrl={ctx.logoUrl}
    >
      <section className="space-y-2">
        <h2 className="text-base font-bold text-[#0B192C]">1. Pass Cancellations by Registrants</h2>
        <p>
          Event entry passes issued for <strong>{ctx.eventName}</strong> are seat-reserved and
          non-transferable. Once a digital QR pass is issued after payment confirmation, voluntary
          cancellations by attendees are generally non-refundable unless explicitly approved by{" "}
          <strong>{ctx.organizerName}</strong> or <strong>Enterprenex Solutions Pvt. Ltd.</strong>
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-[#0B192C]">2. Failed or Duplicate Transactions</h2>
        <p>
          If an amount is debited from your bank account or UPI app for a failed order, Razorpay
          automatically reconciles and refunds the amount to the original payment source within{" "}
          <strong>5–7 business days</strong>. If a duplicate payment occurs for the same registration,
          contact our support team with your Registration ID (e.g., <code>FR26-XXXXXX</code>) and
          Razorpay Payment ID for a full refund of the duplicate charge.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-[#0B192C]">3. Approved Refunds &amp; Timeline</h2>
        <p>
          When an administrator cancels or refunds a paid registration, the associated Digital Pass and
          QR code are immediately revoked, and the refund is initiated via Razorpay back to the
          original payment method within <strong>5–7 working days</strong>.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-[#0B192C]">4. Refund Support Contact</h2>
        <p>
          For payment reconciliation or refund queries, email <strong>{ctx.organizerEmail}</strong> or
          call <strong>{ctx.organizerPhone}</strong>.
        </p>
      </section>
    </PolicyPageShell>
  );
}

export default function RefundPolicyPage() {
  return (
    <PolicySuspenseWrapper>
      <RefundPolicyContent />
    </PolicySuspenseWrapper>
  );
}
