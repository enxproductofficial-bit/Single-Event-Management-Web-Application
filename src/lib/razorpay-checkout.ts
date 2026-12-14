/**
 * Shared client helper to load Razorpay Standard Checkout, enforce UPI-only
 * payment methods, and poll payment verification cleanly across UPI delays.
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

let razorpayScriptPromise: Promise<boolean> | null = null;

export function loadRazorpayScript(): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);
  if (razorpayScriptPromise) return razorpayScriptPromise;

  razorpayScriptPromise = new Promise((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );
    if (existing) {
      existing.addEventListener("load", () => resolve(true), { once: true });
      existing.addEventListener("error", () => {
        razorpayScriptPromise = null;
        resolve(false);
      }, { once: true });
      return;
    }

    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => {
      razorpayScriptPromise = null;
      resolve(false);
    };
    document.body.appendChild(script);
  });

  return razorpayScriptPromise;
}

export interface SyncedActivePass {
  id: string;
  passCode: string;
  status: string;
  entryStatus: string;
  version: number;
  pdfUrl: string | null;
  qrDataUrl: string | null;
}

export interface SyncPaymentResult {
  ok: boolean;
  synced?: boolean;
  status?: string;
  inProgress?: boolean;
  paymentId?: string;
  passId?: string;
  passCode?: string;
  activePass?: SyncedActivePass;
  failureReason?: string;
  message?: string;
}

const DEFAULT_RETRY_DELAYS_MS = [0, 2000, 3500, 5000];

export async function syncPaymentWithRetry(
  registrationId: string,
  options?: {
    delaysMs?: number[];
    onAttempt?: (attempt: number, total: number) => void;
  }
): Promise<SyncPaymentResult> {
  const delays = options?.delaysMs ?? DEFAULT_RETRY_DELAYS_MS;
  let lastResult: SyncPaymentResult = { ok: false, status: "CREATED" };

  for (let i = 0; i < delays.length; i++) {
    if (delays[i] > 0) {
      await new Promise((r) => setTimeout(r, delays[i]));
    }
    options?.onAttempt?.(i + 1, delays.length);

    try {
      const res = await fetch("/api/payments/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ registrationId }),
      });
      const data = (await res.json()) as Omit<SyncPaymentResult, "ok">;
      lastResult = { ok: res.ok, ...data };

      if (res.ok && data.status === "SUCCESSFUL") {
        return lastResult;
      }
      if (res.ok && data.status === "FAILED" && !data.inProgress) {
        return lastResult;
      }
      if (res.ok && data.status === "UNPAID") {
        return lastResult;
      }
    } catch {
      lastResult = { ok: false, status: "PENDING" };
    }
  }

  return lastResult;
}
