const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const ALLOWED_JSON_OR_MULTIPART = new Set([
  "application/json",
  "multipart/form-data",
]);

export type RequestGuardFailure = {
  ok: false;
  status: number;
  message: string;
};

export type RequestGuardResult = { ok: true } | RequestGuardFailure;

function normalizeHost(value: string | null | undefined): string {
  return (value || "").trim().toLowerCase();
}

function parseOriginHost(origin: string): string | null {
  try {
    const parsed = new URL(origin);
    return parsed.host.toLowerCase();
  } catch {
    return null;
  }
}

/**
 * Rejects browser cross-site mutation requests. Routes that intentionally accept
 * cross-origin extension requests (`/api/clipper`) are exempt from the Origin
 * host check but still require a JSON content type (and their own CORS allowlist).
 */
export function evaluateApiMutation(params: {
  method: string;
  headers: Headers;
  pathname: string;
  requestHost: string;
}): RequestGuardResult {
  const method = params.method.toUpperCase();
  if (!MUTATING_METHODS.has(method)) return { ok: true };

  const isClipper = params.pathname === "/api/clipper" || params.pathname.startsWith("/api/clipper/");
  if (!isClipper) {
    const origin = params.headers.get("origin");
    if (origin) {
      const originHost = parseOriginHost(origin);
      if (!originHost || originHost !== normalizeHost(params.requestHost)) {
        return {
          ok: false,
          status: 403,
          message: "Cross-origin API mutations are not allowed",
        };
      }
    }

    const fetchSite = params.headers.get("sec-fetch-site");
    if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
      return {
        ok: false,
        status: 403,
        message: "Cross-site API mutations are not allowed",
      };
    }
  }

  const contentType = (params.headers.get("content-type") || "")
    .split(";")[0]
    .trim()
    .toLowerCase();
  const hasBody =
    params.headers.has("content-length") &&
    Number(params.headers.get("content-length")) > 0
      ? true
      : params.headers.has("transfer-encoding");

  // Body-less DELETE is how the UI removes resources.
  if (method === "DELETE" && !hasBody) return { ok: true };

  if (!ALLOWED_JSON_OR_MULTIPART.has(contentType)) {
    return {
      ok: false,
      status: 415,
      message:
        "Unsupported Content-Type. API mutations require application/json or multipart/form-data.",
    };
  }

  return { ok: true };
}

function constantTimeEqual(a: string, b: string): boolean {
  let diff = a.length ^ b.length;
  const max = Math.max(a.length, b.length);
  for (let i = 0; i < max; i++) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diff === 0;
}

function decodeBasicAuth(header: string | null | undefined): string | null {
  if (!header) return null;
  const match = /^Basic\s+([A-Za-z0-9+/=]+)$/i.exec(header.trim());
  if (!match) return null;
  try {
    const binary = atob(match[1]);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}

export function buildClipperCorsHeaders(
  origin: string | null | undefined,
  configured?: string[]
): Record<string, string> {
  const cleanOrigin = (origin || "").trim();
  if (!cleanOrigin) return {};
  const allowlist = new Set(configured ??
    (process.env.PAGEWISE_CLIPPER_ORIGINS || "")
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean)
  );
  if (!allowlist.has(cleanOrigin)) return {};
  return {
    "Access-Control-Allow-Origin": cleanOrigin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers":
      "Content-Type, X-PageWise-Clipper-Token",
    Vary: "Origin",
  };
}

export function verifyBasicAuth(
  header: string | null | undefined,
  expectedUser: string,
  expectedPass: string
): boolean {
  const decoded = decodeBasicAuth(header);
  if (decoded === null) return false;
  return constantTimeEqual(decoded, `${expectedUser}:${expectedPass}`);
}

export type BasicAuthConfig =
  | { mode: "disabled" }
  | { mode: "misconfigured" }
  | { mode: "enabled"; user: string; pass: string };

export function getBasicAuthConfig(
  env: Record<string, string | undefined> = process.env
): BasicAuthConfig {
  const user = env.PAGEWISE_BASIC_AUTH_USER || "";
  const pass = env.PAGEWISE_BASIC_AUTH_PASS || "";
  if (!user && !pass) return { mode: "disabled" };
  if (!user || !pass) return { mode: "misconfigured" };
  return { mode: "enabled", user, pass };
}

export function verifyClipperToken(
  header: string | null | undefined,
  expectedToken: string
): boolean {
  if (!expectedToken) return true;
  return constantTimeEqual(header || "", expectedToken);
}
