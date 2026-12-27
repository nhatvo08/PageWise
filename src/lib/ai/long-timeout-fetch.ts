import http from "node:http";
import https from "node:https";
import { Readable } from "node:stream";
import zlib from "node:zlib";

const NODE_DEFAULT_UNDICI_TIMEOUT_MS = 300_000;
const MAX_REDIRECTS = 5;
const TCP_KEEP_ALIVE_INITIAL_DELAY_MS = 15_000;

const httpAgent = new http.Agent({
  keepAlive: true,
  keepAliveMsecs: TCP_KEEP_ALIVE_INITIAL_DELAY_MS,
  maxSockets: 32,
  maxFreeSockets: 4,
  scheduling: "lifo",
  autoSelectFamily: true,
});
const httpsAgent = new https.Agent({
  keepAlive: true,
  keepAliveMsecs: TCP_KEEP_ALIVE_INITIAL_DELAY_MS,
  maxSockets: 32,
  maxFreeSockets: 4,
  scheduling: "lifo",
  autoSelectFamily: true,
});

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

function createDecompressionStream(
  contentEncoding: string | undefined
): zlib.Gunzip | zlib.Inflate | zlib.BrotliDecompress | null {
  if (!contentEncoding) return null;
  const encoding = contentEncoding.split(",")[0]?.trim().toLowerCase();
  if (encoding === "gzip" || encoding === "x-gzip") {
    return zlib.createGunzip();
  }
  if (encoding === "deflate") {
    return zlib.createInflate();
  }
  if (encoding === "br") {
    return zlib.createBrotliDecompress();
  }
  return null;
}

function isStaleReusedSocketError(err: NodeJS.ErrnoException): boolean {
  const code = err.code ?? "";
  if (
    code === "ECONNRESET" ||
    code === "EPIPE" ||
    code === "ECONNABORTED" ||
    code === "ETIMEDOUT" ||
    code === "ERR_HTTP_SOCKET_EOF" ||
    code === "ERR_SSL_UNEXPECTED_EOF_WHILE_READING"
  ) {
    return true;
  }
  return /socket hang up|other side closed|unexpected eof/i.test(
    err.message ?? ""
  );
}

function buildFetchResponseHeaders(
  rawHeaders: http.IncomingHttpHeaders
): Headers {
  const resHeaders = new Headers();
  for (const [key, value] of Object.entries(rawHeaders)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) {
      for (const item of value) resHeaders.append(key, item);
    } else {
      resHeaders.set(key, value);
    }
  }
  return resHeaders;
}

function buildResponseWebBody(
  res: http.IncomingMessage,
  method: string,
  status: number,
  resHeaders: Headers,
  signal: AbortSignal | undefined
): ReadableStream | null {
  const noBody =
    method === "HEAD" || status === 204 || status === 205 || status === 304;
  if (noBody) return null;

  let bodyStream: Readable = res;
  const decompressor = createDecompressionStream(
    res.headers["content-encoding"]
  );
  if (decompressor) {
    res.on("error", (err) => {
      decompressor.destroy(err);
    });
    res.pipe(decompressor);
    bodyStream = decompressor;
    resHeaders.delete("content-encoding");
    resHeaders.delete("content-length");
  }

  if (signal) {
    const onAbortDuringStream = () => {
      const reason =
        signal.reason instanceof Error
          ? signal.reason
          : new DOMException("The operation was aborted.", "AbortError");
      res.destroy(reason);
      if (bodyStream !== res) {
        bodyStream.destroy(reason);
      }
    };
    signal.addEventListener("abort", onAbortDuringStream, { once: true });
    const cleanup = () => {
      signal.removeEventListener("abort", onAbortDuringStream);
    };
    bodyStream.once("close", cleanup);
    bodyStream.once("end", cleanup);
  }

  return Readable.toWeb(bodyStream) as unknown as ReadableStream;
}

const CROSS_ORIGIN_STRIPPED_HEADERS = new Set([
  "authorization",
  "cookie",
  "x-api-key",
  "x-goog-api-key",
]);

function buildRedirectHeaders(
  headers: Record<string, string>,
  prevUrl: URL,
  nextUrl: URL,
  status: number
): Record<string, string> {
  const nextHeaders: Record<string, string> = {};
  const crossOrigin = nextUrl.origin !== prevUrl.origin;
  for (const [key, value] of Object.entries(headers)) {
    const lower = key.toLowerCase();
    if (crossOrigin && CROSS_ORIGIN_STRIPPED_HEADERS.has(lower)) continue;
    if (
      status === 303 &&
      (lower === "content-length" || lower === "content-type")
    ) {
      continue;
    }
    nextHeaders[key] = value;
  }
  return nextHeaders;
}

function attachRequestLifecycle(opts: {
  req: http.ClientRequest;
  signal: AbortSignal | undefined;
  socketTimeoutMs: number;
  allowFreshRetry: boolean;
  wasHeadersReceived: () => boolean;
  settleReject: (err: unknown) => void;
  retryFresh: () => void;
}): void {
  const {
    req,
    signal,
    socketTimeoutMs,
    allowFreshRetry,
    wasHeadersReceived,
    settleReject,
    retryFresh,
  } = opts;

  req.on("socket", (socket) => {
    socket.setKeepAlive(true, TCP_KEEP_ALIVE_INITIAL_DELAY_MS);
  });

  if (signal) {
    const onAbort = () => {
      const reason =
        signal.reason instanceof Error
          ? signal.reason
          : new DOMException("The operation was aborted.", "AbortError");
      req.destroy(reason);
      settleReject(reason);
    };
    signal.addEventListener("abort", onAbort, { once: true });
    req.once("close", () => {
      signal.removeEventListener("abort", onAbort);
    });
  }

  if (socketTimeoutMs > 0) {
    req.on("timeout", () => {
      const err = new DOMException("AI request timed out", "TimeoutError");
      req.destroy(err);
      settleReject(err);
    });
  }

  req.on("error", (err: NodeJS.ErrnoException) => {
    if (
      !wasHeadersReceived() &&
      !signal?.aborted &&
      allowFreshRetry &&
      req.reusedSocket &&
      isStaleReusedSocketError(err)
    ) {
      retryFresh();
      return;
    }
    settleReject(err);
  });
}

function executeNodeHttpRequest(
  url: URL,
  method: string,
  headers: Record<string, string>,
  body: Buffer | null,
  signal: AbortSignal | undefined,
  socketTimeoutMs: number,
  redirectsLeft: number,
  allowFreshRetry = true
): Promise<Response> {
  return new Promise<Response>((resolve, reject) => {
    if (signal?.aborted) {
      reject(
        signal.reason ??
          new DOMException("The operation was aborted.", "AbortError")
      );
      return;
    }

    const isHttps = url.protocol === "https:";
    const transport = isHttps ? https : http;
    const reqHeaders: Record<string, string> = { ...headers };
    const hasContentLength = Object.keys(reqHeaders).some(
      (k) => k.toLowerCase() === "content-length"
    );
    if (body && !hasContentLength) {
      reqHeaders["content-length"] = String(body.byteLength);
    }

    let settled = false;
    let headersReceived = false;
    const settleReject = (err: unknown) => {
      if (settled) return;
      settled = true;
      reject(err);
    };
    const settleResolve = (response: Response) => {
      if (settled) return;
      settled = true;
      resolve(response);
    };

    const req = transport.request(
      url,
      {
        method,
        headers: reqHeaders,
        agent: allowFreshRetry ? (isHttps ? httpsAgent : httpAgent) : false,
        timeout: socketTimeoutMs,
      },
      (res) => {
        headersReceived = true;
        const status = res.statusCode ?? 200;
        const location = res.headers.location;
        if (isRedirectStatus(status) && location && redirectsLeft > 0) {
          res.resume();
          const nextUrl = new URL(location, url);
          executeNodeHttpRequest(
            nextUrl,
            status === 303 ? "GET" : method,
            buildRedirectHeaders(headers, url, nextUrl, status),
            status === 303 ? null : body,
            signal,
            socketTimeoutMs,
            redirectsLeft - 1,
            allowFreshRetry
          ).then(settleResolve, settleReject);
          return;
        }

        const resHeaders = buildFetchResponseHeaders(res.headers);
        const webBody = buildResponseWebBody(res, method, status, resHeaders, signal);
        settleResolve(
          new Response(webBody, {
            status,
            statusText: res.statusMessage ?? "",
            headers: resHeaders,
          })
        );
      }
    );

    attachRequestLifecycle({
      req,
      signal,
      socketTimeoutMs,
      allowFreshRetry,
      wasHeadersReceived: () => headersReceived,
      settleReject,
      retryFresh: () => {
        executeNodeHttpRequest(
          url,
          method,
          headers,
          body,
          signal,
          socketTimeoutMs,
          redirectsLeft,
          false
        ).then(settleResolve, settleReject);
      },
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
