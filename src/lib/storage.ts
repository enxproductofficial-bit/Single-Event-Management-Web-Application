import fs from "fs/promises";
import path from "path";
import crypto from "crypto";
import { S3Client, PutObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
import { get as getVercelBlob, put as putVercelBlob } from "@vercel/blob";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

export const ALLOWED_IMAGE_MIMES = new Set(["image/jpeg", "image/png", "image/webp"]);

export function detectImageMimeFromBytes(buffer: Buffer): string | null {
  if (buffer.length < 12) return null;
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return "image/png";
  }
  // WEBP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}

export function validateImageUpload(buffer: Buffer, declaredMime?: string): { mime: string; ext: string } {
  if (buffer.length === 0) {
    throw new Error("Uploaded image file is empty.");
  }
  if (buffer.length > MAX_IMAGE_BYTES) {
    throw new Error("Image exceeds maximum allowed size of 5 MB.");
  }
  const detectedMime = detectImageMimeFromBytes(buffer);
  if (!detectedMime || !ALLOWED_IMAGE_MIMES.has(detectedMime)) {
    throw new Error("Invalid image format. Only JPEG, PNG, and WebP photographs are allowed.");
  }
  if (declaredMime && declaredMime !== "application/octet-stream" && declaredMime !== detectedMime) {
    // Allow image/jpg alias for image/jpeg
    if (!(declaredMime === "image/jpg" && detectedMime === "image/jpeg")) {
      throw new Error("Image MIME type does not match actual file signature.");
    }
  }
  const ext = detectedMime === "image/jpeg" ? "jpg" : detectedMime === "image/png" ? "png" : "webp";
  return { mime: detectedMime, ext };
}

function isS3StorageEnabled(): boolean {
  return (
    process.env.STORAGE_PROVIDER === "s3" &&
    Boolean(process.env.S3_BUCKET && process.env.S3_ACCESS_KEY_ID && process.env.S3_SECRET_ACCESS_KEY)
  );
}

function getS3Client(): S3Client {
  return new S3Client({
    region: process.env.S3_REGION || "auto",
    endpoint: process.env.S3_ENDPOINT || undefined,
    credentials: {
      accessKeyId: process.env.S3_ACCESS_KEY_ID || "",
      secretAccessKey: process.env.S3_SECRET_ACCESS_KEY || "",
    },
    forcePathStyle: Boolean(process.env.S3_ENDPOINT),
  });
}

function isVercelBlobEnabled(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
}

function getVercelBlobAccess(): "public" | "private" {
  return process.env.BLOB_ACCESS === "private" ? "private" : "public";
}

function getLocalStorageRoot(): string {
  if (process.env.VERCEL) {
    return path.join("/tmp", "storage");
  }
  return path.resolve(process.cwd(), "storage");
}

function sanitizeStorageKey(key: string): string {
  const normalized = key.replace(/\\/g, "/").replace(/^\/+/, "");
  if (normalized.includes("..")) {
    throw new Error("Invalid storage key");
  }
  return normalized;
}

export async function uploadObject(params: {
  folder: "photos" | "passes" | "events";
  filenameHint: string;
  contentType: string;
  body: Buffer;
}): Promise<{ key: string; url: string }> {
  const safeHint = params.filenameHint.replace(/[^a-zA-Z0-9._-]/g, "_");
  const randomPrefix = crypto.randomBytes(8).toString("hex");
  const key = sanitizeStorageKey(`${params.folder}/${randomPrefix}-${safeHint}`);

  if (isVercelBlobEnabled()) {
    const blobAccess = getVercelBlobAccess();
    const blob = await putVercelBlob(key, params.body, {
      access: blobAccess,
      addRandomSuffix: false,
      contentType: params.contentType,
    });
    return { key, url: blobAccess === "public" ? blob.url : `/api/files/${key}` };
  }

  if (isS3StorageEnabled()) {
    const client = getS3Client();
    await client.send(
      new PutObjectCommand({
        Bucket: process.env.S3_BUCKET!,
        Key: key,
        Body: params.body,
        ContentType: params.contentType,
      })
    );
    const publicBase = process.env.S3_PUBLIC_BASE_URL?.replace(/\/+$/, "");
    const url = publicBase ? `${publicBase}/${key}` : `/api/files/${key}`;
    return { key, url };
  }

  const fullPath = path.join(getLocalStorageRoot(), key);
  await fs.mkdir(path.dirname(fullPath), { recursive: true });
  await fs.writeFile(fullPath, params.body);
  return { key, url: `/api/files/${key}` };
}

export async function readObject(key: string): Promise<{ buffer: Buffer; contentType: string } | null> {
  const safeKey = sanitizeStorageKey(key);

  if (isVercelBlobEnabled()) {
    try {
      const result = await getVercelBlob(safeKey, { access: getVercelBlobAccess() });
      if (!result || result.statusCode !== 200 || !result.stream) return null;
      const arrayBuf = await new Response(result.stream).arrayBuffer();
      return {
        buffer: Buffer.from(arrayBuf),
        contentType: result.blob.contentType || inferContentType(safeKey),
      };
    } catch {
      return null;
    }
  }

  if (isS3StorageEnabled()) {
    try {
      const client = getS3Client();
      const resp = await client.send(
        new GetObjectCommand({
          Bucket: process.env.S3_BUCKET!,
          Key: safeKey,
        })
      );
      if (!resp.Body) return null;
      const chunks: Uint8Array[] = [];
      for await (const chunk of resp.Body as AsyncIterable<Uint8Array>) {
        chunks.push(chunk);
      }
      return {
        buffer: Buffer.concat(chunks),
        contentType: resp.ContentType || inferContentType(safeKey),
      };
    } catch {
      return null;
    }
  }

  const fullPath = path.resolve(getLocalStorageRoot(), safeKey);
  const root = getLocalStorageRoot();
  if (!fullPath.startsWith(root)) {
    throw new Error("Path traversal blocked");
  }
  try {
    const buffer = await fs.readFile(fullPath);
    return { buffer, contentType: inferContentType(safeKey) };
  } catch {
    return null;
  }
}

function inferContentType(key: string): string {
  const ext = path.extname(key).toLowerCase();
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  if (ext === ".png") return "image/png";
  if (ext === ".webp") return "image/webp";
  if (ext === ".pdf") return "application/pdf";
  return "application/octet-stream";
}
