import fs from "fs";
import path from "path";
import { getNoteAssetsDir } from "@/db";
import { createId } from "@/lib/utils";
import { ApiError } from "@/shared/api/route-handler";

const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB

const MIME_BY_EXT: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
};

const SAFE_ASSET_NAME_RE = /^[A-Za-z0-9_-]{4,120}\.(png|jpg|jpeg|webp|gif)$/i;

/**
 * Inspect file header magic bytes to determine image type safely.
 */
export function detectImageFormat(
  buffer: Buffer
): { ext: ".png" | ".jpg" | ".webp" | ".gif"; contentType: string } | null {
  if (buffer.length < 12) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A (full 8-byte signature)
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
    return { ext: ".png", contentType: "image/png" };
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ext: ".jpg", contentType: "image/jpeg" };
  }

  // GIF: full 6-byte GIF87a or GIF89a signature
  if (
    buffer[0] === 0x47 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x38 &&
    (buffer[4] === 0x37 || buffer[4] === 0x39) &&
    buffer[5] === 0x61
  ) {
    return { ext: ".gif", contentType: "image/gif" };
  }

  // WEBP: RIFF....WEBP
  if (
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return { ext: ".webp", contentType: "image/webp" };
  }

  return null;
}

export interface SavedNoteImageAsset {
  fileName: string;
  url: string;
  contentType: string;
  size: number;
  markdown: string;
}

export function saveNoteImageAsset(
  buffer: Buffer,
  altLabel = "image"
): SavedNoteImageAsset {
  if (!buffer || buffer.length === 0) {
    throw new ApiError(400, "Empty image file");
  }
  if (buffer.length > MAX_IMAGE_BYTES) {
    throw new ApiError(400, "Image exceeds 10 MB limit");
  }

  const detected = detectImageFormat(buffer);
  if (!detected) {
    throw new ApiError(
      400,
      "Unsupported image format. Please use PNG, JPEG, WebP, or GIF."
    );
  }

  const dir = getNoteAssetsDir();
  const fileName = `${createId("img")}${detected.ext}`;
  const fullPath = path.join(dir, fileName);
  fs.writeFileSync(fullPath, buffer);

  const safeAlt = altLabel
    .replace(/\.[^.]+$/, "")
    .replace(/[\[\]\r\n]/g, " ")
    .trim()
    .slice(0, 80) || "image";
  const url = `/api/notes/assets/${fileName}`;

  return {
    fileName,
    url,
    contentType: detected.contentType,
    size: buffer.length,
    markdown: `![${safeAlt}](${url})`,
  };
}

export function resolveNoteImageAsset(
  fileName: string
): { filePath: string; contentType: string } | null {
  if (!SAFE_ASSET_NAME_RE.test(fileName)) return null;
  if (
    fileName.includes("..") ||
    fileName.includes("/") ||
    fileName.includes("\\") ||
    fileName.includes("\0")
  ) {
    return null;
  }

  const root = path.resolve(getNoteAssetsDir());
  const candidate = path.resolve(root, fileName);
  if (!candidate.startsWith(root + path.sep)) return null;
  if (!fs.existsSync(candidate)) return null;

  const stat = fs.statSync(candidate);
  if (!stat.isFile()) return null;

  const realRoot = fs.realpathSync(root);
  const realCandidate = fs.realpathSync(candidate);
  if (!realCandidate.startsWith(realRoot + path.sep)) return null;

  const ext = path.extname(realCandidate).toLowerCase();
  const contentType = MIME_BY_EXT[ext];
  if (!contentType) return null;

  return { filePath: realCandidate, contentType };
}
