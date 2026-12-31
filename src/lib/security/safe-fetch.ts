import http from "node:http";
import https from "node:https";
import net from "node:net";
import { promisify } from "node:util";
import zlib, { brotliDecompress, gunzip, inflate, inflateRaw } from "node:zlib";
import { resolveSafeExternalUrl } from "./url-guard";
import { isLocalStdioMcpAllowed } from "./local-tools";
import { assertOutboundHostAllowed } from "./network-policy";

type DecoderFn = (buf: Buffer, opts: { maxOutputLength: number }) => Promise<Buffer>;

const inflateAsync = promisify(inflate);
const inflateRawAsync = promisify(inflateRaw);
const zstdAsync =
  typeof (zlib as { zstdDecompress?: unknown }).zstdDecompress === "function"
    ? promisify(
        (zlib as unknown as {
          zstdDecompress: (
            buf: Buffer,
            opts: { maxOutputLength: number },
            cb: (err: Error | null, res: Buffer) => void
          ) => void;
        }).zstdDecompress
      )
    : null;

const decoders = new Map<string, DecoderFn>([
  ["gzip", promisify(gunzip) as DecoderFn],
  ["x-gzip", promisify(gunzip) as DecoderFn],
  ["br", promisify(brotliDecompress) as DecoderFn],
  [
    "deflate",
    async (buf, opts) => {
      try {
        return await inflateAsync(buf, opts);
      } catch (err) {
        const code = (err as NodeJS.ErrnoException | null)?.code;
        if (code === "ERR_BUFFER_TOO_LARGE") throw err;
        return inflateRawAsync(buf, opts);
      }
    },
  ],
  ...(zstdAsync ? ([["zstd", zstdAsync as DecoderFn]] as const) : []),
]);

// Bound every decoded layer as well as the bytes read from the socket.
export async function decodeHttpBody(body: Buffer, encoding: string, limit: number) {
  const layers = encoding.toLowerCase().split(",").map((value) => value.trim()).reverse();
  if (layers.length > 3) throw new Error("Unsupported content encoding");
  for (const layer of layers) {
    if (!layer || layer === "identity") continue;
    const decode = decoders.get(layer);
    if (!decode) throw new Error("Unsupported content encoding");
    body = await decode(body, { maxOutputLength: limit });
  }
  return body;
}

export interface SafeFetchOptions {
  loopback?: boolean;
  method?: string;
  body?: string;
  headers?: Record<string, string>;
  signal?: AbortSignal;
  maxResponseBytes?: number;
}

export interface SafeFetchResult {
  response: Response;
  url: URL;
}

function prioritizeAddresses(addresses: string[]): string[] {
  const v4: string[] = [];
  const v6: string[] = [];
  for (const addr of addresses) {
    const fam = net.isIP(addr);
    if (fam === 4) v4.push(addr);
    else if (fam === 6) v6.push(addr);
  }
  return [...v4, ...v6];
}

function createPinnedLookup(addresses: string[]) {
  const ordered = prioritizeAddresses(addresses);
  return (
    _hostname: string,
    options: unknown,
    callback: (err: Error | null, address?: unknown, family?: number) => void
  ) => {
    const opts =
      typeof options === "number"
        ? { family: options }
        : ((options || {}) as { all?: boolean; family?: number });
    const filtered =
      opts.family === 4 || opts.family === 6
        ? ordered.filter((address) => net.isIP(address) === opts.family)
        : ordered;
    const list = filtered.length > 0 ? filtered : ordered;
    if (opts.all) {
      callback(
        null,
        list.map((address) => ({
          address,
          family: net.isIP(address),
        }))
      );
      return;
    }
    const address = list[0];
    callback(null, address, net.isIP(address));
  };
}

function sanitizeRequestHeaders(
  headers: Record<string, string> | undefined,
  host: string
): Record<string, string> {
  const clean: Record<string, string> = {};
  for (const [k, v] of Object.entries(headers || {})) {
    if (k.toLowerCase() === "host") continue;
    clean[k] = v;
  }
  clean.Host = host;
  return clean;
}

const RETRYABLE_SOCKET_CODES = new Set([
  "ECONNRESET",
  "ECONNREFUSED",
  "ETIMEDOUT",
  "EHOSTUNREACH",
  "ENETUNREACH",
  "EPIPE",
]);

async function executePinnedRequest(
  url: URL,
  addresses: string[],
  options: SafeFetchOptions
): Promise<SafeFetchResult> {
  const hostname = url.hostname.replace(/^\[|\]$/g, "");
  const isHttps = url.protocol === "https:";
  const transport = isHttps ? https : http;
  const maxBytes = options.maxResponseBytes ?? 20 * 1024 * 1024;

  const incoming = await new Promise<http.IncomingMessage>((resolve, reject) => {
    const req = transport.request(
      {
        protocol: url.protocol,
        hostname,
        port: url.port || undefined,
        path: `${url.pathname}${url.search}`,
        method: options.method ?? "GET",
        headers: sanitizeRequestHeaders(options.headers, url.host),
        lookup: createPinnedLookup(addresses) as unknown as http.RequestOptions["lookup"],
        autoSelectFamily: true,
        autoSelectFamilyAttemptTimeout: 1000,
        signal: options.signal,
        agent: false,
      } as http.RequestOptions,
      resolve
    );
    req.on("error", reject);
    req.end(options.body);
  });

  const headers = new Headers();
  for (const [key, value] of Object.entries(incoming.headers)) {
    if (value === undefined) continue;
    if (key.toLowerCase() === "set-cookie" && Array.isArray(value)) {
      for (const cookie of value) headers.append("set-cookie", cookie);
    } else {
      headers.set(key, Array.isArray(value) ? value.join(", ") : String(value));
    }
  }

  const status = incoming.statusCode ?? 502;
  const isRedirect = [301, 302, 303, 307, 308].includes(status) && headers.has("location");
  if (isRedirect) {
    incoming.resume();
    incoming.destroy();
    return {
      response: new Response(null, { status, headers }),
      url,
    };
  }

  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of incoming) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buffer.length;
    if (total > maxBytes) {
      incoming.destroy();
      throw new Error("Response exceeds maximum allowed size");
    }
    chunks.push(buffer);
  }

  const nullBodyStatus = status === 204 || status === 205 || status === 304;
  let body: Buffer = Buffer.concat(chunks, total);
  const encoding = headers.get("content-encoding");
  if (encoding && total && !nullBodyStatus && status >= 200 && status < 300) {
    body = await decodeHttpBody(body, encoding, maxBytes);
    headers.delete("content-encoding");
    headers.set("content-length", String(body.length));
  }
  return {
    response: new Response(nullBodyStatus ? null : new Uint8Array(body), {
      status,
      headers,
    }),
    url,
  };
}

/**
 * Fetches an external HTTP(S) URL after validating every resolved address and
 * pinning the actual TCP connection to that resolved address. This closes the
 * DNS-rebinding window between "check DNS" and "fetch hostname".
 */
export async function fetchExternalWithPinnedDns(
  rawUrl: string,
  options: SafeFetchOptions = {}
): Promise<SafeFetchResult> {
  options.signal?.throwIfAborted();
  const target = new URL(rawUrl);
  const isExplicitLoopback =
    options.loopback &&
    isLocalStdioMcpAllowed() &&
    process.env.PAGEWISE_ALLOW_LOCAL_HTTP === "1" &&
    ["localhost", "127.0.0.1", "[::1]"].includes(target.hostname);
  const netPolicy = isExplicitLoopback ? null : assertOutboundHostAllowed(target.hostname);
  const resolved = isExplicitLoopback
    ? { url: target, addresses: [target.hostname === "[::1]" ? "::1" : "127.0.0.1"] }
    : await resolveSafeExternalUrl(rawUrl);
  if (resolved.addresses.length === 0) {
    throw new Error("Could not resolve hostname");
  }
  const { url, addresses } = resolved;
  if (url.username || url.password) throw new Error("URL credentials are not allowed");

  const policyMaxBytes = netPolicy ? netPolicy.maxExternalFetchMb * 1024 * 1024 : undefined;
  const effectiveOptions: SafeFetchOptions =
    policyMaxBytes !== undefined
      ? {
          ...options,
          maxResponseBytes:
            options.maxResponseBytes !== undefined
              ? Math.min(options.maxResponseBytes, policyMaxBytes)
              : policyMaxBytes,
        }
      : options;

  const ordered = prioritizeAddresses(addresses);
  try {
    return await executePinnedRequest(url, ordered, effectiveOptions);
  } catch (err) {
    const code = (err as NodeJS.ErrnoException | null)?.code || "";
    const fallbackAddresses = ordered.slice(1);
    if (
      !options.signal?.aborted &&
      fallbackAddresses.length > 0 &&
      RETRYABLE_SOCKET_CODES.has(code)
    ) {
      return executePinnedRequest(url, fallbackAddresses, effectiveOptions);
    }
    throw err;
  }
}

function registrableSiteKey(hostname: string): string {
  const parts = hostname.toLowerCase().replace(/^\[|\]$/g, "").split(".").filter(Boolean);
  if (parts.length <= 2) return parts.join(".");
  const lastTwo = parts.slice(-2).join(".");
  if (/^(?:co|com|org|net|gov|edu)\.[a-z]{2}$/i.test(lastTwo) && parts.length >= 3) {
    return parts.slice(-3).join(".");
  }
  return lastTwo;
}

function collectRedirectCookies(headers: Headers, jar: Map<string, string>) {
  const list =
    typeof (headers as { getSetCookie?: () => string[] }).getSetCookie === "function"
      ? (headers as { getSetCookie: () => string[] }).getSetCookie()
      : headers.get("set-cookie")
        ? [headers.get("set-cookie")!]
        : [];
  for (const raw of list) {
    const pair = raw.split(";")[0]?.trim();
    if (!pair) continue;
    const eq = pair.indexOf("=");
    if (eq <= 0) continue;
    const name = pair.slice(0, eq).trim();
    const val = pair.slice(eq + 1).trim();
    if (!name || jar.size >= 24) continue;
    jar.set(name, val);
  }
}

export async function fetchExternalFollowingSafeRedirects(
  rawUrl: string,
  options: SafeFetchOptions = {},
  maxRedirects = 3
): Promise<SafeFetchResult> {
  let currentUrl = rawUrl;
  let currentOptions: SafeFetchOptions = options;
  const cookieJars = new Map<string, Map<string, string>>();

  for (let hop = 0; hop <= maxRedirects; hop++) {
    const hopUrl = new URL(currentUrl);
    const siteKey = registrableSiteKey(hopUrl.hostname);
    const jar = cookieJars.get(siteKey);
    const headers: Record<string, string> = { ...(currentOptions.headers || {}) };
    if (jar && jar.size > 0 && !Object.keys(headers).some((k) => k.toLowerCase() === "cookie")) {
      headers.Cookie = Array.from(jar.entries())
        .map(([k, v]) => `${k}=${v}`)
        .join("; ");
    }

    const result = await fetchExternalWithPinnedDns(currentUrl, {
      ...currentOptions,
      headers,
    });
    const { status } = result.response;
    if ([301, 302, 303, 307, 308].includes(status)) {
      const location = result.response.headers.get("location");
      if (!location) {
        throw new Error("Redirect response missing Location header");
      }
      const nextUrl = new URL(location, result.url);
      const nextSiteKey = registrableSiteKey(nextUrl.hostname);
      const siteJar = cookieJars.get(siteKey) ?? new Map<string, string>();
      collectRedirectCookies(result.response.headers, siteJar);
      if (siteJar.size > 0) cookieJars.set(siteKey, siteJar);

      // Strip sensitive headers on cross-site redirects and convert POST->GET on 301/302/303
      const nextHeaders: Record<string, string> = {};
      for (const [k, v] of Object.entries(currentOptions.headers || {})) {
        const lower = k.toLowerCase();
        if (nextSiteKey !== siteKey && (lower === "authorization" || lower === "cookie")) {
          continue;
        }
        nextHeaders[k] = v;
      }
      const shouldGet =
        status === 303 ||
        ((status === 301 || status === 302) && (currentOptions.method || "GET").toUpperCase() === "POST");

      currentOptions = {
        ...currentOptions,
        headers: nextHeaders,
        ...(shouldGet ? { method: "GET", body: undefined } : {}),
      };
      currentUrl = nextUrl.toString();
      continue;
    }
    return result;
  }
  throw new Error("Too many redirects");
}
