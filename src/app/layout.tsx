import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_APP_URL || "https://antyodaya-2026-register.enterprenex.solutions"
  ),
  title: "Antyodaya 2026 – Freshers Party | Registration & Digital QR Pass Portal",
  description:
    "Official Antyodaya 2026 Freshers Party registration, Razorpay payment verification, automated digital & PDF pass generation, and QR-based gate entry system.",
  icons: {
    icon: "/images/antyodaya-2026-logo.jpg",
    shortcut: "/images/antyodaya-2026-logo.jpg",
    apple: "/images/antyodaya-2026-logo.jpg",
  },
  openGraph: {
    title: "Antyodaya 2026 – Freshers Party | SYCET",
    description:
      "Register online, pay securely via UPI, and receive your official Antyodaya 2026 Digital QR Pass.",
    url: "/",
    siteName: "Antyodaya 2026 — Enterprenex Solutions Pvt. Ltd.",
    images: [
      {
        url: "/images/antyodaya-2026-logo.jpg",
        alt: "Antyodaya 2026 Logo",
      },
    ],
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Antyodaya 2026 – Freshers Party | SYCET",
    description:
      "Register online, pay securely via UPI, and receive your official Antyodaya 2026 Digital QR Pass.",
    images: ["/images/antyodaya-2026-logo.jpg"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-slate-50 text-slate-900 font-serif">
        {children}
      </body>
    </html>
  );
}
