import dns from "dns";
import net from "net";
import {
  getEndpointCompatHints,
  rememberEndpointCompatHints,
} from "@/lib/ai/endpoint-compat-cache";
import { isClientNotAllowedError } from "@/lib/ai/provider-request-fetch";
import { ApiError } from "@/shared/api/route-handler";

const MAX_DISCOVERY_RESPONSE_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_ERROR_BODY_BYTES = 16 * 1024;

function isLinkLocalIpv4(ip: string): boolean {
  const parts = ip.split(".").map((p) => Number(p));
  if (
    parts.length !== 4 ||
    parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)
  ) {
    return false;
  }
  return parts[0] === 169 && parts[1] === 254;
}

function expandIpv6ToGroups(ip: string): number[] | null {
  const withoutZone = ip.split("%")[0].toLowerCase();
  const hasDoubleColon = withoutZone.includes("::");
  if (
    hasDoubleColon &&
    withoutZone.indexOf("::") !== withoutZone.lastIndexOf("::")
  ) {
    return null;
  }

  const expandHalf = (part: string): number[] | null => {
    if (!part) return [];
    const tokens = part.split(":");
    const out: number[] = [];
    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i];
      if (tok.includes(".")) {
        if (i !== tokens.length - 1) return null;
        const octets = tok.split(".").map((n) => Number(n));
        if (
          octets.length !== 4 ||
          octets.some((n) => !Number.isInteger(n) || n < 0 || n > 255)
        ) {
          return null;
        }
        out.push((octets[0] << 8) | octets[1], (octets[2] << 8) | octets[3]);
      } else {
        if (!/^[0-9a-f]{1,4}$/.test(tok)) return null;
        out.push(parseInt(tok, 16));
      }
    }
    return out;
  };

  if (!hasDoubleColon) {
    const groups = expandHalf(withoutZone);
    return groups && groups.length === 8 ? groups : null;
  }

  const [leftStr, rightStr] = withoutZone.split("::");
  const left = expandHalf(leftStr);
  const right = expandHalf(rightStr);
  if (!left || !right) return null;
  const missing = 8 - (left.length + right.length);
  if (missing < 1) return null;
  return [...left, ...new Array<number>(missing).fill(0), ...right];
}

function isBlockedMetadataOrLinkLocalIp(address: string): boolean {
  const clean = address.replace(/^\[|\]$/g, "").split("%")[0].trim();
  const ver = net.isIP(clean);
  if (ver === 4) {
    return isLinkLocalIpv4(clean);
  }
  if (ver === 6) {
    const groups = expandIpv6ToGroups(clean);
    if (!groups) return true;
    const [g0, g1, g2, g3, g4, g5, g6, g7] = groups;

    // Link-local IPv6 (fe80::/10)
    if ((g0 & 0xffc0) === 0xfe80) return true;

    // IPv4-mapped (::ffff:0:0/96), IPv4-translated (::ffff:0:0:0/96),
    // legacy IPv4-compatible (::/96), and NAT64 (64:ff9b::/96) embedding 169.254.0.0/16
    const embedsIpv4 =
      (g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0xffff) ||
      (g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0xffff && g5 === 0) ||
      (g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0) ||
      (g0 === 0x0064 && g1 === 0xff9b && g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0);
    if (embedsIpv4) {
      const ipv4 = `${(g6 >> 8) & 0xff}.${g6 & 0xff}.${(g7 >> 8) & 0xff}.${g7 & 0xff}`;
      return isLinkLocalIpv4(ipv4);
    }
    return false;
  }
  return false;
}

/**
 * Blocks cloud metadata and link-local destinations (169.254.0.0/16, fe80::/10,
 * metadata.google.internal) while still allowing localhost, 127.0.0.1, ::1, and
 * private LAN IPs for self-hosted LLM servers (Ollama, LM Studio, vLLM).
 */
async function assertSafeDiscoveryUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new ApiError(400, "Invalid provider base URL");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new ApiError(400, "Provider base URL must use HTTP or HTTPS");
  }

  const host = parsed.hostname
    .toLowerCase()
    .replace(/^\[|\]$/g, "")
    .replace(/\.+$/, "");

  if (
    !host ||
    host === "metadata.google.internal" ||
    host.endsWith(".metadata.google.internal") ||
    host === "metadata.goog"
  ) {
    throw new ApiError(
      400,
      "Cloud metadata and link-local endpoints are not allowed"
    );
  }

  const cleanHostIp = host.split("%")[0];
  if (net.isIP(cleanHostIp)) {
    if (isBlockedMetadataOrLinkLocalIp(cleanHostIp)) {
      throw new ApiError(
        400,
        "Cloud metadata and link-local endpoints are not allowed"
      );
    }
    return parsed;
  }

  if (host !== "localhost" && !host.endsWith(".localhost")) {
    try {
      const records = await dns.promises.lookup(host, { all: true });
      for (const rec of records) {
        if (isBlockedMetadataOrLinkLocalIp(rec.address)) {
          throw new ApiError(
            400,
            "Provider host resolves to a blocked link-local or metadata address"
          );
        }
      }
    } catch (err) {
      if (err instanceof ApiError) throw err;
      // Ignore transient/offline DNS lookup errors here so fetch handles them
      // (and mocked fetch in unit tests continues to work offline).
    }
  }

  return parsed;
}

export function buildEndpointUrl(
  baseUrl: string,
  appendPath: string,
  defaultQueryParams?: Record<string, string>
): string {
  let url: URL;
  try {
    url = new URL(baseUrl);
  } catch {
    throw new ApiError(400, "Invalid provider base URL");
  }

  const cleanBasePath = url.pathname.replace(/\/+$/, "");
  const cleanAppend = appendPath.startsWith("/") ? appendPath : `/${appendPath}`;
  url.pathname = `${cleanBasePath}${cleanAppend}`;

  if (defaultQueryParams) {
    for (const [k, v] of Object.entries(defaultQueryParams)) {
      if (!url.searchParams.has(k)) {
        url.searchParams.set(k, v);
      }
    }
  }

  return url.toString();
}

export function buildRequestHeaders(
  customHeaders: Record<string, string>,
  overrides: Record<string, string>
): Headers {
  const headers = new Headers();
  for (const [k, v] of Object.entries(customHeaders)) {
    headers.set(k, v);
  }
  for (const [k, v] of Object.entries(overrides)) {
    headers.set(k, v);
  }
  return headers;
}

async function readTextWithLimit(
  res: Response,
  maxBytes: number,
  throwOnExceed: boolean
): Promise<string> {
  const contentLength = Number(res.headers.get("content-length") || "0");
  if (Number.isFinite(contentLength) && contentLength > maxBytes && throwOnExceed) {
    throw new Error(
      `Model discovery response exceeded maximum size of ${Math.round(maxBytes / (1024 * 1024))}MB`
    );
  }

  const reader = res.body?.getReader();
  if (!reader) {
    const text = await res.text();
    if (Buffer.byteLength(text, "utf8") > maxBytes) {
      if (throwOnExceed) {
        throw new Error(
          `Model discovery response exceeded maximum size of ${Math.round(maxBytes / (1024 * 1024))}MB`
        );
      }
      return text.slice(0, maxBytes);
    }
    return text;
  }

  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => {});
      if (throwOnExceed) {
        throw new Error(
          `Model discovery response exceeded maximum size of ${Math.round(maxBytes / (1024 * 1024))}MB`
        );
      }
      const allowed = value.byteLength - (total - maxBytes);
      if (allowed > 0) chunks.push(value.subarray(0, allowed));
      break;
    }
    chunks.push(value);
  }

  return Buffer.concat(chunks).toString("utf8");
}

const TRANSIENT_DISCOVERY_STATUSES = new Set([502, 503, 504, 520, 522, 524]);
const DISCOVERY_REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const MAX_DISCOVERY_REDIRECTS = 3;
const DISCOVERY_SENSITIVE_HEADERS = [
  "authorization",
  "cookie",
  "x-api-key",
  "x-goog-api-key",
];

function stripCrossOriginDiscoveryHeaders(
  headers: Headers,
  prevOrigin: string,
  nextOrigin: string
): Headers {
  if (prevOrigin === nextOrigin) return headers;
  const next = new Headers(headers);
  for (const name of DISCOVERY_SENSITIVE_HEADERS) {
    next.delete(name);
  }
  return next;
}

async function fetchDiscoveryFollowingSafeRedirects(
  initialUrl: string,
  initialHeaders: Headers,
  timeoutMs: number
): Promise<Response> {
  let currentUrl = initialUrl;
  let currentHeaders = initialHeaders;
  const deadline = Date.now() + timeoutMs;

  for (let hop = 0; hop <= MAX_DISCOVERY_REDIRECTS; hop++) {
    const parsedCurrent = await assertSafeDiscoveryUrl(currentUrl);
    const remaining = Math.max(1000, deadline - Date.now());
    const res = await fetch(currentUrl, {
      method: "GET",
      headers: currentHeaders,
      redirect: "manual",
      signal: AbortSignal.timeout(remaining),
    });

    if (!DISCOVERY_REDIRECT_STATUSES.has(res.status)) {
      return res;
    }
    const location = res.headers.get("location");
    if (!location) return res;
    if (hop === MAX_DISCOVERY_REDIRECTS) {
      throw new Error("Model discovery exceeded maximum redirect hops");
    }
    await res.body?.cancel().catch(() => {});
    const nextUrl = new URL(location, parsedCurrent);
    currentHeaders = stripCrossOriginDiscoveryHeaders(
      currentHeaders,
      parsedCurrent.origin,
      nextUrl.origin
    );
    currentUrl = nextUrl.toString();
  }
  throw new Error("Model discovery exceeded maximum redirect hops");
}

function buildCompatRetryHeaders(
  headers: Headers,
  fallbackUserAgent: string
): Headers {
  const retryHeaders = new Headers(headers);
  retryHeaders.set("user-agent", fallbackUserAgent);
  if (
    fallbackUserAgent.toLowerCase().startsWith("codex_cli_rs") &&
    !retryHeaders.has("originator")
  ) {
    retryHeaders.set("originator", "codex_cli_rs");
  }
  return retryHeaders;
}

export async function fetchJsonWithTimeout(
  url: string,
  headers: Headers,
  timeoutMs: number,
  fallbackUserAgent?: string
): Promise<unknown> {
  await assertSafeDiscoveryUrl(url);
  const compatProtocol = fallbackUserAgent ? `discovery:${fallbackUserAgent}` : "discovery";
  const cached = fallbackUserAgent
    ? getEndpointCompatHints(url, compatProtocol)
    : {};
  const initialHeaders =
    fallbackUserAgent &&
    cached.useCompatUserAgent &&
    !headers.has("user-agent")
      ? buildCompatRetryHeaders(headers, fallbackUserAgent)
      : headers;

  const executeOnce = (reqHeaders: Headers) =>
    fetchDiscoveryFollowingSafeRedirects(url, reqHeaders, timeoutMs);

  const execute = async (reqHeaders: Headers): Promise<Response> => {
    let lastErr: unknown;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await executeOnce(reqHeaders);
        if (attempt === 0 && TRANSIENT_DISCOVERY_STATUSES.has(res.status)) {
          await new Promise((r) => setTimeout(r, 250));
          continue;
        }
        return res;
      } catch (err) {
        lastErr = err;
        const name = err instanceof Error ? err.name : "";
        if (attempt === 0 && name !== "TimeoutError" && name !== "AbortError") {
          await new Promise((r) => setTimeout(r, 250));
          continue;
        }
        throw err;
      }
    }
    throw lastErr;
  };

  let res = await execute(initialHeaders);
  if (
    res.status === 403 &&
    fallbackUserAgent &&
    initialHeaders.get("user-agent")?.trim() !== fallbackUserAgent
  ) {
    const bodyText = await readTextWithLimit(
      res.clone(),
      MAX_ERROR_BODY_BYTES,
      false
    ).catch(() => "");
    if (isClientNotAllowedError(bodyText)) {
      const retryHeaders = buildCompatRetryHeaders(
        initialHeaders,
        fallbackUserAgent
      );
      res = await execute(retryHeaders);
      if (res.ok) {
        rememberEndpointCompatHints(url, compatProtocol, {
          useCompatUserAgent: true,
        });
      }
    }
  }
  if (!res.ok) {
    const bodyText = await readTextWithLimit(
      res,
      MAX_ERROR_BODY_BYTES,
      false
    ).catch(() => "");
    const snippet = bodyText.trim().slice(0, 220);
    throw new Error(
      `HTTP ${res.status}${snippet ? `: ${snippet}` : ` (${res.statusText})`}`
    );
  }
  const rawText = await readTextWithLimit(res, MAX_DISCOVERY_RESPONSE_BYTES, true);
  return JSON.parse(rawText);
}
