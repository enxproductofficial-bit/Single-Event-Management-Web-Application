# Testing & UAT Verification Report

**Project:** Freshers Party Registration & Digital Pass Management System  
**Prepared By:** Enterprenex Solutions Pvt. Ltd.  
**Verification Date:** 2026-12-10

---

## 1. Automated Verification Summary

| Check | Command | Outcome | Scope & Notes |
|---|---|---|---|
| TypeScript Typecheck | `pnpm run typecheck` (`tsc --noEmit`) | **PASS (0 errors)** | Full `src/` app, API routes, Prisma types, and client components. |
| ESLint | `pnpm run lint` (`eslint`) | **PASS (0 errors, 0 warnings)** | React 19 hooks, Next.js rules, TypeScript lint rules. |
| Unit & PostgreSQL Integration Suite | `pnpm exec tsx scripts/with-local-pg.ts "pnpm run test"` | **PASS (11/11 tests)** | Ran against real PostgreSQL wire protocol (`@electric-sql/pglite-socket`) with Prisma migration `0001_init` applied. |
| Production Build | `pnpm exec tsx scripts/with-local-pg.ts "pnpm run build"` | **PASS (38/38 routes)** | `next build --webpack` compiled all static, partial-prerendered, and dynamic API routes. |
| Live Production Server Smoke Check | `scripts/smoke-check.ts` (`next start -p 3100`) | **PASS** | Verified live `200` responses for `/`, `/register`, `/student`, `/staff/login`, `/admin/login`, `/api/events/active`, `401` for unauthenticated `/api/admin/dashboard`, and `307 -> /admin/login` proxy redirect on `/admin`. |

---

## 2. Detailed Test Coverage (`tests/system.test.ts`)

1. **Cryptographic Razorpay Payment Signature Validation**: Verified valid `HMAC-SHA256(order_id|payment_id)` passes and tampered payloads fail.
2. **Cryptographic Razorpay Webhook Signature Validation**: Verified `x-razorpay-signature` checks reject tampered payloads.
3. **Image Upload Security Validation**: Verified PNG magic-byte verification passes while spoofed text files and empty buffers are rejected.
4. **JWT Session Signing & Verification**: Verified `jose` HS256 token issuance and verification with role claims.
5. **Admin/Staff Authentication & RBAC Enforcement**: Verified Super Admin and Event Staff login; confirmed `EVENT_STAFF` receives `403 Forbidden` on `/api/admin/dashboard` and `/api/admin/reports`.
6. **Student Registration, Duplicate Prevention & Capacity Limits**: Verified photo upload, `FR26-XXXXXX` sequential code generation, `409 Conflict` on duplicate email/mobile registration, and `409 Conflict` when a category (`capacity = 1`) is full.
7. **Pre-Payment Pass Blocking & Fee Snapshotting**: Confirmed pass generation fails (`400`) before payment and `feeSnapshot` remains `750` even after Admin changes category pricing to `999`.
8. **Student OTP Login Flow**: Verified rate-limited OTP issuance and 6-digit OTP verification (`/api/auth/request-otp`, `/api/auth/verify-otp`).
9. **Webhook Idempotency & PDF/QR Pass Generation**: Confirmed invalid webhook signatures return `400`, valid `payment.captured` triggers pass + QR + `%PDF` generation, and duplicate webhook deliveries return `{ duplicate: true }` without double-processing.
10. **Atomic Concurrent Check-In & Duplicate Scan Blocking**: Fired two simultaneous `POST /api/entry/check-in` requests for the same pass (`Promise.all`); verified exactly one succeeded (`200`) and one was atomically blocked (`409`), and subsequent `/api/entry/verify` reported `RED` (`DUPLICATE_ENTRY`).
11. **Admin Analytics & Report Exports**: Verified `/api/admin/dashboard` KPIs and downloadable `.xlsx`, `.csv`, and `.pdf` exports from `/api/admin/reports`.

---

## 3. Environment Notes for Live UAT
- **Razorpay Live/Test Checkout UI**: Interactive Razorpay Checkout requires `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` in `.env`. Without them, `/api/payments/create-order` returns HTTP `503` (fail-closed; no fake payment verification).
- **SMTP / WhatsApp**: When `SMTP_*` or `WHATSAPP_*` variables are unset, notifications are cleanly logged as `SKIPPED` in the `notifications` table without blocking pass generation.
