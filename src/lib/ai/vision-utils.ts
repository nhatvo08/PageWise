import { ApiError } from "@/shared/api/route-handler";

export const ALLOWED_VISION_MIME_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
] as const;

export type AllowedVisionMimeType = (typeof ALLOWED_VISION_MIME_TYPES)[number];

export const MAX_VISION_IMAGE_BYTES = 4 * 1024 * 1024; // 4 MB decoded binary limit

export interface ParsedImageDataUrl {
  mediaType: AllowedVisionMimeType;
  base64: string;
  buffer: Buffer;
  byteLength: number;
}

const DATA_URL_RE =
  /^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=\r\n]+)$/i;

/**
 * Validates and decodes an image data URL (PNG, JPEG, WebP, <= 4 MB).
 * Rejects SVG, HTML, arbitrary URLs, malformed base64, and oversized payloads.
 */
export function parseAndValidateImageDataUrl(
  dataUrl: string,
  locale: "vi" | "en" = "vi"
): ParsedImageDataUrl {
  const trimmed = dataUrl.trim();
  const match = trimmed.match(DATA_URL_RE);
  if (!match) {
    throw new ApiError(
      400,
      locale === "vi"
        ? "Định dạng ảnh không hợp lệ. Chỉ hỗ trợ ảnh PNG, JPEG hoặc WebP."
        : "Invalid image format. Only PNG, JPEG, or WebP images are supported."
    );
  }

  const rawMime = match[1].toLowerCase();
  const mediaType: AllowedVisionMimeType =
    rawMime === "image/jpg" ? "image/jpeg" : (rawMime as AllowedVisionMimeType);

  const base64 = match[2].replace(/[\r\n\s]+/g, "");
  const padding = base64.indexOf("=");
  if (
    base64.length < 16 ||
    base64.length % 4 === 1 ||
    (padding !== -1 &&
      (base64.length % 4 !== 0 || !/^={1,2}$/.test(base64.slice(padding))))
  ) {
    throw new ApiError(
      400,
      locale === "vi"
        ? "Dữ liệu ảnh trống hoặc bị lỗi."
        : "Image payload is empty or corrupted."
    );
  }

  // Quick upper-bound check before allocating Buffer
  const estimatedBytes = Math.ceil((base64.length * 3) / 4);
  if (estimatedBytes > MAX_VISION_IMAGE_BYTES + 1024) {
    throw new ApiError(
      400,
      locale === "vi"
        ? "Ảnh quá lớn (tối đa 4 MB). Hãy thu nhỏ hoặc cắt vùng gọn hơn."
        : "Image is too large (maximum 4 MB). Please crop a smaller region."
    );
  }

  const buffer = Buffer.from(base64, "base64");
  if (buffer.length === 0 || buffer.length > MAX_VISION_IMAGE_BYTES) {
    throw new ApiError(
      400,
      locale === "vi"
        ? "Kích thước ảnh vượt quá giới hạn 4 MB."
        : "Decoded image exceeds the 4 MB limit."
    );
  }

  return {
    mediaType,
    base64,
    buffer,
    byteLength: buffer.length,
  };
}
