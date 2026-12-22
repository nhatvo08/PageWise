import fs from "node:fs";
import path from "node:path";
import { accountQuery, accountQueryAll, cloudEnabled, writeAccountBatch } from "@/db/accounts";
import { dataRoot } from "@/db/data-dir";
import { digest, hashPassword, summarizeUserAgent, verifyPasswordHash } from "./crypto";
import { isEmailDeliveryConfigured } from "./email";
import { isGoogleOAuthEnabled } from "./oauth";
import type {
  AccountProfile,
  ProfileUpdateInput,
  SessionInfo,
} from "./schemas";
import { mapUserRow, type RawUserRow } from "./service";

function sessionPublicId(sessionDigest: string): string {
  return digest(`sid:${sessionDigest}`).slice(0, 24);
}

export async function getAccountProfile(userId: string): Promise<AccountProfile | undefined> {
  const row = await accountQuery<RawUserRow>(
    `SELECT id, email, password, display_name, avatar, role, status, email_verified_at, created_at
     FROM pw_users WHERE id = $1`,
    [userId]
  );
  if (!row) return undefined;
  const google = await accountQuery<{ email: string }>(
    "SELECT email FROM pw_oauth_accounts WHERE owner = $1 AND provider = 'google'",
    [userId]
  );
  return {
    ...mapUserRow(row),
    googleLinked: Boolean(google),
    googleEmail: google?.email ?? null,
    googleEnabled: isGoogleOAuthEnabled(),
    emailDeliveryConfigured: isEmailDeliveryConfigured(),
  };
}

export async function updateAccountProfile(userId: string, input: ProfileUpdateInput) {
  const row = await accountQuery<RawUserRow>(
    `SELECT id, email, password, display_name, avatar, role, status, email_verified_at, created_at
     FROM pw_users WHERE id = $1`,
    [userId]
  );
  if (!row) return undefined;
  const nextName =
    input.displayName === undefined
      ? row.display_name
      : input.displayName?.trim() || null;
  const nextAvatar =
    input.avatar === undefined
      ? row.avatar
      : input.avatar === ""
        ? null
        : input.avatar;
  const now = Date.now();
  await accountQuery(
    "UPDATE pw_users SET display_name = $1, avatar = $2, updated_at = $3 WHERE id = $4",
    [nextName, nextAvatar, now, userId]
  );
  return getAccountProfile(userId);
}

export async function changePassword(params: {
  userId: string;
  currentPassword: string;
  newPassword: string;
  currentSessionToken?: string;
}) {
  const row = await accountQuery<{ password: string | null }>(
    "SELECT password FROM pw_users WHERE id = $1",
    [params.userId]
  );
  if (!row) return { error: "not_found", status: 404 } as const;
  if (!row.password) return { error: "no_password_set", status: 400 } as const;
  const ok = await verifyPasswordHash(params.currentPassword, row.password);
  if (!ok) return { error: "invalid_password", status: 401 } as const;
  const now = Date.now();
  const nextHash = await hashPassword(params.newPassword);
  const conflict = await writeAccountBatch([
    { sql: "UPDATE pw_users SET password = $1, updated_at = $2 WHERE id = $3 AND password = $4",
      values: [nextHash, now, params.userId, row.password], required: true },
    { sql: "DELETE FROM pw_verification_tokens WHERE owner = $1", values: [params.userId] },
    { sql: "DELETE FROM pw_sessions WHERE owner = $1 AND digest != $2",
      values: [params.userId, params.currentSessionToken ? digest(params.currentSessionToken) : ""] },
  ]);
  if (conflict !== null) return { error: "invalid_password", status: 401 } as const;
  return { ok: true } as const;
}

export async function setInitialPassword(userId: string, newPassword: string) {
  const row = await accountQuery<{ password: string | null }>(
    "SELECT password FROM pw_users WHERE id = $1",
    [userId]
  );
  if (!row) return { error: "not_found", status: 404 } as const;
  if (row.password) return { error: "password_already_set", status: 400 } as const;
  const now = Date.now();
  const nextHash = await hashPassword(newPassword);
  const updated = await accountQuery("UPDATE pw_users SET password = $1, updated_at = $2 WHERE id = $3 AND password IS NULL RETURNING id", [
    nextHash,
    now,
    userId,
  ]);
  if (!updated) return { error: "password_already_set", status: 409 } as const;
  return { ok: true } as const;
}

interface RawSessionRow {
  digest: string;
  expires: number | string;
  user_agent: string | null;
  ip: string | null;
  created_at: number | string | null;
  last_seen_at: number | string | null;
  remember_me: number | string | null;
}

export async function listUserSessions(
  userId: string,
  currentToken?: string
): Promise<SessionInfo[]> {
  const now = Date.now();
  const currentDigest = currentToken ? digest(currentToken) : "";
  const rows = await accountQueryAll<RawSessionRow>(
    `SELECT digest, expires, user_agent, ip, created_at, last_seen_at, remember_me
     FROM pw_sessions
     WHERE owner = $1 AND expires > $2
     ORDER BY last_seen_at DESC, created_at DESC`,
    [userId, now]
  );
  return rows.map((row) => ({
    id: sessionPublicId(row.digest),
    userAgent: row.user_agent || "",
    deviceLabel: summarizeUserAgent(row.user_agent),
    ip: row.ip || "local",
    createdAt: Number(row.created_at ?? 0),
    lastSeenAt: Number(row.last_seen_at ?? 0),
    expires: Number(row.expires),
    rememberMe: Number(row.remember_me ?? 0) === 1,
    current: row.digest === currentDigest,
  }));
}

export async function revokeUserSessionByPublicId(
  userId: string,
  publicId: string
): Promise<boolean> {
  const rows = await accountQueryAll<{ digest: string }>(
    "SELECT digest FROM pw_sessions WHERE owner = $1",
    [userId]
  );
  const match = rows.find((row) => sessionPublicId(row.digest) === publicId);
  if (!match) return false;
  await accountQuery("DELETE FROM pw_sessions WHERE owner = $1 AND digest = $2", [
    userId,
    match.digest,
  ]);
  return true;
}

export async function revokeOtherUserSessions(
  userId: string,
  currentToken?: string
): Promise<number> {
  const rows = await accountQueryAll<{ digest: string }>(
    "SELECT digest FROM pw_sessions WHERE owner = $1",
    [userId]
  );
  const currentDigest = currentToken ? digest(currentToken) : "";
  const targets = rows.filter((row) => row.digest !== currentDigest);
  if (currentDigest) {
    await accountQuery("DELETE FROM pw_sessions WHERE owner = $1 AND digest != $2", [
      userId,
      currentDigest,
    ]);
  } else {
    await accountQuery("DELETE FROM pw_sessions WHERE owner = $1", [userId]);
  }
  return targets.length;
}

export async function deleteUserAccount(params: {
  userId: string;
  confirmEmail: string;
  password?: string;
}) {
  const row = await accountQuery<{ id: string; email: string; password: string | null }>(
    "SELECT id, email, password FROM pw_users WHERE id = $1",
    [params.userId]
  );
  if (!row) return { error: "not_found", status: 404 } as const;
  if (row.email.toLowerCase() !== params.confirmEmail.trim().toLowerCase()) {
    return { error: "email_mismatch", status: 400 } as const;
  }
  if (row.password) {
    const ok = await verifyPasswordHash(params.password || "", row.password);
    if (!ok) return { error: "invalid_password", status: 401 } as const;
  }

  // Prevent locking the public installation out of administration.
  const removed = await accountQuery(
    `DELETE FROM pw_users WHERE id = $1 AND
      ($2 = 0 OR role <> 'admin' OR EXISTS (
        SELECT 1 FROM pw_users WHERE id <> $1 AND role = 'admin' AND status = 'active'
          AND ($3 = 0 OR email_verified_at > 0)
      )) RETURNING id`,
    [params.userId, process.env.PAGEWISE_PUBLIC === "1" ? 1 : 0, process.env.PAGEWISE_REQUIRE_VERIFICATION === "1" ? 1 : 0]
  );
  if (!removed) return { error: "last_admin", status: 409 } as const;
  // Cascade deletes pw_sessions, pw_oauth_accounts, pw_verification_tokens,
  // and on cloud PostgreSQL also cascades pw_files & pw_uploads.

  if (!cloudEnabled() && /^[a-f0-9-]{36}$/.test(params.userId)) {
    const workspaceDir = path.join(dataRoot(), "workspaces", params.userId);
    try {
      fs.rmSync(workspaceDir, { recursive: true, force: true });
    } catch {
      // Best-effort cleanup; DB record is already gone.
    }
  }
  return { ok: true } as const;
}
