import http from "node:http";
import https from "node:https";
import { Readable } from "node:stream";

const NODE_DEFAULT_UNDICI_TIMEOUT_MS = 300_000;
const MAX_REDIRECTS = 5;

const httpAgent = new http.Agent({ keepAlive: true });
const httpsAgent = new https.Agent({ keepAlive: true });

/**
 * Node.js built-in fetch (Undici) enforces a 300s default headersTimeout and
 * bodyTimeout. For unlimited (`0`) or >300s AI requests we bypass Undici using
 * Node's native http/https modules with no hidden 300s socket/header cutoff.
 */
export function needsLongTimeoutFetch(
  timeoutMs: number | null | undefined
): boolean {
  return (
    timeoutMs === 0 ||
    (typeof timeoutMs === "number" &&
      Number.isFinite(timeoutMs) &&
      timeoutMs > NODE_DEFAULT_UNDICI_TIMEOUT_MS)
  );
}

function resolveRequestUrl(input: RequestInfo | URL): URL {
  if (input instanceof URL) return input;
  if (typeof input === "string") return new URL(input);
  return new URL(input.url);
}

function resolveHeaders(
  input: RequestInfo | URL,
  init?: RequestInit
): Record<string, string> {
  const merged = new Headers(
    input instanceof Request ? input.headers : undefined
  );
  if (init?.headers) {
    new Headers(init.headers).forEach((value, key) => {
      merged.set(key, value);
    });
  }
  const out: Record<string, string> = {};
  merged.forEach((value, key) => {
    out[key] = value;
  });
  return out;
}

async function resolveBodyBuffer(
  body: BodyInit | null | undefined
): Promise<Buffer | null> {
  if (body == null) return null;
  if (typeof body === "string") return Buffer.from(body, "utf8");
  if (Buffer.isBuffer(body)) return body;
  if (body instanceof ArrayBuffer) return Buffer.from(body);
  if (ArrayBuffer.isView(body)) {
    return Buffer.from(body.buffer, body.byteOffset, body.byteLength);
  }
  if (body instanceof URLSearchParams) {
    return Buffer.from(body.toString(), "utf8");
  }
  if (typeof Blob !== "undefined" && body instanceof Blob) {
    return Buffer.from(await body.arrayBuffer());
  }
  if (body instanceof ReadableStream) {
    const chunks: Uint8Array[] = [];
    const reader = body.getReader();
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }
    return Buffer.concat(chunks);
  }
  return Buffer.from(String(body), "utf8");
}

function isRedirectStatus(status: number): boolean {
  return (
    status === 301 ||
    status === 302 ||
    status === 303 ||
    status === 307 ||
    status === 308
  );
}

function executeNodeHttpRequest(
  url: URL,
  method: string,
  headers: Record<string, string>,
  body: Buffer | null,
  signal: AbortSignal | undefined,
  socketTimeoutMs: number,
  redirectsLeft: number
): Promise<Response> {
  return new Promise<Response>((resolve, reject) => {
    if (signal?.aborted) {
      reject(
        signal.reason ?? new DOMException("The operation was aborted.", "AbortError")
      );
      return;
    }

    const isHttps = url.protocol === "https:";
    const transport = isHttps ? https : http;
    const reqHeaders: Record<string, string> = { ...headers };
    if (body && !("content-length" in reqHeaders)) {
      reqHeaders["content-length"] = String(body.byteLength);
    }

    const req = transport.request(
      url,
      {
        method,
        headers: reqHeaders,
        agent: isHttps ? httpsAgent : httpAgent,
        timeout: socketTimeoutMs,
      },
      (res) => {
        const status = res.statusCode ?? 200;
        const location = res.headers.location;
        if (isRedirectStatus(status) && location && redirectsLeft > 0) {
          res.resume();
          const nextUrl = new URL(location, url);
          const nextMethod = status === 303 ? "GET" : method;
          const nextBody = status === 303 ? null : body;
          const nextHeaders = { ...headers };
          if (nextUrl.origin !== url.origin) {
            delete nextHeaders.authorization;
            delete nextHeaders.cookie;
          }
          if (status === 303) {
            delete nextHeaders["content-length"];
            delete nextHeaders["content-type"];
          }
          executeNodeHttpRequest(
            nextUrl,
            nextMethod,
            nextHeaders,
            nextBody,
            signal,
            socketTimeoutMs,
            redirectsLeft - 1
          ).then(resolve, reject);
          return;
        }

        const resHeaders = new Headers();
        for (const [key, value] of Object.entries(res.headers)) {
          if (value === undefined) continue;
          if (Array.isArray(value)) {
            for (const item of value) resHeaders.append(key, item);
          } else {
            resHeaders.set(key, value);
          }
        }

        const noBody =
          method === "HEAD" ||
          status === 204 ||
          status === 205 ||
          status === 304;
        const webBody = noBody
          ? null
          : (Readable.toWeb(res) as unknown as ReadableStream);

        if (signal && !noBody) {
          const onAbortDuringStream = () => {
            res.destroy(
              signal.reason instanceof Error
                ? signal.reason
                : new DOMException("The operation was aborted.", "AbortError")
            );
          };
          signal.addEventListener("abort", onAbortDuringStream, { once: true });
          res.once("close", () => {
            signal.removeEventListener("abort", onAbortDuringStream);
          });
        }

        resolve(
          new Response(webBody, {
            status,
            statusText: res.statusMessage ?? "",
            headers: resHeaders,
          })
        );
      }
    );

    const onAbort = () => {
      const reason =
        signal?.reason instanceof Error
          ? signal.reason
          : new DOMException("The operation was aborted.", "AbortError");
      req.destroy(reason);
      reject(reason);
    };

    if (signal) {
      signal.addEventListener("abort", onAbort, { once: true });
      req.once("close", () => {
        signal.removeEventListener("abort", onAbort);
      });
    }

    if (socketTimeoutMs > 0) {
      req.on("timeout", () => {
        const err = new DOMException("AI request timed out", "TimeoutError");
        req.destroy(err);
        reject(err);
      });
    }

    req.on("error", (err) => {
      reject(err);
    });

    if (body) {
      req.end(body);
    } else {
      req.end();
    }
  });
}

export function createLongTimeoutFetch(timeoutMs: number): typeof fetch {
  const socketTimeoutMs =
    Number.isFinite(timeoutMs) && timeoutMs > 0 ? Math.trunc(timeoutMs) : 0;

  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = resolveRequestUrl(input);
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return globalThis.fetch(input, init);
    }
    const method = (
      init?.method ??
      (input instanceof Request ? input.method : "GET")
    ).toUpperCase();
    const headers = resolveHeaders(input, init);
    const signal =
      init?.signal ?? (input instanceof Request ? input.signal : undefined);
    const rawBody =
      init?.body !== undefined
        ? init.body
        : input instanceof Request && method !== "GET" && method !== "HEAD"
          ? await input.clone().arrayBuffer()
          : null;
    const body = await resolveBodyBuffer(rawBody);
    return executeNodeHttpRequest(
      url,
      method,
      headers,
      body,
      signal,
      socketTimeoutMs,
      MAX_REDIRECTS
    );
  }) as typeof fetch;
}
