import { fetchExternalFollowingSafeRedirects } from "@/lib/security/safe-fetch";
import type { ExtractedMediaAsset } from "../types";
import type { ClientAssetInput } from "./types";

const PW_MEDIA_PREFIX = "__PW_MEDIA__/";
const MAX_IMAGES = 60;
const MAX_SINGLE_BYTES = 5 * 1024 * 1024;
const MAX_TOTAL_BYTES = 30 * 1024 * 1024;
const FETCH_CONCURRENCY = 5;

const EXT_BY_MIME: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
};

export function detectImageExtFromMagic(buf: Buffer): string | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return "png";
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpg";
  if (buf.subarray(0, 6).toString("ascii").startsWith("GIF8")) return "gif";
  if (
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "webp";
  }
  if (
    buf.subarray(4, 8).toString("ascii") === "ftyp" &&
    /avif|avis/i.test(buf.subarray(8, 16).toString("ascii"))
  ) {
    return "avif";
  }
  return null;
}

function decodeDataUrlImage(dataUrl: string): { buffer: Buffer; ext: string } | null {
  const m = /^data:(image\/(?:png|jpeg|jpg|webp|gif|avif));base64,([A-Za-z0-9+/=\s]+)$/i.exec(
    dataUrl.trim()
  );
  if (!m) return null;
  const buf = Buffer.from(m[2].replace(/\s+/g, ""), "base64");
  if (!buf.length || buf.length > MAX_SINGLE_BYTES) return null;
  const magic = detectImageExtFromMagic(buf);
  const ext = magic || EXT_BY_MIME[m[1].toLowerCase()];
  if (!ext) return null;
  return { buffer: buf, ext };
}

export interface MediaArchiveResult {
  assets: ExtractedMediaAsset[];
  /** Maps original URL / cid / dataUrl prefix -> "__PW_MEDIA__/web_01.jpg" */
  urlMap: Map<string, string>;
}

interface ArchiveAccumulator {
  urlMap: Map<string, string>;
  assets: ExtractedMediaAsset[];
  totalBytes: number;
  counter: number;
}

function commitImageAsset(
  state: ArchiveAccumulator,
  key: string,
  buf: Buffer,
  ext: string,
  extraKeys: string[] = []
): string | null {
  if (state.assets.length >= MAX_IMAGES) return null;
  if (!buf.length || buf.length > MAX_SINGLE_BYTES) return null;
  if (state.totalBytes + buf.length > MAX_TOTAL_BYTES) return null;
  const relativePath = `web_${String(++state.counter).padStart(2, "0")}.${ext}`;
  const placeholder = `${PW_MEDIA_PREFIX}${relativePath}`;
  state.assets.push({ relativePath, buffer: buf });
  state.totalBytes += buf.length;
  state.urlMap.set(key, placeholder);
  for (const k of extraKeys) {
    if (k) state.urlMap.set(k, placeholder);
  }
  return placeholder;
}

function extractClientAssetPayload(
  item: ClientAssetInput
): { buffer: Buffer; ext: string } | null {
  if (item.buffer) {
    const ext =
      detectImageExtFromMagic(item.buffer) ||
      EXT_BY_MIME[(item.mimeType || "").toLowerCase()];
    return ext ? { buffer: item.buffer, ext } : null;
  }
  if (item.dataUrl) {
    return decodeDataUrlImage(item.dataUrl);
  }
  return null;
}

function collectLocalAssetsAndRemoteQueue(
  params: { urls: string[]; clientAssets?: ClientAssetInput[]; enabled: boolean },
  state: ArchiveAccumulator
): string[] {
  // 1. Index client-supplied assets (Clipper v2 authenticated images & MHTML parts)
  // Always persist these even when remote archiving is off, because cid:/fbcdn tokens expire.
  const clientByUrl = new Map<string, ClientAssetInput>();
  for (const item of params.clientAssets || []) {
    if (item.originalUrl) clientByUrl.set(item.originalUrl, item);
    if (item.cid) clientByUrl.set(`cid:${item.cid}`, item);
  }

  const uniqueUrls = Array.from(new Set(params.urls.map((u) => u.trim()).filter(Boolean)));
  const remoteQueue: string[] = [];

  for (const raw of uniqueUrls) {
    if (state.assets.length >= MAX_IMAGES) break;
    if (raw.startsWith(PW_MEDIA_PREFIX)) continue;

    const client = clientByUrl.get(raw);
    const clientPayload = client ? extractClientAssetPayload(client) : null;
    if (client && clientPayload) {
      commitImageAsset(
        state,
        raw,
        clientPayload.buffer,
        clientPayload.ext,
        client.cid ? [`cid:${client.cid}`] : []
      );
      continue;
    }

    if (raw.startsWith("data:image/")) {
      const decoded = decodeDataUrlImage(raw);
      if (decoded) commitImageAsset(state, raw, decoded.buffer, decoded.ext);
      continue;
    }

    if (params.enabled && /^https?:\/\//i.test(raw)) {
      remoteQueue.push(raw);
    }
  }

  // Also commit any client assets not explicitly referenced by URL string (e.g. gallery extras)
  for (const item of params.clientAssets || []) {
    if (state.assets.length >= MAX_IMAGES) break;
    const key = item.originalUrl || (item.cid ? `cid:${item.cid}` : "");
    if (!key || state.urlMap.has(key)) continue;
    const payload = extractClientAssetPayload(item);
    if (payload) commitImageAsset(state, key, payload.buffer, payload.ext);
  }

  return remoteQueue;
}

async function fetchRemoteImageAsset(
  target: string,
  refererUrl?: string,
  parentSignal?: AbortSignal
): Promise<{ buffer: Buffer; ext: string } | null> {
  const timeout = AbortSignal.timeout(8_000);
  const signal = parentSignal ? AbortSignal.any([parentSignal, timeout]) : timeout;
  const headers: Record<string, string> = {
    "User-Agent": "Mozilla/5.0 (compatible; PageWise/1.0)",
    Accept: "image/avif,image/webp,image/png,image/jpeg,image/gif,*/*;q=0.5",
  };
  if (refererUrl) {
    try {
      headers.Referer = new URL(refererUrl).origin + "/";
    } catch {
      // ignore invalid referer
    }
  }
  const { response } = await fetchExternalFollowingSafeRedirects(
    target,
    { headers, signal, maxResponseBytes: MAX_SINGLE_BYTES },
    4
  );
  if (!response.ok) return null;
  const mime = (response.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  if (mime.includes("svg") || mime.startsWith("text/")) return null;
  const buffer = Buffer.from(await response.arrayBuffer());
  const ext = detectImageExtFromMagic(buffer) || EXT_BY_MIME[mime];
  return ext ? { buffer, ext } : null;
}

async function fetchRemoteImagesInPool(
  remoteQueue: string[],
  state: ArchiveAccumulator,
  refererUrl?: string,
  signal?: AbortSignal
): Promise<void> {
  let idx = 0;
  const worker = async () => {
    while (
      idx < remoteQueue.length &&
      state.assets.length < MAX_IMAGES &&
      state.totalBytes < MAX_TOTAL_BYTES
    ) {
      if (signal?.aborted) return;
      const target = remoteQueue[idx++];
      if (!target || state.urlMap.has(target)) continue;
      try {
        const fetched = await fetchRemoteImageAsset(target, refererUrl, signal);
        if (fetched) commitImageAsset(state, target, fetched.buffer, fetched.ext);
      } catch {
        // Silently fall back to original URL on failure
      }
    }
  };

  const workers = Array.from(
    { length: Math.min(FETCH_CONCURRENCY, remoteQueue.length) },
    () => worker()
  );
  await Promise.all(workers);
}

export async function archiveWebImages(params: {
  urls: string[];
  clientAssets?: ClientAssetInput[];
  enabled: boolean;
  refererUrl?: string;
  signal?: AbortSignal;
}): Promise<MediaArchiveResult> {
  const state: ArchiveAccumulator = {
    urlMap: new Map<string, string>(),
    assets: [],
    totalBytes: 0,
    counter: 0,
  };

  const remoteQueue = collectLocalAssetsAndRemoteQueue(params, state);

  // 2. Fetch remote HTTP(S) images safely with bounded concurrency
  if (params.enabled && remoteQueue.length > 0 && state.assets.length < MAX_IMAGES) {
    await fetchRemoteImagesInPool(remoteQueue, state, params.refererUrl, params.signal);
  }

  return { assets: state.assets, urlMap: state.urlMap };
}

export function rewriteHtmlMediaUrls(html: string, urlMap: Map<string, string>): string {
  if (!urlMap.size || !html) return html;
  return html.replace(
    /(<img\b[^>]*\bsrc\s*=\s*)(["'])([^"']+)\2/gi,
    (full, prefix: string, quote: string, src: string) => {
      const decoded = src.replace(/&amp;/g, "&");
      const mapped = urlMap.get(src) || urlMap.get(decoded);
      if (!mapped) return full;
      return `${prefix}${quote}${mapped}${quote}`;
    }
  );
}

export function extractImgSrcsFromHtml(html: string): string[] {
  const urls: string[] = [];
  const re = /<img\b[^>]*\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)')/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) {
    const raw = (m[1] || m[2] || "").replace(/&amp;/g, "&").trim();
    if (raw) urls.push(raw);
  }
  return urls;
}
