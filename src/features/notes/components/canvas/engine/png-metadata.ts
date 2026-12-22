import type { JsonCanvasData } from "@/contracts";

const PNG_SIG = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
const META_KEYWORD = "pagewise-canvas-source";

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c ^= bytes[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function writeU32BE(buf: Uint8Array, offset: number, val: number): void {
  buf[offset] = (val >>> 24) & 0xff;
  buf[offset + 1] = (val >>> 16) & 0xff;
  buf[offset + 2] = (val >>> 8) & 0xff;
  buf[offset + 3] = val & 0xff;
}

function readU32BE(buf: Uint8Array, offset: number): number {
  return (
    ((buf[offset] << 24) |
      (buf[offset + 1] << 16) |
      (buf[offset + 2] << 8) |
      buf[offset + 3]) >>>
    0
  );
}

/**
 * Embed JSON Canvas source inside a PNG binary using a standard `tEXt` chunk
 * before `IEND`, making exported `.drawio.png` files 100% lossless & re-editable.
 */
export function embedMetadataInPng(
  pngBytes: Uint8Array,
  rawData: JsonCanvasData
): Uint8Array {
  if (pngBytes.length < 24) return pngBytes;
  for (let i = 0; i < 8; i++) {
    if (pngBytes[i] !== PNG_SIG[i]) return pngBytes;
  }

  const encoder = new TextEncoder();
  const keyBytes = encoder.encode(META_KEYWORD);
  const valBytes = encoder.encode(encodeURIComponent(JSON.stringify(rawData)));
  const dataLen = keyBytes.length + 1 + valBytes.length;

  const chunk = new Uint8Array(12 + dataLen);
  writeU32BE(chunk, 0, dataLen);
  chunk[4] = 0x74; // t
  chunk[5] = 0x45; // E
  chunk[6] = 0x58; // X
  chunk[7] = 0x74; // t
  chunk.set(keyBytes, 8);
  chunk[8 + keyBytes.length] = 0; // null separator
  chunk.set(valBytes, 9 + keyBytes.length);
  const crc = crc32(chunk.subarray(4, 8 + dataLen));
  writeU32BE(chunk, 8 + dataLen, crc);

  // Locate IEND chunk so we insert just before it
  let pos = 8;
  let iendOffset = pngBytes.length;
  while (pos + 12 <= pngBytes.length) {
    const len = readU32BE(pngBytes, pos);
    const isIend =
      pngBytes[pos + 4] === 0x49 &&
      pngBytes[pos + 5] === 0x45 &&
      pngBytes[pos + 6] === 0x4e &&
      pngBytes[pos + 7] === 0x44;
    if (isIend) {
      iendOffset = pos;
      break;
    }
    pos += 12 + len;
  }

  const out = new Uint8Array(pngBytes.length + chunk.length);
  out.set(pngBytes.subarray(0, iendOffset), 0);
  out.set(chunk, iendOffset);
  out.set(pngBytes.subarray(iendOffset), iendOffset + chunk.length);
  return out;
}

/**
 * Extract embedded `pagewise-canvas-source` JSON Canvas payload from a PNG file.
 */
export function extractMetadataFromPng(
  pngBytes: Uint8Array
): JsonCanvasData | null {
  if (pngBytes.length < 24) return null;
  for (let i = 0; i < 8; i++) {
    if (pngBytes[i] !== PNG_SIG[i]) return null;
  }
  const decoder = new TextDecoder();
  let pos = 8;
  while (pos + 12 <= pngBytes.length) {
    const len = readU32BE(pngBytes, pos);
    const type = decoder.decode(pngBytes.subarray(pos + 4, pos + 8));
    if (type === "tEXt") {
      const payload = pngBytes.subarray(pos + 8, pos + 8 + len);
      const nul = payload.indexOf(0);
      if (nul > 0) {
        const key = decoder.decode(payload.subarray(0, nul));
        if (key === META_KEYWORD) {
          try {
            const raw = decodeURIComponent(
              decoder.decode(payload.subarray(nul + 1))
            );
            return JSON.parse(raw) as JsonCanvasData;
          } catch {
            return null;
          }
        }
      }
    }
    if (type === "IEND") break;
    pos += 12 + len;
  }
  return null;
}

/**
 * Rasterize an SVG string to a PNG Blob with embedded lossless Canvas JSON metadata.
 */
export async function exportSvgToEmbeddedPngBlob(
  svgString: string,
  width: number,
  height: number,
  rawData: JsonCanvasData,
  scale = 2
): Promise<Blob> {
  const img = new Image();
  const svgBlob = new Blob([svgString], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(svgBlob);
  try {
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("SVG rasterize failed"));
      img.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas context unavailable");
    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0, width, height);
    const baseBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("PNG encode failed"))),
        "image/png"
      );
    });
    const bytes = new Uint8Array(await baseBlob.arrayBuffer());
    const embedded = embedMetadataInPng(bytes, rawData);
    return new Blob([embedded.buffer.slice(embedded.byteOffset, embedded.byteOffset + embedded.byteLength) as ArrayBuffer], {
      type: "image/png",
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}
