import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { accountQuery, writeAccountBatch } from "@/db/accounts";
import {
  cookieName,
  digest,
  hashPassword,
  lifetime,
  randomToken,
  rememberLifetime,
  verifyPasswordHash,
} from "./crypto";
import type {
  Account,
  Credentials,
  RegistrationMode,
  UserRole,
  UserStatus,
} from "./schemas";

export { cookieName, lifetime, rememberLifetime } from "./crypto";

export interface SessionMeta {
  userAgent?: string | null;
  ip?: string | null;
  rememberMe?: boolean;
}

export interface RawUserRow {
  id: string;
  email: string;
  password: string | null;
  display_name: string | null;
  avatar: string | null;
  role: string | null;
  status: string | null;
  email_verified_at: number | string | null;
  created_at: number | string | null;
}

export function mapUserRow(row: RawUserRow): Account {
  const verifiedAt =
    row.email_verified_at !== null && row.email_verified_at !== undefined
      ? Number(row.email_verified_at)
      : null;
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name ?? null,
    avatar: row.avatar ?? null,
    role: row.role === "admin" ? "admin" : "user",
    status: row.status === "suspended" ? "suspended" : "active",
    emailVerified: verifiedAt !== null && verifiedAt > 0,
    emailVerifiedAt: verifiedAt && verifiedAt > 0 ? verifiedAt : null,
    hasPassword: Boolean(row.password),
    createdAt: Number(row.created_at ?? 0),
  };
}

export function parseAdminEmailAllowlist(): Set<string> {
  return new Set(
    (process.env.PAGEWISE_ADMIN_EMAILS || "")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
  );
}

export async function allowAttempt(key: string, maximum: number, now = Date.now()) {
  const row = await accountQuery<{ hits: number | string }>(
    `INSERT INTO pw_attempts (bucket, hits, expires) VALUES ($1, 1, $2)
     ON CONFLICT (bucket) DO UPDATE SET
       hits = CASE WHEN pw_attempts.expires <= $3 THEN 1 ELSE pw_attempts.hits + 1 END,
       expires = CASE WHEN pw_attempts.expires <= $3 THEN $2 ELSE pw_attempts.expires END
     RETURNING hits`,
    [digest(key), now + 900_000, now]
  );
  return row && Number(row.hits) <= maximum;
}

export function getEnvRegistrationMode(): RegistrationMode {
  const raw = (process.env.PAGEWISE_REGISTRATION || "").trim().toLowerCase();
  if (raw === "closed") return "closed";
  if (raw === "invite") return "invite";
  if (process.env.PAGEWISE_PUBLIC === "1" && raw !== "open") return "invite";
  return "open";
}

export async function getRegistrationMode(): Promise<RegistrationMode> {
  const row = await accountQuery<{ value: string }>(
    "SELECT value FROM pw_system_settings WHERE key = $1",
    ["registration_mode"]
  );
  const val = row?.value;
  if (val === "open" || val === "invite" || val === "closed") return val;
  return getEnvRegistrationMode();
}

export async function createSession(userId: string, meta?: SessionMeta) {
  const now = Date.now();
  const remember = Boolean(meta?.rememberMe);
  const maxAge = remember ? rememberLifetime : lifetime;
  const token = randomToken(32);
  const ua = meta?.userAgent ? meta.userAgent.slice(0, 256) : null;
  const ip = meta?.ip ? meta.ip.slice(0, 64) : null;
  await accountQuery(
    `INSERT INTO pw_sessions (digest, owner, expires, user_agent, ip, created_at, last_seen_at, remember_me)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [digest(token), userId, now + maxAge * 1000, ua, ip, now, now, remember ? 1 : 0]
  );
  return { token, maxAge };
}

export async function determineInitialRole(email: string): Promise<UserRole> {
  if (process.env.PAGEWISE_PUBLIC === "1") return "user";
  if (parseAdminEmailAllowlist().has(email.toLowerCase())) return "admin";
  const countRow = await accountQuery<{ cnt: number | string }>(
    "SELECT COUNT(*) AS cnt FROM pw_users"
  );
  return Number(countRow?.cnt ?? 0) === 0 ? "admin" : "user";
}

interface InviteRow {
  id: string;
  email: string | null;
  role: string;
  max_uses: number | string;
  uses: number | string;
  expires: number | string;
  revoked_at: number | string | null;
}

export async function validateInviteCode(
  code: string,
  email: string,
  now = Date.now()
): Promise<{ ok: true; invite: InviteRow } | { ok: false }> {
  const trimmed = code.trim();
  if (!trimmed) return { ok: false };
  const row = await accountQuery<InviteRow>(
    `SELECT id, email, role, max_uses, uses, expires, revoked_at
     FROM pw_invites WHERE code_digest = $1`,
    [digest(trimmed)]
  );
  if (!row) return { ok: false };
  if (row.revoked_at !== null && row.revoked_at !== undefined) return { ok: false };
  if (Number(row.expires) <= now) return { ok: false };
  if (Number(row.uses) >= Number(row.max_uses)) return { ok: false };
  if (row.email && row.email.toLowerCase() !== email.toLowerCase()) return { ok: false };
  return { ok: true, invite: row };
}

export async function authenticate(
  input: Credentials,
  source: string,
  meta?: SessionMeta
) {
  const { action, email, password, displayName, inviteCode } = input;
  const now = Date.now();
  if (
    !(await allowAttempt("source:" + source, 60, now)) ||
    !(await allowAttempt(action + ":" + email, 10, now))
  ) {
    return { error: "limited", status: 429 } as const;
  }
  await accountQuery("DELETE FROM pw_attempts WHERE expires <= $1", [now]);
  await accountQuery("DELETE FROM pw_sessions WHERE expires <= $1", [now]);

  let user: Account | undefined;
  if (action === "register") {
    const mode = await getRegistrationMode();
    if (mode === "closed") {
      return { error: "closed", status: 403 } as const;
    }

    let role = await determineInitialRole(email);
    let inviteId: string | null = null;
    if (mode === "invite" || (inviteCode && inviteCode.trim().length > 0)) {
      const checked = await validateInviteCode(inviteCode || "", email, now);
      if (!checked.ok) {
        return { error: mode === "invite" ? "invite_required" : "invite_invalid", status: 403 } as const;
      }
      inviteId = checked.invite.id;
      if (checked.invite.role === "admin") role = "admin";
    }

    const passwordHash = await hashPassword(password);
    const id = randomUUID();
    const name = displayName?.trim() || null;
    const conflict = await writeAccountBatch([{
      sql: `INSERT INTO pw_users (id, email, password, display_name, role, status, created_at, updated_at)
            VALUES ($1,$2,$3,$4,$5,'active',$6,$6) ON CONFLICT (email) DO NOTHING`,
      values: [id, email, passwordHash, name, role, now],
      required: true,
    }, ...(inviteId ? [{
      sql: `UPDATE pw_invites SET uses = uses + 1 WHERE id = $1 AND revoked_at IS NULL
            AND expires > $2 AND uses < max_uses AND (email IS NULL OR email = $3)`,
      values: [inviteId, Date.now(), email],
      required: true,
    }] : [])]);
    if (conflict === 0) return { error: "unavailable", status: 409 } as const;
    if (conflict !== null) return { error: "invite_invalid", status: 403 } as const;
    user = mapUserRow({
      id, email, password: passwordHash, display_name: name, avatar: null,
      role, status: "active", email_verified_at: null, created_at: now,
    });
  } else {
    const row = await accountQuery<RawUserRow>(
      `SELECT id, email, password, display_name, avatar, role, status, email_verified_at, created_at
       FROM pw_users WHERE email = $1`,
      [email]
    );
    const ok = await verifyPasswordHash(password, row?.password);
    if (!row || !ok) {
      return { error: "invalid", status: 401 } as const;
    }
    if ((row.status as UserStatus) === "suspended") {
      return { error: "suspended", status: 403 } as const;
    }
    user = mapUserRow(row);
    // Keep env allowlist admins upgraded automatically
    if (process.env.PAGEWISE_PUBLIC !== "1" && user.role !== "admin" && parseAdminEmailAllowlist().has(user.email.toLowerCase())) {
      await accountQuery("UPDATE pw_users SET role = 'admin', updated_at = $1 WHERE id = $2", [now, user.id]);
      user = { ...user, role: "admin" };
    }
  }

  const { token, maxAge } = await createSession(user.id, {
    ...meta,
    rememberMe: input.rememberMe ?? meta?.rememberMe,
  });
  return { user: user as Account, token, maxAge } as const;
}

export function verificationRequired() {
  return process.env.PAGEWISE_REQUIRE_VERIFICATION === "1";
}

export async function resolveAccount(token?: string, allowPending = false): Promise<Account | undefined> {
  if (!token || !/^[0-9a-f]{64}$/.test(token)) return undefined;
  const now = Date.now();
  const row = await accountQuery<RawUserRow & { last_seen_at: number | string | null; s_digest: string }>(
    `SELECT u.id, u.email, u.password, u.display_name, u.avatar, u.role, u.status,
            u.email_verified_at, u.created_at, s.last_seen_at, s.digest AS s_digest
     FROM pw_users u
     JOIN pw_sessions s ON u.id = s.owner
     WHERE s.digest = $1 AND s.expires > $2`,
    [digest(token), now]
  );
  if (!row) return undefined;
  if (row.status === "suspended") return undefined;
  if (!allowPending && verificationRequired() && !mapUserRow(row).emailVerified) return undefined;

  // Throttle session last_seen_at writes to once every 5 minutes
  if (now - Number(row.last_seen_at ?? 0) > 300_000) {
    await accountQuery("UPDATE pw_sessions SET last_seen_at = $1 WHERE digest = $2", [
      now,
      row.s_digest,
    ]).catch(() => {});
  }
  return mapUserRow(row);
}

export async function currentAccount(): Promise<Account | undefined> {
  return resolveAccount((await cookies()).get(cookieName)?.value);
}

export async function accountIncludingPending() {
  return resolveAccount(await currentSessionToken(), true);
}

export async function currentSessionToken(): Promise<string | undefined> {
  return (await cookies()).get(cookieName)?.value;
}

export async function revoke(token?: string) {
  if (token) await accountQuery("DELETE FROM pw_sessions WHERE digest = $1", [digest(token)]);
}
