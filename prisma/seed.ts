import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

try {
  (process as NodeJS.Process & { loadEnvFile?: () => void }).loadEnvFile?.();
} catch {
  // Ignore if .env is absent or env vars are already injected
}

const prisma = new PrismaClient();

async function main() {
  const adminEmail = (process.env.SEED_ADMIN_EMAIL || "admin@enterprenex.local").toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || "ChangeMeAdmin!2026";
  const staffEmail = (process.env.SEED_STAFF_EMAIL || "gate1@enterprenex.local").toLowerCase();
  const staffPassword = process.env.SEED_STAFF_PASSWORD || "ChangeMeStaff!2026";

  const adminHash = await bcrypt.hash(adminPassword, 12);
  const staffHash = await bcrypt.hash(staffPassword, 12);

  await prisma.admin.upsert({
    where: { email: adminEmail },
    update: {
      name: "Super Admin",
      passwordHash: adminHash,
      role: "SUPER_ADMIN",
      isActive: true,
    },
    create: {
      name: "Super Admin",
      email: adminEmail,
      passwordHash: adminHash,
      role: "SUPER_ADMIN",
      isActive: true,
    },
  });

  await prisma.admin.updateMany({
    where: { email: { not: adminEmail } },
    data: { isActive: false },
  });

  const existingStaff = await prisma.staff.findFirst({
    where: { OR: [{ email: staffEmail }, { staffCode: "STF-001" }] },
  });
  if (existingStaff) {
    await prisma.staff.update({
      where: { id: existingStaff.id },
      data: {
        name: "Gate 1 Verifier",
        email: staffEmail,
        phone: "+91-8329771399",
        passwordHash: staffHash,
        assignedGate: "Gate 1 - Main Entrance",
        isActive: true,
      },
    });
  } else {
    await prisma.staff.create({
      data: {
        staffCode: "STF-001",
        name: "Gate 1 Verifier",
        email: staffEmail,
        phone: "+91-8329771399",
        passwordHash: staffHash,
        assignedGate: "Gate 1 - Main Entrance",
        isActive: true,
      },
    });
  }

  await prisma.staff.updateMany({
    where: { email: { not: staffEmail } },
    data: { isActive: false },
  });

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  const existingEvent = await prisma.event.findFirst({ where: { isActive: true } });
  const eventPayload = {
    name: "Antyodaya 2026 — Freshers Party",
    tagline: "Welcome to Shreeyash College of Engineering & Technology",
    description:
      "Official registration and digital QR entry pass portal for Antyodaya 2026 at Shreeyash College of Engineering & Technology, Chhatrapati Sambhajinagar. Register online, complete Razorpay payment, and receive your personalized digital & printable QR entry pass.",
    logoUrl: "/images/antyodaya-2026-logo.jpg",
    eventDate: new Date("2026-12-26T18:00:00+05:30"),
    venue: "Shreeyash College of Engineering & Technology, Chhatrapati Sambhajinagar",
    registrationUrl: `${appUrl}/register`,
    registrationDeadline: new Date("2026-12-22T23:59:59+05:30"),
    isRegistrationOpen: true,
    termsAndConditions:
      "1. Passes are strictly non-transferable and valid for one-time entry only.\n2. Valid college photo ID is mandatory alongside the QR pass at the entry gate.\n3. Fees once paid are subject to the organizer's official cancellation/refund policy.\n4. Prohibited items (alcohol, sharp objects, unauthorized substances) are strictly banned inside the venue.",
    organizerName:
      "Om Pawar (Head) • Rohit Pawar (Co-Head) • Dr. H. A. Khawal (Faculty Co-Ordinator)",
    organizerEmail: "events@sycet.org",
    organizerPhone: "Om Pawar: +91 8329771399 | Rohit Pawar: +91 8767443493",
    emergencyContact: "Dr. H. A. Khawal (Faculty Co-Ordinator): +91 8208504071",
  };

  const instructionsPayload = {
    reportingTime: "5:00 PM IST",
    entryTiming: "5:00 PM – 7:30 PM IST",
    studentIdRequirement: "Original College ID Card + Government Photo ID required at gate.",
    nonTransferablePolicy: "This pass is issued exclusively to the named student and is non-transferable.",
    oneTimeEntryPolicy: "QR pass permits single entry only. Re-entry after exit is not allowed.",
    prohibitedItems: "Alcohol, tobacco, sharp objects, outside food/beverages, and unauthorized cameras.",
    dressCode: "Smart Ethnic / Formal Evening Wear",
    emergencyContact: "Dr. H. A. Khawal (Faculty Co-Ordinator): +91 8208504071",
    organizerContact: "Om Pawar: 8329771399 | Rohit Pawar: 8767443493",
    generalGuidelines:
      "Arrive 30 minutes prior to entry closing time. Keep screen brightness high when presenting your mobile QR pass or bring a clear A4 printout.",
  };

  const categorySpecs = [
    {
      name: "1st Year Student",
      slug: "first-year-student",
      description: "Locked exclusively for 1st Year students.",
      feeAmount: 99,
      capacity: 300,
      sortOrder: 1,
    },
    {
      name: "2nd & 3rd Year Student",
      slug: "second-third-year-student",
      description: "Locked exclusively for 2nd & 3rd Year students.",
      feeAmount: 149,
      capacity: 250,
      sortOrder: 2,
    },
    {
      name: "Guest / Staff",
      slug: "guest-staff",
      description: "Locked exclusively for Teaching / Non-Teaching Staff & External Guests.",
      feeAmount: 249,
      capacity: 100,
      sortOrder: 3,
    },
  ];

  let targetEventId = existingEvent?.id;
  if (!existingEvent) {
    const event = await prisma.event.create({
      data: {
        slug: "antyodaya-2026",
        ...eventPayload,
        emailEnabled: true,
        whatsappEnabled: false,
        retentionDays: 180,
        isActive: true,
        instructions: {
          create: instructionsPayload,
        },
        categories: {
          create: categorySpecs.map((c) => ({ ...c, isActive: true })),
        },
      },
    });
    targetEventId = event.id;
    console.log(`[seed] Created event: ${event.name} (${event.id})`);
  } else {
    if (existingEvent.tagline?.includes("Welcome Night")) {
      await prisma.event.update({
        where: { id: existingEvent.id },
        data: { tagline: eventPayload.tagline },
      });
    }
    console.log(`[seed] Active event already exists (${existingEvent.name}); preserving admin customizations.`);
  }

  if (targetEventId) {
    for (const spec of categorySpecs) {
      await prisma.registrationCategory.upsert({
        where: { eventId_slug: { eventId: targetEventId, slug: spec.slug } },
        update: {
          name: spec.name,
          description: spec.description,
          feeAmount: spec.feeAmount,
          capacity: spec.capacity,
          sortOrder: spec.sortOrder,
          isActive: true,
        },
        create: {
          eventId: targetEventId,
          ...spec,
          isActive: true,
        },
      });
    }

    const legacySlugs = ["regular-student", "couple-entry", "vip-entry", "guest-entry"];
    await prisma.registrationCategory.deleteMany({
      where: {
        eventId: targetEventId,
        slug: { in: legacySlugs },
        registrations: { none: {} },
      },
    });
    await prisma.registrationCategory.updateMany({
      where: {
        eventId: targetEventId,
        slug: { in: legacySlugs },
      },
      data: { isActive: false },
    });
  }

  console.log("[seed] Seed completed successfully.");
}

main()
  .catch((err) => {
    console.error("[seed] Error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
