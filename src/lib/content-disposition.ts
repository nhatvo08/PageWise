/**
 * Builds a valid `Content-Disposition` header for any Unicode file name.
 *
 * HTTP header values must be Latin-1/ASCII-safe (Node rejects characters above
 * U+00FF, such as Vietnamese diacritics). We therefore emit an ASCII `filename`
 * fallback plus the RFC 5987 `filename*=UTF-8''...` form so browsers still show
 * the original name.
 */
export function sanitizeDownloadFileName(rawName: string): string {
  const cleaned = (rawName || "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/["\\/]/g, "_")
    .trim()
    .slice(0, 140);
  return cleaned || "download";
}

export function encodeRfc5987Value(value: string): string {
  return encodeURIComponent(value).replace(
    /['()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`
  );
}

export function buildAttachmentContentDisposition(
  rawName: string,
  fallback = "download"
): string {
  const baseName = sanitizeDownloadFileName(rawName || fallback);
  const asciiFallback =
    baseName
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^\x20-\x7e]/g, "_")
      .replace(/[\s;]+/g, "_")
      .replace(/_+/g, "_")
      .replace(/^_+|_+$/g, "") || fallback;
  return `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encodeRfc5987Value(baseName)}`;
}
