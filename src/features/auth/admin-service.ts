import { randomUUID } from "node:crypto";
import { accountQuery, accountQueryAll } from "@/db/accounts";
import { digest, randomToken } from "./crypto";
import type {
  AdminUserSummary,
  InviteSummary,
  RegistrationMode,
  UserRole,
  UserStatus,
} from "./schemas";
import { getRegistrationMode } from "./service";

export { getRegistrationMode } from "./service";

export async function setRegistrationMode(mode: RegistrationMode): Promise<RegistrationMode> {
  const now = Date.now();
  await accountQuery(
    `INSERT INTO pw_system_settings (key, value, updated_at) VALUES ($1,$2,$3)
     ON CONFLICT (key) DO UPDATE SET value = $2, updated_at = $3`,
    ["registration_mode", mode, now]
  );
  return getRegistrationMode();
}

interface AdminUserRow {
  id: string;
  email: string;
  has_password: number;
  google_linked: number;
  active_sessions: number | string;
  last_seen: number | string | null;
  display_name: string | null;
  avatar: string | null;
  role: string;
  status: string;
  email_verified_at: number | string | null;
  created_at: number | string | null;
  updated_at: number | string | null;
}

export async function listAdminUsers(search = "", page?: number): Promise<AdminUserSummary[]> {
  const q = search.trim().toLowerCase().slice(0, 254).replace(/[!%_]/g, c => "!" + c);
  const rows = await accountQueryAll<AdminUserRow>(
    `SELECT u.id, u.email, u.display_name, u.avatar, u.role, u.status, u.email_verified_at, u.created_at, u.updated_at,
       CASE WHEN u.password IS NULL THEN 0 ELSE 1 END AS has_password,
       CASE WHEN EXISTS (SELECT 1 FROM pw_oauth_accounts o WHERE o.owner=u.id AND o.provider='google')
         THEN 1 ELSE 0 END AS google_linked,
       (SELECT COUNT(*) FROM pw_sessions s WHERE s.owner=u.id AND s.expires > $2) AS active_sessions,
       (SELECT MAX(s.last_seen_at) FROM pw_sessions s WHERE s.owner=u.id AND s.expires > $2) AS last_seen
     FROM pw_users u
     WHERE LOWER(u.email) LIKE $1 ESCAPE '!' OR LOWER(COALESCE(u.display_name, '')) LIKE $1 ESCAPE '!'
     ORDER BY u.created_at DESC, u.id
     ${page === undefined ? "" : "LIMIT 21 OFFSET $3"}`,
    [`%${q}%`, Date.now(), ...(page === undefined ? [] : [page * 20])]
  );
  return rows.map((row) => ({
    activeSessions: Number(row.active_sessions),
    lastSeenAt: Number(row.last_seen ?? 0),
    id: row.id,
    email: row.email,
    displayName: row.display_name ?? null,
    avatar: row.avatar ?? null,
    role: row.role === "admin" ? "admin" : "user",
    status: row.status === "suspended" ? "suspended" : "active",
    emailVerified: Boolean(row.email_verified_at && Number(row.email_verified_at) > 0),
    hasPassword: Boolean(row.has_password),
    googleLinked: Boolean(row.google_linked),
    createdAt: Number(row.created_at ?? 0),
    updatedAt: Number(row.updated_at ?? 0),
  }));
}

export async function updateAdminUser(params: {
  actorId: string;
  targetId: string;
  status?: UserStatus;
  revokeSessions?: boolean;
  role?: UserRole;
}) {
  const actor = await accountQuery(
    "SELECT id FROM pw_users WHERE id = $1 AND role = 'admin' AND status = 'active'",
    [params.actorId]
  );
  if (!actor) return { error: "forbidden", status: 403 } as const;
  if (params.actorId === params.targetId) {
    if (params.status === "suspended") {
      return { error: "cannot_suspend_self", status: 400 } as const;
    }
    if (params.role === "user") {
      return { error: "cannot_demote_self", status: 400 } as const;
    }
  }
  const existing = await accountQuery<{ id: string; role: string; status: string }>(
    "SELECT id, role, status FROM pw_users WHERE id = $1",
    [params.targetId]
  );
  if (!existing) return { error: "not_found", status: 404 } as const;

  const nextRole = params.role ?? (existing.role === "admin" ? "admin" : "user");
  const nextStatus = params.status ?? (existing.status === "suspended" ? "suspended" : "active");
  const now = Date.now();
  await accountQuery(
    "UPDATE pw_users SET role = $1, status = $2, updated_at = $3 WHERE id = $4",
    [nextRole, nextStatus, now, params.targetId]
  );
  if (nextStatus === "suspended" || params.revokeSessions || existing.role !== nextRole) {
    // Role changes take effect on a fresh sign-in.
    await accountQuery("DELETE FROM pw_sessions WHERE owner = $1", [params.targetId]);
    await accountQuery("DELETE FROM pw_verification_tokens WHERE owner = $1", [params.targetId]);
    if (nextStatus === "suspended" || nextRole !== existing.role) {
      await accountQuery("UPDATE pw_invites SET revoked_at = $1 WHERE created_by = $2 AND revoked_at IS NULL", [now, params.targetId]);
    }
  }
  return { ok: true as const, role: nextRole, accountStatus: nextStatus };
}

interface RawInviteRow {
  id: string;
  email: string | null;
  role: string;
  max_uses: number | string;
  uses: number | string;
  expires: number | string;
  revoked_at: number | string | null;
  created_at: number | string;
}

export async function listInvites(): Promise<InviteSummary[]> {
  const rows = await accountQueryAll<RawInviteRow>(
    `SELECT id, email, role, max_uses, uses, expires, revoked_at, created_at
     FROM pw_invites
     ORDER BY created_at DESC`
  );
  return rows.map((row) => ({
    id: row.id,
    email: row.email ?? null,
    role: row.role === "admin" ? "admin" : "user",
    maxUses: Number(row.max_uses),
    uses: Number(row.uses),
    expires: Number(row.expires),
    revokedAt: row.revoked_at !== null && row.revoked_at !== undefined ? Number(row.revoked_at) : null,
    createdAt: Number(row.created_at),
  }));
}

export async function createInvite(params: {
  createdBy: string;
  email?: string | null;
  role?: UserRole;
  maxUses?: number;
  expiresInDays?: number;
}) {
  const now = Date.now();
  const id = randomUUID();
  const rawCode = randomToken(18);
  const role: UserRole = params.role === "admin" ? "admin" : "user";
  const maxUses = Math.max(1, Math.min(100, params.maxUses ?? 1));
  const expires = now + Math.max(1, Math.min(365, params.expiresInDays ?? 7)) * 86400 * 1000;
  const email = params.email?.trim().toLowerCase() || null;

  await accountQuery(
    `INSERT INTO pw_invites (id, code_digest, email, role, max_uses, uses, expires, created_by, revoked_at, created_at)
     VALUES ($1,$2,$3,$4,$5,0,$6,$7,NULL,$8)`,
    [id, digest(rawCode), email, role, maxUses, expires, params.createdBy, now]
  );

  return {
    code: rawCode,
    invite: {
      id,
      email,
      role,
      maxUses,
      uses: 0,
      expires,
      revokedAt: null,
      createdAt: now,
    } satisfies InviteSummary,
  };
}

export async function revokeInvite(inviteId: string): Promise<boolean> {
  const now = Date.now();
  const row = await accountQuery<{ id: string }>(
    "UPDATE pw_invites SET revoked_at = $1 WHERE id = $2 AND revoked_at IS NULL RETURNING id",
    [now, inviteId]
  );
  return Boolean(row?.id);
}
