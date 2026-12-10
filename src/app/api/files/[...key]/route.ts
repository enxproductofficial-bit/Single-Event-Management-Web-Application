import { NextRequest } from "next/server";
import { readObject } from "@/lib/storage";
import { getSessionFromRequest } from "@/lib/auth";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ key: string[] }> }
) {
  try {
    const { key } = await context.params;
    const joinedKey = key.join("/");
    if (!joinedKey || joinedKey.includes("..")) {
      return Response.json({ error: "Invalid file path" }, { status: 400 });
    }

    // Restrict PDF pass files to authenticated users (Admin or Student)
    if (joinedKey.startsWith("passes/")) {
      const session = await getSessionFromRequest(req);
      if (!session) {
        return Response.json({ error: "Authentication required" }, { status: 401 });
      }
    }

    const obj = await readObject(joinedKey);
    if (!obj) {
      return Response.json({ error: "File not found" }, { status: 404 });
    }

    return new Response(new Uint8Array(obj.buffer), {
      status: 200,
      headers: {
        "Content-Type": obj.contentType,
        "Cache-Control": joinedKey.startsWith("passes/") ? "private, no-store" : "public, max-age=86400",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return Response.json({ error: "Unable to read file" }, { status: 400 });
  }
}
