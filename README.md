# Freshers Party Registration & Digital Pass Management System

**Company:** Enterprenex Solutions Pvt. Ltd.  
**Architecture:** Next.js 16 (App Router) + React 19 + TypeScript + Tailwind CSS + PostgreSQL + Prisma ORM + Razorpay

## Core Modules Implemented

| Module ID | Module | Route / Implementation |
|---|---|---|
| MOD-01 | Public Event Landing Page | `/` (`src/app/page.tsx`, `src/components/LandingClient.tsx`) |
| MOD-02 | 4-Step Student Registration | `/register` (`src/app/register/page.tsx`, `/api/registrations`) |
| MOD-03 | Student Profile Management | `/student` (`src/app/student/page.tsx`, OTP auth + edit lock) |
| MOD-04 | Category-wise Fee & Capacity Management | `/admin` Categories tab & `/api/admin/categories` |
| MOD-05 | Razorpay Payment Integration & Webhooks | `/api/payments/create-order`, `/verify`, `/webhooks/razorpay` |
| MOD-06 | Automated Digital & Print PDF Pass | `src/lib/pass-generator.ts`, `/api/passes/[id]/download` |
| MOD-07 | Unique Non-Guessable QR Tokens | `qr_tokens` table + `/verify/[token]` |
| MOD-08 | Admin Dashboard & Analytics | `/admin` Dashboard KPIs + Charts (`/api/admin/dashboard`) |
| MOD-09 | Student Management | `/admin` Students tab + `/api/admin/students` |
| MOD-10 | Payment & Refund Management | `/admin` Payments tab + `/api/admin/payments/[id]/refund` |
| MOD-11 | Staff QR Entry Scanner | `/staff` (`src/app/staff/page.tsx`, `/api/entry/verify`, `/check-in`) |
| MOD-12 | Reports & Exports (.xlsx, .csv, .pdf) | `/api/admin/reports` (all 9 SRS reports) |
| MOD-13 | Notification Management (Email + WhatsApp) | `src/lib/notifications.ts`, `/api/admin/notifications` |
| MOD-14 | Security & Audit Logs | `src/lib/audit.ts`, `/api/admin/audit-logs`, `src/proxy.ts` |

## Quick Start (Local Development)

1. Copy `.env.example` to `.env` and set `AUTH_JWT_SECRET`, `DATABASE_URL`, and Razorpay/SMTP keys as needed.
2. Start a PostgreSQL database (or use the bundled local PGlite PostgreSQL server):
   ```bash
   pnpm run db:local
   ```
3. In another terminal, apply migrations and seed initial Admin, Staff, and configurable Event settings:
   ```bash
   pnpm run db:generate
   pnpm run db:migrate
   pnpm run db:seed
   ```
4. Start the Next.js development server:
   ```bash
   pnpm run dev
   ```

> **Note:** On environments without a separate PostgreSQL service, you can also run migrations, seeding, or tests directly inside an ephemeral local PGlite PostgreSQL wrapper:
> `pnpm exec tsx scripts/with-local-pg.ts "pnpm run test"`

## Default Seed Accounts (Change Immediately in Production)

Configured via `.env`:
- **Super Admin:** `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` -> `/admin/login`
- **Event Staff:** `SEED_STAFF_EMAIL` / `SEED_STAFF_PASSWORD` -> `/staff/login`
- **Student Portal:** `/student` (OTP authentication via registered email or mobile)

## Environment Variables Requiring Configuration Before Production

- `DATABASE_URL`: Managed PostgreSQL connection string (`sslmode=require`)
- `NEXT_PUBLIC_APP_URL`: Public HTTPS origin (used in QR verification URLs and pass emails)
- `AUTH_JWT_SECRET`: Strong random secret (`>= 32` characters)
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`: Razorpay live/test credentials
- `STORAGE_PROVIDER` (`local` or `s3`) + `S3_*`: Cloud object storage for photos and PDFs
- `SMTP_*`: SMTP server credentials for student OTPs, payment receipts, and pass links
- `WHATSAPP_API_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`: Optional Meta WhatsApp Business Cloud API credentials
