const textEncoder = new TextEncoder();

export const NOTE_MAX_CONTENT_BYTES = 5 * 1024 * 1024; // 5 MiB UTF-8
export const NOTE_LARGE_EDITOR_BYTES = 300 * 1024; // 300 KiB light-mode threshold
export const NOTE_LARGE_AUTOSAVE_BYTES = 500 * 1024; // 500 KiB adaptive debounce threshold
export const CANVAS_MAX_JSON_BYTES = 10 * 1024 * 1024; // 10 MiB UTF-8
export const CANVAS_MAX_NODE_TEXT_BYTES = 500 * 1024; // 500 KiB UTF-8
export const CANVAS_MAX_NODES = 2000;
export const CANVAS_MAX_EDGES = 6000;
export const CANVAS_CARD_PREVIEW_MAX_CHARS = 8_000;
export const CANVAS_SEARCH_NOTE_SNIPPET_CHARS = 16_000;

export function utf8ByteLength(value: string): number {
  // Fast upper-bound shortcut: every UTF-16 code unit encodes to at most 3 UTF-8 bytes
  return textEncoder.encode(value).byteLength;
}

/**
 * Truncate a string without exceeding `maxBytes` in UTF-8 and without splitting surrogate pairs.
 */
export function truncateUtf8Bytes(value: string, maxBytes: number): string {
  if (value.length * 3 <= maxBytes) return value;
  let bytes = 0;
  let i = 0;
  while (i < value.length) {
    const code = value.charCodeAt(i);
    let charBytes = 1;
    let step = 1;
    if (code <= 0x7f) {
      charBytes = 1;
    } else if (code <= 0x7ff) {
      charBytes = 2;
    } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < value.length) {
      const next = value.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        charBytes = 4;
        step = 2;
      } else {
        charBytes = 3;
      }
    } else {
      charBytes = 3;
    }
    if (bytes + charBytes > maxBytes) break;
    bytes += charBytes;
    i += step;
  }
  return value.slice(0, i);
}
