import { prisma } from "@/lib/prisma";
import { generateQrCodeDataUrl } from "@/lib/pass-generator";

export async function getActiveEventWithCategories() {
  const event = await prisma.event.findFirst({
    where: { isActive: true },
    include: {
      instructions: true,
      categories: {
        orderBy: { sortOrder: "asc" },
      },
    },
  });

  if (!event) return null;

  const activeCounts = await prisma.registration.groupBy({
    by: ["categoryId"],
    where: {
      eventId: event.id,
      status: { notIn: ["CANCELLED", "REFUNDED"] },
    },
    _count: { _all: true },
  });

  const countMap = new Map(activeCounts.map((c) => [c.categoryId, c._count._all]));
  const now = new Date();

  const categoriesWithAvailability = event.categories.map((cat) => {
    const used = countMap.get(cat.id) ?? 0;
    const availableSlots = Math.max(0, cat.capacity - used);
    const withinWindow =
      (!cat.opensAt || cat.opensAt <= now) && (!cat.closesAt || cat.closesAt >= now);
    const isAvailable =
      event.isRegistrationOpen &&
      event.registrationDeadline >= now &&
      cat.isActive &&
      withinWindow &&
      availableSlots > 0;

    return {
      id: cat.id,
      eventId: cat.eventId,
      name: cat.name,
      slug: cat.slug,
      description: cat.description,
      feeAmount: Number(cat.feeAmount),
      capacity: cat.capacity,
      registeredCount: used,
      availableSlots,
      opensAt: cat.opensAt,
      closesAt: cat.closesAt,
      isActive: cat.isActive,
      isAvailable,
      sortOrder: cat.sortOrder,
    };
  });

  const registrationQrDataUrl = await generateQrCodeDataUrl(event.registrationUrl);

  return {
    ...event,
    registrationQrDataUrl,
    categories: categoriesWithAvailability,
  };
}
