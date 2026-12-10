import { NextRequest } from "next/server";
import { uploadObject, validateImageUpload } from "@/lib/storage";
import { getSessionFromRequest } from "@/lib/auth";

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get("file");
    const folderRaw = String(formData.get("folder") || "photos");

    if (!(file instanceof File)) {
      return Response.json({ error: "Image file is required." }, { status: 400 });
    }

    if (folderRaw === "events") {
      const session = await getSessionFromRequest(req);
      if (!session || session.role !== "SUPER_ADMIN") {
        return Response.json({ error: "Only Super Admin can upload event assets." }, { status: 403 });
      }
    }

    const folder = folderRaw === "events" ? "events" : "photos";
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const validated = validateImageUpload(buffer, file.type);
    const uploaded = await uploadObject({
      folder,
      filenameHint: `upload.${validated.ext}`,
      contentType: validated.mime,
      body: buffer,
    });

    return Response.json({
      key: uploaded.key,
      url: uploaded.url,
      mime: validated.mime,
      size: buffer.length,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to upload image";
    return Response.json({ error: message }, { status: 400 });
  }
}
