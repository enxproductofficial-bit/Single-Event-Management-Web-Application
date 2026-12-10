# REST API Documentation

All protected endpoints authenticate via the `fp_session` HTTP-only JWT cookie (or `Authorization: Bearer <token>`) and enforce Role-Based Access Control (`SUPER_ADMIN`, `EVENT_STAFF`, `STUDENT`).

## 1. Authentication

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `POST` | `/api/auth/login` | Public | Email & password login for `SUPER_ADMIN` or `EVENT_STAFF`. Sets `fp_session` cookie. |
| `POST` | `/api/auth/logout` | Any | Clears `fp_session` cookie. |
| `POST` | `/api/auth/request-otp` | Public | Issues a 6-digit hashed OTP (rate-limited: max 5 per 15 min per identifier/IP). |
| `POST` | `/api/auth/verify-otp` | Public | Verifies student OTP (max 5 attempts, 10 min TTL) and issues `STUDENT` session. |
| `GET` | `/api/auth/me` | Any | Returns current authenticated user session or `{ user: null }`. |

## 2. Public Event & Uploads

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/api/events/active` | Public | Active event details, instructions, registration QR data URL, and categories with live slot counts. |
| `GET` | `/api/events/categories` | Public | Active event categories and live remaining capacities. |
| `GET` | `/api/events/settings` | Public / Admin | Public event metadata & instructions (plus notification/Razorpay config status for `SUPER_ADMIN`). |
| `POST` | `/api/uploads/photo` | Public / Admin | Uploads JPEG/PNG/WebP image (`<= 5 MB`) with magic-byte validation. `folder=events` requires `SUPER_ADMIN`. |
| `GET` | `/api/files/[...key]` | Public / Auth | Serves stored images; `/passes/*` PDFs require authentication. |

## 3. Student Registration

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `POST` | `/api/registrations` | Public | Validates 4-step registration, enforces duplicate & capacity constraints, snapshots `feeSnapshot`, assigns `FR26-XXXXXX`, sets `STUDENT` session. |
| `GET` | `/api/registrations/:id` | Student (owner) / Admin | Returns registration, student profile, payments, active pass, and QR code data URL. |
| `PATCH` | `/api/registrations/:id` | Student (unlocked/unpaid) / Admin | Updates profile details. Automatically regenerates active pass if paid registration details change. |
| `POST` | `/api/registrations/:id/confirm` | Student (owner) / Admin | Confirms registration review state before checkout. |

## 4. Razorpay Payments & Webhooks

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `POST` | `/api/payments/create-order` | Student (owner) / Admin | Creates Razorpay order using server-side `feeSnapshot`. Returns `orderId`, `amount`, `keyId`. |
| `POST` | `/api/payments/verify` | Student (owner) / Admin | Verifies Razorpay HMAC-SHA256 signature (`order_id|payment_id`), marks payment `SUCCESSFUL`, triggers pass generation. |
| `POST` | `/api/webhooks/razorpay` | Razorpay Webhook | Verifies `x-razorpay-signature`, checks `webhook_events` idempotency, handles `payment.captured`, `order.paid`, `payment.failed`, `refund.processed`. |
| `GET` | `/api/payments/:id/status` | Student (owner) / Admin | Returns live payment & pass issuance status. |

## 5. Digital & Printable PDF Passes

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `POST` | `/api/passes/generate` | Student (owner) / Admin | Ensures active pass & QR token exist (requires verified `SUCCESSFUL` payment). |
| `GET` | `/api/passes/:id` | Student (owner) / Admin | Returns pass metadata, QR data URL, and event instructions. |
| `GET` | `/api/passes/:id/download` | Student (owner) / Admin | Streams front & back print-ready A5 PDF pass (`application/pdf`). Blocked unless `ACTIVE` and `PAID`. |
| `POST` | `/api/passes/:id/regenerate` | Super Admin | Revokes old QR token, supersedes old pass, generates new pass version + PDF. |

## 6. Staff QR Entry Verification

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `POST` | `/api/entry/verify` | Event Staff / Admin | Validates scanned QR token, verification URL, or fallback Pass Code. Returns Green/Red status + student details & photo. |
| `POST` | `/api/entry/check-in` | Event Staff / Admin | Atomic `APPROVE` / `REJECT` check-in (`WHERE status='ACTIVE' AND entry_status='NOT_CHECKED_IN'`). Returns `409` on concurrent/duplicate attempts. |
| `GET` | `/api/entry/history` | Event Staff / Admin | Returns live gate check-in statistics and recent scan logs. |

## 7. Super Admin Management & Exports

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/api/admin/dashboard` | Super Admin | KPIs and chart data (trends, category breakdown, revenue, payment statuses, gate check-ins). |
| `GET` | `/api/admin/students` | Super Admin | Searchable, filterable, sortable, paginated registration list. |
| `POST` | `/api/admin/students/:id` | Super Admin | `CANCEL` registration (revokes pass & QR) or `TOGGLE_EDIT_UNLOCK`. |
| `GET` | `/api/admin/payments` | Super Admin | Searchable, paginated payment transaction records. |
| `POST` | `/api/admin/payments/:id/refund` | Super Admin | Processes full/partial refund (via Razorpay if configured) and revokes pass on full refund. |
| `GET` / `POST` | `/api/admin/passes` | Super Admin | Lists passes, cancels individual pass, or streams `.zip` archive of all active PDF passes. |
| `GET` | `/api/admin/reports` | Super Admin | Exports 9 report types in `json`, `xlsx`, `csv`, or `pdf`. |
| `GET` / `POST` | `/api/admin/categories` | Super Admin | Lists or creates registration categories. |
| `PATCH` / `DELETE` | `/api/admin/categories/:id` | Super Admin | Updates fee/capacity/dates or deletes/soft-disables category. |
| `GET` / `POST` | `/api/admin/staff` | Super Admin | Lists or creates Event Staff accounts. |
| `PATCH` | `/api/admin/staff/:id` | Super Admin | Updates staff gate assignment, password, or `isActive` status. |
| `PATCH` | `/api/admin/event` | Super Admin | Updates event settings, registration URL, toggles, and back-of-pass instructions. |
| `GET` | `/api/admin/audit-logs` | Super Admin | Lists chronological security & system audit logs. |
| `GET` | `/api/admin/notifications` | Super Admin | Lists Email & WhatsApp notification delivery logs. |
