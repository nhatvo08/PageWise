import fs from "fs";
import path from "path";
import { getUploadsDir } from "@/db";

const MEDIA_MIME_BY_EXT: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".avif": "image/avif",
};

const SAFE_DOC_ID_RE = /^[A-Za-z0-9_-]{3,80}$/;
const SAFE_SEGMENT_RE = /^[A-Za-z0-9._-]+$/;

/**
 * Safely resolves an extracted media asset under `data/uploads/<docId>_media/`.
 * Rejects path traversal (`..`, backslashes, null bytes), symlinks escaping the
 * media root, and unsupported extensions.
 */
export function resolveSafeDocumentMediaPath(
  documentId: string,
  segments: string[]
): { filePath: string; contentType: string } | null {
  if (!SAFE_DOC_ID_RE.test(documentId)) return null;
  if (!Array.isArray(segments) || segments.length === 0 || segments.length > 3) {
    return null;
  }

  for (const seg of segments) {
    if (
      !seg ||
      seg === "." ||
      seg === ".." ||
      seg.includes("..") ||
      seg.includes("/") ||
      seg.includes("\\") ||
      seg.includes("\0") ||
      !SAFE_SEGMENT_RE.test(seg)
    ) {
      return null;
    }
  }

  const uploadsDir = path.resolve(getUploadsDir());
  const mediaRoot = path.resolve(uploadsDir, `${documentId}_media`);
  if (!mediaRoot.startsWith(uploadsDir + path.sep)) return null;

  const candidate = path.resolve(mediaRoot, ...segments);
  if (!candidate.startsWith(mediaRoot + path.sep)) return null;

  const ext = path.extname(candidate).toLowerCase();
  const contentType = MEDIA_MIME_BY_EXT[ext];
  if (!contentType) return null;

  if (!fs.existsSync(candidate)) return null;
  const stat = fs.statSync(candidate);
  if (!stat.isFile()) return null;

  // Verify realpath does not escape mediaRoot via symlink
  const realRoot = fs.realpathSync(mediaRoot);
  const realCandidate = fs.realpathSync(candidate);
  if (!realCandidate.startsWith(realRoot + path.sep)) return null;

  return { filePath: realCandidate, contentType };
}
