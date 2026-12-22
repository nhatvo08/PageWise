import http from "node:http";
import https from "node:https";
import net from "node:net";
import { promisify } from "node:util";
import { brotliDecompress, gunzip, inflate } from "node:zlib";
import { resolveSafeExternalUrl } from "./url-guard";
import { isLocalStdioMcpAllowed } from "./local-tools";

const decoders = new Map([
  ["gzip", promisify(gunzip)],
  ["x-gzip", promisify(gunzip)],
  ["br", promisify(brotliDecompress)],
  ["deflate", promisify(inflate)],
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

function createPinnedLookup(addresses: string[]) {
  return (
    _hostname: string,
    options: unknown,
    callback: (err: Error | null, address?: unknown, family?: number) => void
  ) => {
    const opts = (options || {}) as { all?: boolean };
    if (opts.all) {
      callback(
        null,
        addresses.map((address) => ({
          address,
          family: net.isIP(address),
        }))
      );
      return;
    }
    const address = addresses[0];
    callback(null, address, net.isIP(address));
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
  const target = new URL(rawUrl);
  const resolved = options.loopback && isLocalStdioMcpAllowed() && process.env.PAGEWISE_ALLOW_LOCAL_HTTP === "1"
    && ["localhost", "127.0.0.1", "[::1]"].includes(target.hostname)
    ? { url: target, addresses: [target.hostname === "[::1]" ? "::1" : "127.0.0.1"] }
    : await resolveSafeExternalUrl(rawUrl);
  if (resolved.addresses.length === 0) {
    throw new Error("Could not resolve hostname");
  }
  const { url, addresses } = resolved;
  if (url.username || url.password) throw new Error("URL credentials are not allowed");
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
        headers: {
          Host: url.host,
          ...(options.headers || {}),
        },
        lookup: createPinnedLookup(addresses) as unknown as http.RequestOptions["lookup"],
        signal: options.signal,
        agent: false,
      },
      resolve
    );
    req.on("error", reject);
    req.end(options.body);
  });

  const headers = new Headers();
  for (const [key, value] of Object.entries(incoming.headers)) {
    if (value === undefined) continue;
    headers.set(key, Array.isArray(value) ? value.join(", ") : String(value));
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

  const status = incoming.statusCode ?? 502;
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

export async function fetchExternalFollowingSafeRedirects(
  rawUrl: string,
  options: SafeFetchOptions = {},
  maxRedirects = 3
): Promise<SafeFetchResult> {
  let currentUrl = rawUrl;
  for (let hop = 0; hop <= maxRedirects; hop++) {
    const result = await fetchExternalWithPinnedDns(currentUrl, options);
    const { status } = result.response;
    if (status >= 300 && status < 400) {
      const location = result.response.headers.get("location");
      if (!location) {
        throw new Error("Redirect response missing Location header");
      }
      currentUrl = new URL(location, result.url).toString();
      continue;
    }
    return result;
  }
  throw new Error("Too many redirects");
}
