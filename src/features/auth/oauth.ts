import { createHash, createHmac, randomUUID } from "node:crypto";
import { accountQuery } from "@/db/accounts";
import {
  getAppOrigin,
  randomToken,
  safeEqualHex,
  sanitizeNextPath,
  verifyPasswordHash,
} from "./crypto";
import {
  allowAttempt,
  currentAccount,
  createSession,
  determineInitialRole,
  getRegistrationMode,
  mapUserRow,
  type RawUserRow,
  type SessionMeta,
} from "./service";

const GOOGLE_AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
const GOOGLE_USERINFO_ENDPOINT = "https://openidconnect.googleapis.com/v1/userinfo";

export function isGoogleOAuthEnabled(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim()
  );
}

function getOAuthSigningSecret(): string {
  const secret = process.env.PAGEWISE_SECRET?.trim();
  if (secret && secret.length >= 16) return secret;
  return createHash("sha256")
    .update(process.env.GOOGLE_CLIENT_SECRET || "pagewise-dev-oauth")
    .digest("hex");
}

function signPayload(payloadB64: string): string {
  return createHmac("sha256", getOAuthSigningSecret())
    .update(payloadB64)
    .digest("base64url");
}

export function encodeSignedCookie<T extends object>(data: T): string {
  const body = Buffer.from(JSON.stringify(data), "utf8").toString("base64url");
  return `${body}.${signPayload(body)}`;
}

export function decodeSignedCookie<T>(raw: string | undefined): T | null {
  if (!raw) return null;
  const dot = raw.lastIndexOf(".");
  if (dot <= 0) return null;
  const body = raw.slice(0, dot);
  const sig = raw.slice(dot + 1);
  if (!safeEqualHex(sig, signPayload(body))) return null;
  try {
    return JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as T;
  } catch {
    return null;
  }
}

export interface GoogleOAuthStateCookie {
  state: string;
  verifier: string;
  mode: "login" | "link";
  next: string;
  userId?: string;
  exp: number;
}

export interface PendingGoogleLinkCookie {
  providerUserId: string;
  email: string;
  name: string | null;
  picture: string | null;
  existingUserId: string;
  next: string;
  rememberMe: boolean;
  exp: number;
}

export function buildGoogleRedirectUri(req: Request): string {
  return `${getAppOrigin(req)}/api/auth/google/callback`;
}

export function startGoogleOAuth(params: {
  req: Request;
  mode: "login" | "link";
  next?: string | null;
  userId?: string;
}) {
  const state = randomToken(16);
  const verifier = Buffer.from(randomToken(32), "hex").toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const next = sanitizeNextPath(params.next, params.mode === "link" ? "/settings?tab=account-security" : "/");

  const payload: GoogleOAuthStateCookie = {
    state,
    verifier,
    mode: params.mode,
    next,
    userId: params.userId,
    exp: Date.now() + 10 * 60 * 1000,
  };

  const url = new URL(GOOGLE_AUTH_ENDPOINT);
  url.searchParams.set("client_id", process.env.GOOGLE_CLIENT_ID!.trim());
  url.searchParams.set("redirect_uri", buildGoogleRedirectUri(params.req));
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid email profile");
  url.searchParams.set("state", state);
  url.searchParams.set("code_challenge", challenge);
  url.searchParams.set("code_challenge_method", "S256");
  url.searchParams.set("prompt", "select_account");

  return {
    authorizationUrl: url.toString(),
    stateCookieValue: encodeSignedCookie(payload),
  };
}

interface GoogleProfile {
  sub: string;
  email: string;
  email_verified?: boolean;
  name?: string;
  picture?: string;
}

async function exchangeGoogleCode(params: {
  code: string;
  verifier: string;
  redirectUri: string;
}): Promise<GoogleProfile> {
  const tokenRes = await fetch(GOOGLE_TOKEN_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code: params.code,
      client_id: process.env.GOOGLE_CLIENT_ID!.trim(),
      client_secret: process.env.GOOGLE_CLIENT_SECRET!.trim(),
      redirect_uri: params.redirectUri,
      grant_type: "authorization_code",
      code_verifier: params.verifier,
    }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!tokenRes.ok) {
    throw new Error(`Google token exchange failed (${tokenRes.status})`);
  }
  const tokenData = (await tokenRes.json()) as { access_token?: string };
  if (!tokenData.access_token) throw new Error("Missing Google access token");

  const infoRes = await fetch(GOOGLE_USERINFO_ENDPOINT, {
    headers: { Authorization: `Bearer ${tokenData.access_token}` },
    signal: AbortSignal.timeout(15_000),
  });
  if (!infoRes.ok) throw new Error(`Google userinfo failed (${infoRes.status})`);
  return (await infoRes.json()) as GoogleProfile;
}

export async function completeGoogleCallback(params: {
  req: Request;
  code: string;
  state: string;
  stateCookieRaw: string | undefined;
  meta: SessionMeta;
}) {
  const saved = decodeSignedCookie<GoogleOAuthStateCookie>(params.stateCookieRaw);
  if (!saved || saved.exp < Date.now() || !safeEqualHex(saved.state, params.state)) {
    return { kind: "error", code: "oauth_state", next: "/login" } as const;
  }

  let profile: GoogleProfile;
  try {
    profile = await exchangeGoogleCode({
      code: params.code,
      verifier: saved.verifier,
      redirectUri: buildGoogleRedirectUri(params.req),
    });
  } catch {
    return { kind: "error", code: "oauth_failed", next: "/login" } as const;
  }

  const email = (profile.email || "").trim().toLowerCase();
  if (!profile.sub || !email || profile.email_verified !== true) {
    return { kind: "error", code: "oauth_no_email", next: "/login" } as const;
  }
  const safePicture =
    profile.picture && profile.picture.startsWith("https://") ? profile.picture : null;
  const now = Date.now();

  // Explicit link mode from authenticated Account Settings
  if (saved.mode === "link" && saved.userId) {
    if ((await currentAccount())?.id !== saved.userId) {
      return { kind: "error", code: "oauth_state", next: "/login" } as const;
    }
    const existingOAuth = await accountQuery<{ owner: string }>(
      "SELECT owner FROM pw_oauth_accounts WHERE provider = 'google' AND provider_user_id = $1",
      [profile.sub]
    );
    if (existingOAuth && existingOAuth.owner !== saved.userId) {
      return { kind: "error", code: "oauth_in_use", next: "/settings?tab=account-security" } as const;
    }
    if (!existingOAuth) {
      await accountQuery(
        `INSERT INTO pw_oauth_accounts (provider, provider_user_id, owner, email, created_at)
         VALUES ('google',$1,$2,$3,$4)`,
        [profile.sub, saved.userId, email, now]
      );
    }
    return { kind: "linked", next: saved.next } as const;
  }

  // Login / Sign-up flow
  const linked = await accountQuery<{ owner: string }>(
    "SELECT owner FROM pw_oauth_accounts WHERE provider = 'google' AND provider_user_id = $1",
    [profile.sub]
  );

  if (linked) {
    const row = await accountQuery<RawUserRow>(
      `SELECT id, email, password, display_name, avatar, role, status, email_verified_at, created_at
       FROM pw_users WHERE id = $1`,
      [linked.owner]
    );
    if (!row || row.status === "suspended") {
      return { kind: "error", code: row ? "suspended" : "oauth_failed", next: "/login" } as const;
    }
    const { token, maxAge } = await createSession(row.id, params.meta);
    return { kind: "session", token, maxAge, next: saved.next } as const;
  }

  // Check if an account with the same email already exists
  const existingUser = await accountQuery<RawUserRow>(
    `SELECT id, email, password, display_name, avatar, role, status, email_verified_at, created_at
     FROM pw_users WHERE email = $1`,
    [email]
  );
  if (existingUser) {
    if (existingUser.status === "suspended") {
      return { kind: "error", code: "suspended", next: "/login" } as const;
    }
    // Require proof of the existing password before adding a new sign-in method.
    const pending: PendingGoogleLinkCookie = {
      providerUserId: profile.sub,
      email,
      name: profile.name?.trim().slice(0, 80) || null,
      picture: safePicture,
      existingUserId: existingUser.id,
      next: saved.next,
      rememberMe: Boolean(params.meta.rememberMe),
      exp: now + 10 * 60 * 1000,
    };
    return {
      kind: "needs_password_link",
      email,
      pendingCookieValue: encodeSignedCookie(pending),
      next: saved.next,
    } as const;
  }

  // New user via Google
  const mode = await getRegistrationMode();
  if (mode !== "open") {
    return { kind: "error", code: mode === "invite" ? "invite_required" : "closed", next: "/login" } as const;
  }

  const id = randomUUID();
  const role = await determineInitialRole(email);
  const created = await accountQuery<RawUserRow>(
    `INSERT INTO pw_users (id, email, password, display_name, avatar, role, status, email_verified_at, created_at, updated_at)
     VALUES ($1,$2,NULL,$3,$4,$5,'active',$6,$7,$7)
     RETURNING id, email, password, display_name, avatar, role, status, email_verified_at, created_at`,
    [
      id,
      email,
      profile.name?.trim().slice(0, 80) || null,
      safePicture,
      role,
      profile.email_verified ? now : null,
      now,
    ]
  );
  if (!created) return { kind: "error", code: "oauth_failed", next: "/login" } as const;

  await accountQuery(
    `INSERT INTO pw_oauth_accounts (provider, provider_user_id, owner, email, created_at)
     VALUES ('google',$1,$2,$3,$4)`,
    [profile.sub, id, email, now]
  );
  const user = mapUserRow(created);
  const { token, maxAge } = await createSession(user.id, params.meta);
  return { kind: "session", token, maxAge, next: saved.next } as const;
}

export async function confirmPendingGoogleLink(params: {
  pendingCookieRaw: string | undefined;
  password: string;
  meta: SessionMeta;
}) {
  if (!isGoogleOAuthEnabled()) return { error: "oauth_disabled", status: 403 } as const;
  const pending = decodeSignedCookie<PendingGoogleLinkCookie>(params.pendingCookieRaw);
  if (!pending || pending.exp < Date.now()) {
    return { error: "link_expired", status: 400 } as const;
  }
  const row = await accountQuery<RawUserRow>(
    `SELECT id, email, password, display_name, avatar, role, status, email_verified_at, created_at
     FROM pw_users WHERE id = $1`,
    [pending.existingUserId]
  );
  if (!row || row.status === "suspended" || row.email !== pending.email) {
    return { error: "invalid", status: 401 } as const;
  }
  if (!(await allowAttempt("google-confirm:" + row.id, 5))) {
    return { error: "limited", status: 429 } as const;
  }
  const ok = await verifyPasswordHash(params.password, row.password);
  if (!ok) return { error: "invalid_password", status: 401 } as const;

  const now = Date.now();
  await accountQuery(
    `INSERT INTO pw_oauth_accounts (provider, provider_user_id, owner, email, created_at)
     VALUES ('google',$1,$2,$3,$4)
     ON CONFLICT (provider, provider_user_id) DO NOTHING`,
    [pending.providerUserId, row.id, pending.email, now]
  );
  await accountQuery(
    `UPDATE pw_users
     SET email_verified_at = COALESCE(email_verified_at, $1),
         avatar = COALESCE(avatar, $2),
         updated_at = $1
     WHERE id = $3`,
    [now, pending.picture, row.id]
  );
  const { token, maxAge } = await createSession(row.id, {
    ...params.meta,
    rememberMe: pending.rememberMe,
  });
  return { ok: true, token, maxAge, next: pending.next } as const;
}

export async function unlinkGoogleAccount(userId: string) {
  const row = await accountQuery<{ password: string | null }>(
    "SELECT password FROM pw_users WHERE id = $1",
    [userId]
  );
  if (!row) return { error: "not_found", status: 404 } as const;
  if (!row.password) {
    return { error: "password_required_before_unlink", status: 400 } as const;
  }
  await accountQuery(
    "DELETE FROM pw_oauth_accounts WHERE owner = $1 AND provider = 'google'",
    [userId]
  );
  return { ok: true } as const;
}
