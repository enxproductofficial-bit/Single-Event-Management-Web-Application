import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Antyodaya 2026 – Freshers Party | Registration & Digital QR Pass Portal",
  description:
    "Official Antyodaya 2026 Freshers Party registration, Razorpay payment verification, automated digital & PDF pass generation, and QR-based gate entry system.",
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
