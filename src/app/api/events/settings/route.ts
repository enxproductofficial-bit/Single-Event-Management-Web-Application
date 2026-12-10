import { NextRequest, NextResponse } from "next/server";
import { getActiveEventWithCategories } from "@/lib/event-data";
import { getSessionFromRequest } from "@/lib/auth";
import { isRazorpayConfigured } from "@/lib/razorpay";

export async function GET(req: NextRequest) {
  try {
    const event = await getActiveEventWithCategories();
    if (!event) {
      return NextResponse.json({ error: "Event not configured" }, { status: 404 });
    }
    const session = await getSessionFromRequest(req);
    const isAdmin = session?.role === "SUPER_ADMIN";

    return NextResponse.json({
      event: {
        id: event.id,
        slug: event.slug,
        name: event.name,
        tagline: event.tagline,
        description: event.description,
        logoUrl: event.logoUrl,
        bannerUrl: event.bannerUrl,
        eventDate: event.eventDate,
        venue: event.venue,
        registrationUrl: event.registrationUrl,
        registrationDeadline: event.registrationDeadline,
        isRegistrationOpen: event.isRegistrationOpen,
        termsAndConditions: event.termsAndConditions,
        organizerName: event.organizerName,
        organizerEmail: event.organizerEmail,
        organizerPhone: event.organizerPhone,
        emergencyContact: event.emergencyContact,
        instructions: event.instructions,
        registrationQrDataUrl: event.registrationQrDataUrl,
        ...(isAdmin
          ? {
              emailEnabled: event.emailEnabled,
              whatsappEnabled: event.whatsappEnabled,
              retentionDays: event.retentionDays,
              razorpayConfigured: isRazorpayConfigured(),
            }
          : {}),
      },
    });
  } catch (err) {
    console.error("[api/events/settings] Error:", err);
    return NextResponse.json({ error: "Failed to load event settings" }, { status: 500 });
  }
}
