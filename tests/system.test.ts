import { describe, expect, it, beforeAll } from "vitest";
import crypto from "crypto";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  computeRazorpayPaymentSignature,
  computeRazorpayWebhookSignature,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
} from "@/lib/razorpay";
import { validateImageUpload } from "@/lib/storage";
import { signSessionToken, verifySessionToken } from "@/lib/auth";
import { GET as getActiveEvent } from "@/app/api/events/active/route";
import { POST as uploadPhoto } from "@/app/api/uploads/photo/route";
import { POST as createRegistration } from "@/app/api/registrations/route";
import { POST as loginRoute } from "@/app/api/auth/login/route";
import { POST as requestOtpRoute } from "@/app/api/auth/request-otp/route";
import { POST as verifyOtpRoute } from "@/app/api/auth/verify-otp/route";
import { POST as razorpayWebhook } from "@/app/api/webhooks/razorpay/route";
import { POST as generatePassRoute } from "@/app/api/passes/generate/route";
import { GET as downloadPassRoute } from "@/app/api/passes/[id]/download/route";
import { POST as verifyEntryRoute } from "@/app/api/entry/verify/route";
import { POST as checkInEntryRoute } from "@/app/api/entry/check-in/route";
import { GET as adminDashboardRoute } from "@/app/api/admin/dashboard/route";
import { GET as adminReportsRoute } from "@/app/api/admin/reports/route";
import { PATCH as updateCategoryRoute } from "@/app/api/admin/categories/[id]/route";

// Minimal valid 1x1 PNG buffer
const VALID_PNG_BUFFER = Buffer.from(
  "89504e470d0a1a0a0000000d4948445200000001000000010802000000907753de0000000c4944415408d763f8ffff3f0005fe02fea73581840000000049454e44ae426082",
  "hex"
);

function makeJsonReq(url: string, method: string, body?: unknown, headers?: Record<string, string>) {
  return new NextRequest(url, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

describe("Security, Cryptographic Verification & Validation", () => {
  it("verifies valid Razorpay payment HMAC-SHA256 signatures and rejects tampered inputs", () => {
    const secret = "test_rzp_secret_12345";
    const sig = computeRazorpayPaymentSignature("order_ABC", "pay_XYZ", secret);

    expect(
      verifyRazorpayPaymentSignature({
        orderId: "order_ABC",
        paymentId: "pay_XYZ",
        signature: sig,
        secret,
      })
    ).toBe(true);

    expect(
      verifyRazorpayPaymentSignature({
        orderId: "order_ABC",
        paymentId: "pay_TAMPERED",
        signature: sig,
        secret,
      })
    ).toBe(false);
  });

  it("verifies Razorpay webhook HMAC-SHA256 signature", () => {
    const webhookSecret = "whsec_test_999";
    const rawBody = JSON.stringify({ event: "payment.captured" });
    const sig = computeRazorpayWebhookSignature(rawBody, webhookSecret);

    expect(verifyRazorpayWebhookSignature({ rawBody, signature: sig, webhookSecret })).toBe(true);
    expect(verifyRazorpayWebhookSignature({ rawBody: rawBody + " ", signature: sig, webhookSecret })).toBe(
      false
    );
  });

  it("validates image magic bytes and rejects spoofed or empty files", () => {
    expect(validateImageUpload(VALID_PNG_BUFFER, "image/png")).toEqual({ mime: "image/png", ext: "png" });
    expect(() => validateImageUpload(Buffer.from("not an image"), "image/jpeg")).toThrow();
    expect(() => validateImageUpload(Buffer.alloc(0), "image/png")).toThrow();
  });

  it("signs and verifies JWT session tokens", async () => {
    const token = await signSessionToken({
      sub: "user_1",
      role: "EVENT_STAFF",
      email: "staff@example.com",
      name: "Gate Staff",
    });
    const decoded = await verifySessionToken(token);
    expect(decoded?.role).toBe("EVENT_STAFF");
    expect(decoded?.email).toBe("staff@example.com");
  });
});

describe("End-to-End Event Lifecycle Integration Tests (PostgreSQL)", () => {
  let adminCookie = "";
  let staffCookie = "";
  let studentCookie = "";
  let eventId = "";
  let regularCategoryId = "";
  let limitedCategoryId = "";
  let registrationId = "";
  let passId = "";
  let qrToken = "";

  const uniqueSuffix = Date.now().toString(36);
  const studentEmail = `test.student.${uniqueSuffix}@college.edu`;
  const studentMobile = `+9198${String(Date.now()).slice(-8)}`;

  beforeAll(async () => {
    process.env.RAZORPAY_WEBHOOK_SECRET = "test_webhook_secret_for_vitest";
    const evRes = await getActiveEvent();
    const evData = await evRes.json();
    expect(evRes.status).toBe(200);
    eventId = evData.event.id;
    regularCategoryId = evData.event.categories[0].id;

    // Create a capacity=1 test category to verify capacity enforcement
    const capCat = await prisma.registrationCategory.create({
      data: {
        eventId,
        name: `Limited Test ${uniqueSuffix}`,
        slug: `limited-test-${uniqueSuffix}`,
        description: "Capacity 1 test tier",
        feeAmount: 750,
        capacity: 1,
        isActive: true,
        sortOrder: 99,
      },
    });
    limitedCategoryId = capCat.id;
  });

  it("authenticates Super Admin and Event Staff and enforces RBAC", async () => {
    const adminRes = await loginRoute(
      makeJsonReq("http://localhost:3000/api/auth/login", "POST", {
        email: process.env.SEED_ADMIN_EMAIL || "admin@enterprenex.local",
        password: process.env.SEED_ADMIN_PASSWORD || "ChangeMeAdmin!2026",
        role: "SUPER_ADMIN",
      })
    );
    expect(adminRes.status).toBe(200);
    const adminSetCookie = adminRes.headers.get("set-cookie") || "";
    adminCookie = adminSetCookie.split(";")[0];

    const staffRes = await loginRoute(
      makeJsonReq("http://localhost:3000/api/auth/login", "POST", {
        email: process.env.SEED_STAFF_EMAIL || "gate1@enterprenex.local",
        password: process.env.SEED_STAFF_PASSWORD || "ChangeMeStaff!2026",
        role: "EVENT_STAFF",
      })
    );
    expect(staffRes.status).toBe(200);
    const staffSetCookie = staffRes.headers.get("set-cookie") || "";
    staffCookie = staffSetCookie.split(";")[0];

    // Staff must be blocked (403) from Admin Dashboard & Student Exports
    const forbiddenDash = await adminDashboardRoute(
      makeJsonReq("http://localhost:3000/api/admin/dashboard", "GET", undefined, {
        Cookie: staffCookie,
      })
    );
    expect(forbiddenDash.status).toBe(403);

    const forbiddenReports = await adminReportsRoute(
      makeJsonReq("http://localhost:3000/api/admin/reports?type=student-database&format=csv", "GET", undefined, {
        Cookie: staffCookie,
      })
    );
    expect(forbiddenReports.status).toBe(403);
  });

  it("uploads student photo, registers student, blocks duplicate registration & enforces capacity", async () => {
    const formData = new FormData();
    formData.append("file", new File([VALID_PNG_BUFFER], "student.png", { type: "image/png" }));
    formData.append("folder", "photos");

    const uploadReq = new NextRequest("http://localhost:3000/api/uploads/photo", {
      method: "POST",
      body: formData,
    });
    const uploadRes = await uploadPhoto(uploadReq);
    expect(uploadRes.status).toBe(200);
    const uploaded = await uploadRes.json();
    expect(uploaded.key).toContain("photos/");

    const regPayload = {
      fullName: "Test Freshers Student",
      email: studentEmail,
      mobileNumber: studentMobile,
      photoKey: uploaded.key,
      photoUrl: uploaded.url,
      collegeName: "Test Engineering College",
      department: "Computer Science",
      academicYear: "First Year",
      className: "FE-CS",
      rollNumber: "CS101",
      categoryId: limitedCategoryId,
      termsAccepted: true,
      consentAccepted: true,
    };

    const regRes = await createRegistration(
      makeJsonReq("http://localhost:3000/api/registrations", "POST", regPayload)
    );
    expect(regRes.status).toBe(201);
    const regData = await regRes.json();
    registrationId = regData.registration.id;
    expect(regData.registration.registrationCode).toMatch(/^FR\d{2}-\d{6}$/);
    expect(regData.registration.feeSnapshot).toBe(750);
    studentCookie = (regRes.headers.get("set-cookie") || "").split(";")[0];

    // Duplicate registration attempt with same email/mobile must be rejected (409)
    const dupRes = await createRegistration(
      makeJsonReq("http://localhost:3000/api/registrations", "POST", regPayload)
    );
    expect(dupRes.status).toBe(409);

    // Second different student trying limited capacity=1 category must be rejected (409)
    const fullRes = await createRegistration(
      makeJsonReq("http://localhost:3000/api/registrations", "POST", {
        ...regPayload,
        email: `second.${uniqueSuffix}@college.edu`,
        mobileNumber: `+9197${String(Date.now()).slice(-8)}`,
      })
    );
    expect(fullRes.status).toBe(409);
  });

  it("blocks pass generation before payment and preserves feeSnapshot when admin changes category price", async () => {
    const prePayPass = await generatePassRoute(
      makeJsonReq(
        "http://localhost:3000/api/passes/generate",
        "POST",
        { registrationId },
        { Cookie: studentCookie }
      )
    );
    expect(prePayPass.status).toBe(400);

    // Admin updates category fee from 750 to 999
    const patchCat = await updateCategoryRoute(
      makeJsonReq(
        `http://localhost:3000/api/admin/categories/${limitedCategoryId}`,
        "PATCH",
        { feeAmount: 999 },
        { Cookie: adminCookie }
      ),
      { params: Promise.resolve({ id: limitedCategoryId }) }
    );
    expect(patchCat.status).toBe(200);

    const regCheck = await prisma.registration.findUnique({ where: { id: registrationId } });
    expect(Number(regCheck?.feeSnapshot)).toBe(750);
  });

  it("supports student OTP authentication", async () => {
    const otpReq = await requestOtpRoute(
      makeJsonReq("http://localhost:3000/api/auth/request-otp", "POST", {
        identifier: studentEmail,
      })
    );
    expect(otpReq.status).toBe(200);
    const otpData = await otpReq.json();
    expect(otpData.devOtpHint).toMatch(/^\d{6}$/);

    const otpVerify = await verifyOtpRoute(
      makeJsonReq("http://localhost:3000/api/auth/verify-otp", "POST", {
        identifier: studentEmail,
        otp: otpData.devOtpHint,
      })
    );
    expect(otpVerify.status).toBe(200);
  });

  it("verifies Razorpay webhook signature, handles idempotency, and generates PDF & QR pass", async () => {
    const orderId = `order_test_${uniqueSuffix}`;
    const rzpPayId = `pay_test_${uniqueSuffix}`;

    await prisma.payment.create({
      data: {
        internalPaymentId: `PAY-TEST-${uniqueSuffix}`,
        registrationId,
        razorpayOrderId: orderId,
        amount: 750,
        currency: "INR",
        status: "CREATED",
      },
    });

    const webhookBody = JSON.stringify({
      event: "payment.captured",
      payload: {
        payment: {
          entity: {
            id: rzpPayId,
            order_id: orderId,
            amount: 75000,
            method: "upi",
            status: "captured",
          },
        },
      },
    });

    // Reject invalid signature
    const badSigRes = await razorpayWebhook(
      new NextRequest("http://localhost:3000/api/webhooks/razorpay", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-razorpay-signature": "invalid_sig",
          "x-razorpay-event-id": `evt_bad_${uniqueSuffix}`,
        },
        body: webhookBody,
      })
    );
    expect(badSigRes.status).toBe(400);

    // Valid webhook
    const validSig = computeRazorpayWebhookSignature(
      webhookBody,
      process.env.RAZORPAY_WEBHOOK_SECRET!
    );
    const eventIdHeader = `evt_ok_${uniqueSuffix}`;

    const goodWhRes = await razorpayWebhook(
      new NextRequest("http://localhost:3000/api/webhooks/razorpay", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-razorpay-signature": validSig,
          "x-razorpay-event-id": eventIdHeader,
        },
        body: webhookBody,
      })
    );
    expect(goodWhRes.status).toBe(200);

    // Duplicate webhook delivery must be idempotent
    const dupWhRes = await razorpayWebhook(
      new NextRequest("http://localhost:3000/api/webhooks/razorpay", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-razorpay-signature": validSig,
          "x-razorpay-event-id": eventIdHeader,
        },
        body: webhookBody,
      })
    );
    const dupWhData = await dupWhRes.json();
    expect(dupWhData.duplicate).toBe(true);

    // Verify pass & QR token exist and PDF downloads cleanly
    const activePasses = await prisma.pass.findMany({
      where: { registrationId, status: "ACTIVE" },
      include: { qrToken: true },
    });
    expect(activePasses.length).toBe(1);
    passId = activePasses[0].id;
    qrToken = activePasses[0].qrToken!.token;

    const pdfRes = await downloadPassRoute(
      makeJsonReq(`http://localhost:3000/api/passes/${passId}/download`, "GET", undefined, {
        Cookie: studentCookie,
      }),
      { params: Promise.resolve({ id: passId }) }
    );
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers.get("content-type")).toBe("application/pdf");
    const pdfBuf = Buffer.from(await pdfRes.arrayBuffer());
    expect(pdfBuf.subarray(0, 4).toString("ascii")).toBe("%PDF");
  });

  it("verifies QR token and prevents simultaneous duplicate check-ins atomically", async () => {
    const verifyRes = await verifyEntryRoute(
      makeJsonReq(
        "http://localhost:3000/api/entry/verify",
        "POST",
        { tokenOrUrl: `https://example.com/verify/${qrToken}`, gateId: "Gate 1" },
        { Cookie: staffCookie }
      )
    );
    expect(verifyRes.status).toBe(200);
    const verifyData = await verifyRes.json();
    expect(verifyData.eligible).toBe(true);
    expect(verifyData.color).toBe("GREEN");

    // Simulate two staff members approving the same pass concurrently
    const [resA, resB] = await Promise.all([
      checkInEntryRoute(
        makeJsonReq(
          "http://localhost:3000/api/entry/check-in",
          "POST",
          { passId, gateId: "Gate 1", decision: "APPROVE" },
          { Cookie: staffCookie }
        )
      ),
      checkInEntryRoute(
        makeJsonReq(
          "http://localhost:3000/api/entry/check-in",
          "POST",
          { passId, gateId: "Gate 2", decision: "APPROVE" },
          { Cookie: staffCookie }
        )
      ),
    ]);

    const statuses = [resA.status, resB.status].sort();
    expect(statuses).toEqual([200, 409]);

    // Subsequent scan must report DUPLICATE_ENTRY in RED
    const reScanRes = await verifyEntryRoute(
      makeJsonReq(
        "http://localhost:3000/api/entry/verify",
        "POST",
        { tokenOrUrl: qrToken, gateId: "Gate 1" },
        { Cookie: staffCookie }
      )
    );
    const reScanData = await reScanRes.json();
    expect(reScanData.eligible).toBe(false);
    expect(reScanData.color).toBe("RED");
    expect(reScanData.scanResult).toBe("DUPLICATE_ENTRY");
  });

  it("enforces strict academic-year and role payment category locks (99 / 149 / 249)", async () => {
    const activeCats = await prisma.registrationCategory.findMany({
      where: { eventId, isActive: true },
    });
    const fyCat = activeCats.find((c) => c.slug === "first-year-student");
    const syTyCat = activeCats.find((c) => c.slug === "second-third-year-student");
    const staffCat = activeCats.find((c) => c.slug === "guest-staff");
    expect(fyCat).toBeTruthy();
    expect(syTyCat).toBeTruthy();
    expect(staffCat).toBeTruthy();

    const basePayload = {
      fullName: "Year Lock Tester",
      email: `lock.${uniqueSuffix}@college.edu`,
      mobileNumber: `+9196${String(Date.now()).slice(-8)}`,
      photoKey: "photos/lock-test.png",
      photoUrl: "/api/files/photos/lock-test.png",
      collegeName: "SYCET",
      department: "CSE",
      className: "SY-CSE",
      rollNumber: "SY01",
      termsAccepted: true,
      consentAccepted: true,
    };

    // 2nd year trying 1st year ₹99 tier -> blocked (400)
    const syTryingFy = await createRegistration(
      makeJsonReq("http://localhost:3000/api/registrations", "POST", {
        ...basePayload,
        academicYear: "Second Year",
        categoryId: fyCat!.id,
      })
    );
    expect(syTryingFy.status).toBe(400);

    // 3rd year trying Guest/Staff ₹249 tier -> blocked (400)
    const tyTryingStaff = await createRegistration(
      makeJsonReq("http://localhost:3000/api/registrations", "POST", {
        ...basePayload,
        academicYear: "Third Year",
        categoryId: staffCat!.id,
      })
    );
    expect(tyTryingStaff.status).toBe(400);

    // 1st year trying ₹149 tier -> blocked (400)
    const fyTryingSy = await createRegistration(
      makeJsonReq("http://localhost:3000/api/registrations", "POST", {
        ...basePayload,
        academicYear: "First Year",
        categoryId: syTyCat!.id,
      })
    );
    expect(fyTryingSy.status).toBe(400);

    // Guest / Staff trying ₹99 tier -> blocked (400)
    const staffTryingFy = await createRegistration(
      makeJsonReq("http://localhost:3000/api/registrations", "POST", {
        ...basePayload,
        academicYear: "Guest / Staff",
        categoryId: fyCat!.id,
      })
    );
    expect(staffTryingFy.status).toBe(400);

    // Matching 2nd year on ₹149 tier -> succeeds cleanly
    const validSy = await createRegistration(
      makeJsonReq("http://localhost:3000/api/registrations", "POST", {
        ...basePayload,
        academicYear: "Second Year",
        categoryId: syTyCat!.id,
      })
    );
    expect(validSy.status).toBe(201);
    const validData = await validSy.json();
    expect(validData.registration.feeSnapshot).toBe(149);

    // Cleanup lock test student/registration
    await prisma.registration.deleteMany({ where: { id: validData.registration.id } });
    await prisma.student.deleteMany({ where: { email: basePayload.email } });
  });

  it("exports Admin reports in Excel, CSV, and PDF and loads dashboard KPIs", async () => {
    const dashRes = await adminDashboardRoute(
      makeJsonReq("http://localhost:3000/api/admin/dashboard", "GET", undefined, {
        Cookie: adminCookie,
      })
    );
    expect(dashRes.status).toBe(200);
    const dashData = await dashRes.json();
    expect(dashData.kpis.totalRegistrations).toBeGreaterThanOrEqual(1);
    expect(dashData.kpis.totalCheckIns).toBeGreaterThanOrEqual(1);

    for (const format of ["xlsx", "csv", "pdf"]) {
      const repRes = await adminReportsRoute(
        makeJsonReq(
          `http://localhost:3000/api/admin/reports?type=student-database&format=${format}`,
          "GET",
          undefined,
          { Cookie: adminCookie }
        )
      );
      expect(repRes.status).toBe(200);
      const buf = Buffer.from(await repRes.arrayBuffer());
      expect(buf.length).toBeGreaterThan(20);
    }

    // Cleanup test category & test registration so seed state stays clean if desired
    await prisma.entryLog.deleteMany({ where: { passId } });
    await prisma.qrToken.deleteMany({ where: { registrationId } });
    await prisma.pass.deleteMany({ where: { registrationId } });
    await prisma.payment.deleteMany({ where: { registrationId } });
    await prisma.registration.deleteMany({ where: { id: registrationId } });
    await prisma.student.deleteMany({ where: { email: studentEmail } });
    await prisma.registrationCategory.deleteMany({ where: { id: limitedCategoryId } });
    expect(regularCategoryId).toBeTruthy();
    expect(crypto.randomUUID()).toBeTruthy();
  });
});
