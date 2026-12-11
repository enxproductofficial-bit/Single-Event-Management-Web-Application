/**
 * Shared client helper to load Razorpay Standard Checkout and enforce UPI-only
 * payment methods (hiding Netbanking, Cards, Wallets, EMI, and PayLater).
 */
export const RAZORPAY_UPI_ONLY_CONFIG = {
  display: {
    blocks: {
      upi_only: {
        name: "Pay via UPI Only",
        instruments: [{ method: "upi" }],
      },
    },
    sequence: ["block.upi_only"],
    preferences: {
      show_default_blocks: false,
    },
  },
} as const;

export function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (window.Razorpay) return resolve(true);
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}
