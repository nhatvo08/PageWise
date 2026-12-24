import { randomBytes } from "node:crypto";
import { z } from "zod";
import { getSqlite } from "@/db";
import { decryptSecret, encryptSecret } from "@/lib/crypto";
import { ApiError } from "@/shared/api/route-handler";
import { getBasicAuthConfig, verifyBasicAuth, verifyClipperToken } from "@/lib/security/request-guard";

export const clipperKey = "clipper.secret";
const originsSchema = z.array(z.string().trim().max(512).refine(value => {
  if (/^(chrome|moz)-extension:\/\/[a-z0-9-]+$/i.test(value)) return true;
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) && value === url.origin;
  } catch { return false; }
}, "Invalid origin")).max(50);

export const clipperUpdate = z.object({
  action: z.enum(["generate", "save", "reset"]),
  origins: originsSchema.default([]),
});

export function getClipperSettings() {
  const value = getSqlite().prepare("SELECT value FROM app_settings WHERE key = ?").pluck().get(clipperKey);
  let stored: { token: string; origins: string[] } | undefined;
  if (typeof value === "string") {
    try {
      stored = z.object({ token: z.string(), origins: originsSchema }).parse(JSON.parse(decryptSecret(value)));
    } catch {
      throw new ApiError(409, "Clipper settings locked. Restore the original key or reset Clipper.");
    }
  }
  return {
    token: stored?.token || process.env.PAGEWISE_CLIPPER_TOKEN || "",
    origins: stored?.origins ?? (process.env.PAGEWISE_CLIPPER_ORIGINS ?? "").split(",").map(s => s.trim()).filter(Boolean),
    managed: !!stored?.token,
    customOrigins: !!stored,
  };
}

export function updateClipperSettings(input: z.infer<typeof clipperUpdate>) {
  const db = getSqlite();
  if (input.action === "reset") {
    db.prepare("DELETE FROM app_settings WHERE key = ?").run(clipperKey);
  } else {
    const current = getClipperSettings();
    const token = input.action === "generate" ? randomBytes(32).toString("base64url")
      : current.managed ? current.token : "";
    const value = encryptSecret(JSON.stringify({ token, origins: [...new Set(input.origins)] }));
    db.prepare("INSERT INTO app_settings(key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at")
      .run(clipperKey, value, Date.now());
  }
  return getClipperSettings();
}

export function authorizeClip(req: Request, settings: ReturnType<typeof getClipperSettings>) {
  const supplied = req.headers.get("x-pagewise-clipper-token");
  const auth = getBasicAuthConfig();
  if (auth.mode === "misconfigured") throw new ApiError(503, "Authentication misconfigured");
  if (settings.token) {
    if (!verifyClipperToken(supplied, settings.token)) throw new ApiError(401, "Invalid or missing clipper token");
  } else if (auth.mode === "enabled" && !verifyBasicAuth(req.headers.get("authorization"), auth.user, auth.pass)) {
    throw new ApiError(401, "Authentication required");
  }
  const origin = req.headers.get("origin");
  // Legacy environment origins grant CORS only. A saved list also restricts browser POSTs.
  if (settings.customOrigins && origin && settings.origins.length && !settings.origins.includes(origin) && origin !== new URL(req.url).origin) {
    throw new ApiError(403, "Clipper origin not allowed");
  }
}
