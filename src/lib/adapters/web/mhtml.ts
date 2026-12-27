import type { ClientAssetInput } from "./types";

export interface ParsedMhtml {
  html: string;
  sourceUrl?: string;
  subject?: string;
  assets: ClientAssetInput[];
}

export function isMhtmlBuffer(buffer: Buffer, fileName = ""): boolean {
  if (/\.mhtml?$/i.test(fileName)) return true;
  const head = buffer.subarray(0, 2048).toString("latin1");
  return (
    /MIME-Version:\s*1\.0/i.test(head) &&
    /Content-Type:\s*multipart\/related/i.test(head)
  );
}

function decodeQuotedPrintable(input: string): Buffer {
  const unfolded = input.replace(/=\r?\n/g, "");
  const bytes: number[] = [];
  for (let i = 0; i < unfolded.length; i++) {
    const ch = unfolded[i];
    if (ch === "=" && i + 2 < unfolded.length) {
      const hex = unfolded.slice(i + 1, i + 3);
      if (/^[0-9a-fA-F]{2}$/.test(hex)) {
        bytes.push(parseInt(hex, 16));
        i += 2;
        continue;
      }
    }
    bytes.push(unfolded.charCodeAt(i) & 0xff);
  }
  return Buffer.from(bytes);
}

function decodeHeaderValue(raw: string): string {
  return raw
    .replace(/\r?\n[ \t]+/g, " ")
    .replace(/=\?([^?]+)\?([BQ])\?([^?]+)\?=/gi, (_m, _cs, enc: string, body: string) => {
      try {
        if (enc.toUpperCase() === "B") {
          return Buffer.from(body, "base64").toString("utf8");
        }
        return decodeQuotedPrintable(body.replace(/_/g, " ")).toString("utf8");
      } catch {
        return body;
      }
    })
    .trim();
}

function parseHeaders(rawHeader: string): Record<string, string> {
  const map: Record<string, string> = {};
  const lines = rawHeader.replace(/\r?\n[ \t]+/g, " ").split(/\r?\n/);
  for (const line of lines) {
    const idx = line.indexOf(":");
    if (idx <= 0) continue;
    const key = line.slice(0, idx).trim().toLowerCase();
    const val = decodeHeaderValue(line.slice(idx + 1));
    if (key) map[key] = val;
  }
  return map;
}

function decodePartBody(body: string, encoding: string): Buffer {
  const enc = encoding.toLowerCase().trim();
  if (enc === "base64") {
    return Buffer.from(body.replace(/\s+/g, ""), "base64");
  }
  if (enc === "quoted-printable") {
    return decodeQuotedPrintable(body);
  }
  return Buffer.from(body, "utf8");
}

function decodeTextWithCharset(buf: Buffer, contentType: string): string {
  const m = /charset\s*=\s*["']?([\w.-]+)/i.exec(contentType);
  const charset = m?.[1] || "utf-8";
  try {
    return new TextDecoder(charset, { fatal: false }).decode(buf);
  } catch {
    return buf.toString("utf8");
  }
}

export function parseMhtmlBuffer(buffer: Buffer): ParsedMhtml {
  const raw = buffer.toString("latin1");
  const sepMatch = /\r?\n\r?\n/.exec(raw);
  if (!sepMatch) {
    return { html: buffer.toString("utf8"), assets: [] };
  }

  const topHeaders = parseHeaders(raw.slice(0, sepMatch.index));
  const contentType = topHeaders["content-type"] || "";
  const boundaryMatch = /boundary\s*=\s*(?:"([^"]+)"|([^;\s]+))/i.exec(contentType);
  if (!boundaryMatch) {
    return { html: buffer.toString("utf8"), assets: [] };
  }

  const boundary = boundaryMatch[1] || boundaryMatch[2];
  const delimiter = `--${boundary}`;
  const body = raw.slice(sepMatch.index + sepMatch[0].length);
  const rawParts = body.split(delimiter);

  let html = "";
  let sourceUrl = topHeaders["snapshot-content-location"] || topHeaders["content-location"];
  const subject = topHeaders["subject"];
  const assets: ClientAssetInput[] = [];
  const ALLOWED_IMG_MIMES = new Set([
    "image/png",
    "image/jpeg",
    "image/jpg",
    "image/webp",
    "image/gif",
    "image/avif",
  ]);

  for (const part of rawParts) {
    const trimmed = part.replace(/^\r?\n/, "");
    if (!trimmed || trimmed.startsWith("--")) continue;
    const partSep = /\r?\n\r?\n/.exec(trimmed);
    if (!partSep) continue;

    const headers = parseHeaders(trimmed.slice(0, partSep.index));
    const partBody = trimmed.slice(partSep.index + partSep[0].length).replace(/\r?\n$/, "");
    const ct = (headers["content-type"] || "").toLowerCase();
    const mime = ct.split(";")[0].trim();
    const encoding = headers["content-transfer-encoding"] || "8bit";
    const location = headers["content-location"]?.trim() || "";
    const cid = headers["content-id"]?.replace(/^<|>$/g, "").trim() || "";

    if (!html && (mime === "text/html" || mime === "application/xhtml+xml")) {
      const decoded = decodePartBody(partBody, encoding);
      html = decodeTextWithCharset(decoded, ct);
      if (!sourceUrl && location && /^https?:\/\//i.test(location)) {
        sourceUrl = location;
      }
      continue;
    }

    if (ALLOWED_IMG_MIMES.has(mime) && (location || cid)) {
      const decoded = decodePartBody(partBody, encoding);
      if (decoded.length > 0 && decoded.length <= 3 * 1024 * 1024) {
        assets.push({
          originalUrl: location || `cid:${cid}`,
          cid: cid || undefined,
          buffer: decoded,
          mimeType: mime === "image/jpg" ? "image/jpeg" : mime,
        });
      }
    }
  }

  return {
    html: html || buffer.toString("utf8"),
    sourceUrl: sourceUrl && /^https?:\/\//i.test(sourceUrl) ? sourceUrl : undefined,
    subject,
    assets,
  };
}
