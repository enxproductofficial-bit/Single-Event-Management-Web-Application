import { NextResponse } from "next/server";
import { getActiveEventWithCategories } from "@/lib/event-data";

export async function GET() {
  try {
    const event = await getActiveEventWithCategories();
    if (!event) {
      return NextResponse.json({ error: "No active event configured." }, { status: 404 });
    }
    return NextResponse.json({ event });
  } catch (err) {
    console.error("[api/events/active] Error:", err);
    return NextResponse.json({ error: "Failed to load active event" }, { status: 500 });
  }
}
