# Deployment & Production Operations Guide

## 1. Prerequisites
- **Node.js** 20+ (LTS) & **pnpm**
- **PostgreSQL** 15+ (Managed PostgreSQL such as Neon, Supabase, RDS, or self-hosted)
- **Cloud Object Storage** (AWS S3, Cloudflare R2, or S3-compatible MinIO) for persistent student photos & PDF passes across stateless deployments
- **Razorpay Account** (Live or Test Key ID, Key Secret, and Webhook Secret)
- **SMTP Provider** (SES, Resend SMTP, Postmark, Gmail Workspace) for OTPs and pass notifications
- **HTTPS Reverse Proxy / Hosting** (Vercel, AWS ECS/EC2 + Nginx/ALB, or Railway/Render)

## 2. Environment Configuration

Configure the following environment variables in your production host:

```env
DATABASE_URL="postgresql://USER:PASSWORD@HOST:5432/freshers_party?sslmode=require"
NEXT_PUBLIC_APP_URL="https://freshers.yourcollege.edu"
AUTH_JWT_SECRET="<64-char-random-secret>"

RAZORPAY_KEY_ID="rzp_live_..."
RAZORPAY_KEY_SECRET="..."
RAZORPAY_WEBHOOK_SECRET="..."

STORAGE_PROVIDER="s3"
S3_BUCKET="freshers-party-assets"
S3_REGION="auto"
S3_ENDPOINT="https://<account>.r2.cloudflarestorage.com"
S3_ACCESS_KEY_ID="..."
S3_SECRET_ACCESS_KEY="..."
S3_PUBLIC_BASE_URL="https://cdn.yourcollege.edu"

SMTP_HOST="smtp.resend.com"
SMTP_PORT="587"
SMTP_SECURE="false"
SMTP_USER="resend"
SMTP_PASS="..."
SMTP_FROM="Freshers Party Desk <events@yourcollege.edu>"

# Optional WhatsApp Business Cloud API
WHATSAPP_API_TOKEN=""
WHATSAPP_PHONE_NUMBER_ID=""

# Initial seed accounts (rotate immediately after first login)
SEED_ADMIN_EMAIL="admin@yourcollege.edu"
SEED_ADMIN_PASSWORD="<strong-initial-password>"
SEED_STAFF_EMAIL="gate1@yourcollege.edu"
SEED_STAFF_PASSWORD="<strong-initial-password>"
```

## 3. Database Migration & Initial Seed

```bash
pnpm install
pnpm run db:generate
pnpm run db:migrate
pnpm run db:seed
```

## 4. Razorpay Webhook Setup
1. In the **Razorpay Dashboard -> Settings -> Webhooks**, add endpoint:
   `https://<your-domain>/api/webhooks/razorpay`
2. Set the secret equal to `RAZORPAY_WEBHOOK_SECRET`.
3. Subscribe to events:
   - `payment.captured`
   - `order.paid`
   - `payment.failed`
   - `refund.processed`
   - `refund.created`

## 5. Build & Start Production Server

```bash
pnpm run build
pnpm run start
```

## 6. Pre-Launch Checklist (SRS Section 22)
1. Sign in to `/admin/login` with your seeded Super Admin credentials and change the password/configure staff accounts.
2. Open **Event Settings** in `/admin` and fill in:
   - Official Event Name, Logo, Banner, Date, Venue, Reporting & Entry Closing Times
   - Finalized Registration Categories, Fees, and Capacities
   - Terms & Conditions, Organizer Contacts, Emergency Contact, and Back-of-Pass Instructions
   - Verify `NEXT_PUBLIC_APP_URL` and Registration URL match your live HTTPS domain.
3. Schedule automated daily PostgreSQL snapshots (`pg_dump` or managed PITR) and verify `retentionDays` policy.
