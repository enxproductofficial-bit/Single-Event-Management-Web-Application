import { NextResponse } from "next/server";
import { getActiveEventWithCategories } from "@/lib/event-data";

export async function GET() {
  try {
    const event = await getActiveEventWithCategories();
    if (!event) {
      return NextResponse.json({ categories: [] });
    }
    return NextResponse.json({ categories: event.categories });
  } catch (err) {
    console.error("[api/events/categories] Error:", err);
    return NextResponse.json({ error: "Failed to load categories" }, { status: 500 });
  }
}
