import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";

export const cookieName = "pw_session";
export const lifetime = 7 * 86400;
export const rememberLifetime = 30 * 86400;
export const googleOAuthCookie = "pw_google_oauth";
export const googleLinkCookie = "pw_google_link";

export function digest(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString("hex");
}

export function derivePassword(password: string, salt: string): Promise<Buffer> {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(
      password,
      salt,
      64,
      { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 ** 2 },
      (error, key) => (error ? reject(error) : resolve(key))
    );
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  const key = await derivePassword(password, salt);
  return `scrypt-v1:${salt}:${key.toString("hex")}`;
}

export async function verifyPasswordHash(
  password: string,
  stored: string | null | undefined
): Promise<boolean> {
  const [, salt, hash] = stored?.split(":") ?? [];
  const key = await derivePassword(password, salt || randomBytes(16).toString("hex"));
  if (!stored || !hash) return false;
  const expected = Buffer.from(hash, "hex");
  if (expected.length !== key.length) return false;
  return timingSafeEqual(key, expected);
}

export function safeEqualHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

export function sanitizeNextPath(raw: string | null | undefined, fallback = "/"): string {
  if (typeof raw !== "string" || Array.from(raw).some(c => c.charCodeAt(0) < 32)) return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\")) {
    return fallback;
  }
  if (/^\/(login|register|forgot-password|reset-password)(\/|\?|$)/i.test(trimmed)) {
    return fallback;
  }
  return trimmed;
}

export function summarizeUserAgent(raw: string | null | undefined): string {
  const ua = (raw || "").trim();
  if (!ua) return "Unknown device";
  const browser = /Edg\//i.test(ua)
    ? "Edge"
    : /OPR\//i.test(ua)
      ? "Opera"
      : /Chrome\//i.test(ua) && !/Chromium\//i.test(ua)
        ? "Chrome"
        : /Firefox\//i.test(ua)
          ? "Firefox"
          : /Safari\//i.test(ua)
            ? "Safari"
            : "Browser";
  const os = /Windows/i.test(ua)
    ? "Windows"
    : /iPhone|iPad/i.test(ua)
      ? "iOS"
      : /Android/i.test(ua)
        ? "Android"
        : /Mac OS X|Macintosh/i.test(ua)
          ? "macOS"
          : /Linux/i.test(ua)
            ? "Linux"
            : "Unknown OS";
  return `${browser} · ${os}`;
}

export function getClientIp(req?: Request): string {
  if (!req) return "local";
  if (process.env.PAGEWISE_TRUST_PROXY !== "1") return "local";
  const forwarded = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (forwarded) return forwarded.slice(0, 64);
  return "local";
}

export function isSecureRequest(req?: Request): boolean {
  if (process.env.PAGEWISE_PUBLIC === "1") return true;
  const override = process.env.PAGEWISE_COOKIE_SECURE?.trim().toLowerCase();
  if (override === "true" || override === "1") return true;
  if (override === "false" || override === "0") return false;
  if (!req) return false;
  const proto = req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
  if (proto === "https") return true;
  try {
    return new URL(req.url).protocol === "https:";
  } catch {
    return false;
  }
}

export function configuredAppOrigin() {
  return process.env.PAGEWISE_APP_URL?.trim().replace(/\/+$/, "") || "";
}

export function getAppOrigin(req: Request): string {
  const configured = configuredAppOrigin();
  if (process.env.PAGEWISE_PUBLIC === "1" && !configured) throw new Error("Missing PAGEWISE_APP_URL");
  if (configured) {
    return configured.replace(/\/+$/, "");
  }
  const proto = req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const host = req.headers.get("x-forwarded-host")?.split(",")[0]?.trim() || req.headers.get("host")?.trim();
  if (host) {
    const scheme = proto || (isSecureRequest(req) ? "https" : "http");
    return `${scheme}://${host}`;
  }
  return new URL(req.url).origin;
}

export function sessionCookieOptions(req: Request, maxAge: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    secure: isSecureRequest(req),
    maxAge,
  };
}
