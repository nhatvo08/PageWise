export const SAFE_NOTE_PROPERTY_KEY_RE = /^[A-Za-z0-9_-]{1,60}$/;
export const FORBIDDEN_NOTE_PROPERTY_KEYS = new Set([
  "__proto__",
  "constructor",
  "prototype",
]);

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

/** Decode the small HTML-entity subset LLMs commonly emit in metadata. */
export function decodeNoteHtmlEntities(value: string): string {
  if (!value.includes("&")) return value;
  return value.replace(
    /&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);/gi,
    (match, entity: string) => {
      if (entity.startsWith("#")) {
        const code =
          entity[1]?.toLowerCase() === "x"
            ? Number.parseInt(entity.slice(2), 16)
            : Number.parseInt(entity.slice(1), 10);
        if (Number.isFinite(code) && code >= 0 && code <= 0x10ffff) {
          try {
            return String.fromCodePoint(code);
          } catch {
            return match;
          }
        }
        return match;
      }
      return NAMED_ENTITIES[entity.toLowerCase()] ?? match;
    }
  );
}

function foldVietnamese(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d");
}

/**
 * Note property keys are stored in safe ASCII form (also exported to
 * frontmatter). Models naturally emit labels such as "Tên dự án"; normalize
 * them instead of rejecting the whole note.
 */
export function sanitizeNotePropertyKey(raw: unknown): string {
  const folded = foldVietnamese(String(raw ?? "")).trim();
  let key = folded
    .replace(/[^A-Za-z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 60);
  if (!key) key = "property";
  if (
    FORBIDDEN_NOTE_PROPERTY_KEYS.has(key) ||
    FORBIDDEN_NOTE_PROPERTY_KEYS.has(key.toLowerCase())
  ) {
    key = `field_${key}`.slice(0, 60);
  }
  return SAFE_NOTE_PROPERTY_KEY_RE.test(key) ? key : "property";
}

/**
 * Accepts either `[{ key, value }]` (model tool input) or a plain record, and
 * returns a safe `Record<string, string>` matching the note schema limits.
 */
export function sanitizeNoteProperties(input: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!input) return out;
  if (typeof input === "string") {
    try {
      input = JSON.parse(input);
    } catch {
      return out;
    }
  }

  let pairs: Array<[unknown, unknown]> = [];
  if (Array.isArray(input)) {
    pairs = input.map((entry) => {
      if (entry && typeof entry === "object") {
        const rec = entry as { key?: unknown; name?: unknown; value?: unknown };
        return [rec.key ?? rec.name, rec.value];
      }
      return [undefined, undefined];
    });
  } else if (typeof input === "object") {
    pairs = Object.entries(input as Record<string, unknown>);
  }

  for (const [rawKey, rawValue] of pairs) {
    if (Object.keys(out).length >= 50) break;
    if (rawKey === undefined || rawKey === null) continue;
    if (!String(rawKey).trim()) continue;
    const base = sanitizeNotePropertyKey(rawKey);
    let key = base;
    let suffix = 2;
    while (Object.prototype.hasOwnProperty.call(out, key)) {
      const tail = `_${suffix++}`;
      key = `${base.slice(0, 60 - tail.length)}${tail}`;
    }
    out[key] = decodeNoteHtmlEntities(String(rawValue ?? ""))
      .trim()
      .slice(0, 500);
  }
  return out;
}
