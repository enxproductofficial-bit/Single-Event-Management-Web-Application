import { Suspense } from "react";
import { connection } from "next/server";
import { getActiveEventWithCategories } from "@/lib/event-data";
import { LandingClient, type PublicEventData } from "@/components/LandingClient";

async function DynamicLanding() {
  await connection();
  let event: Awaited<ReturnType<typeof getActiveEventWithCategories>> = null;
  try {
    event = await getActiveEventWithCategories();
  } catch (err) {
    console.error("[HomePage] Failed to load active event:", err);
  }

  const serialized: PublicEventData | null = event
    ? {
        id: event.id,
        name: event.name,
        tagline: event.tagline,
        description: event.description,
        logoUrl: event.logoUrl,
        bannerUrl: event.bannerUrl,
        eventDate: event.eventDate.toISOString(),
        venue: event.venue,
        registrationUrl: event.registrationUrl,
        registrationDeadline: event.registrationDeadline.toISOString(),
        isRegistrationOpen: event.isRegistrationOpen,
        termsAndConditions: event.termsAndConditions,
        organizerName: event.organizerName,
        organizerEmail: event.organizerEmail,
        organizerPhone: event.organizerPhone,
        emergencyContact: event.emergencyContact,
        registrationQrDataUrl: event.registrationQrDataUrl,
        instructions: event.instructions,
        categories: event.categories.map((c) => ({
          id: c.id,
          name: c.name,
          description: c.description,
          feeAmount: c.feeAmount,
          capacity: c.capacity,
          registeredCount: c.registeredCount,
          availableSlots: c.availableSlots,
          isActive: c.isActive,
          isAvailable: c.isAvailable,
        })),
      }
    : null;

  return <LandingClient event={serialized} />;
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-500">
          Loading event portal...
        </div>
      }
    >
      <DynamicLanding />
    </Suspense>
  );
}
