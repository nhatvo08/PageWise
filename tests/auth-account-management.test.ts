import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { resetDbForTests } from "@/db";
import { accountQuery } from "@/db/accounts";
import {
  authenticate,
  getClientIp,
  getRegistrationMode,
  requestPasswordReset,
  changePassword,
  confirmEmailChangeToken,
  createInvite,
  createVerificationToken,
  deleteUserAccount,
  getAccountProfile,
  listAdminUsers,
  listInvites,
  listUserSessions,
  requestEmailChange,
  resetPasswordWithToken,
  resolveAccount,
  revokeInvite,
  revokeOtherUserSessions,
  revokeUserSessionByPublicId,
  sanitizeNextPath,
  setRegistrationMode,
  summarizeUserAgent,
  unlinkGoogleAccount,
  updateAccountProfile,
  updateAdminUser,
  verifyEmailToken,
} from "@/features/auth/server";
import { POST as authPost } from "@/app/api/auth/route";

let dir: string;
const pw1 = "first strong password 123";
const pw2 = "second strong password 456";

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-acct-"));
  vi.stubEnv("PAGEWISE_DATA_DIR", dir);
  vi.stubEnv("PAGEWISE_DATABASE_URL", "");
  vi.stubEnv("PAGEWISE_REGISTRATION", "open");
  vi.stubEnv("PAGEWISE_ADMIN_EMAILS", "");
  vi.stubEnv("RESEND_API_KEY", "");
  vi.stubEnv("SMTP_HOST", "");
  vi.stubEnv("PAGEWISE_PUBLIC", "");
  vi.stubEnv("PAGEWISE_REQUIRE_VERIFICATION", "");
  resetDbForTests();
});

afterEach(() => {
  resetDbForTests();
  fs.rmSync(dir, { recursive: true, force: true });
  vi.unstubAllEnvs();
});

it("migrates legacy accounts.db containing only 0000_famous_sentinels without losing users", async () => {
  const file = path.join(dir, "accounts.db");
  const legacy = new Database(file);
  legacy.exec(`
    CREATE TABLE __drizzle_migrations (id SERIAL PRIMARY KEY, hash text NOT NULL, created_at integer);
    CREATE TABLE pw_users (id text PRIMARY KEY NOT NULL, email text NOT NULL, password text NOT NULL);
    CREATE UNIQUE INDEX pw_users_email_unique ON pw_users (email);
    CREATE TABLE pw_sessions (digest text PRIMARY KEY NOT NULL, owner text NOT NULL, expires integer NOT NULL, FOREIGN KEY (owner) REFERENCES pw_users(id) ON DELETE CASCADE);
    CREATE TABLE pw_attempts (bucket text PRIMARY KEY NOT NULL, hits integer NOT NULL, expires integer NOT NULL);
    INSERT INTO pw_users (id, email, password) VALUES ('11111111-1111-1111-1111-111111111111', 'old@example.org', 'scrypt-v1:aa:bb');
    INSERT INTO pw_sessions (digest, owner, expires) VALUES ('sess1', '11111111-1111-1111-1111-111111111111', 9999999999999);
  `);
  // Mark 0000 migration applied using drizzle journal timestamp
  const journal = JSON.parse(
    fs.readFileSync(path.join(process.cwd(), "drizzle/accounts/meta/_journal.json"), "utf8")
  ) as { entries: Array<{ when: number }> };
  legacy.prepare("INSERT INTO __drizzle_migrations (hash, created_at) VALUES ('0000', ?)").run(journal.entries[0].when);
  legacy.close();

  const migrated = await accountQuery<{ id: string; email: string; role: string; status: string }>(
    "SELECT id, email, role, status FROM pw_users WHERE email = $1",
    ["old@example.org"]
  );
  expect(migrated).toEqual({
    id: "11111111-1111-1111-1111-111111111111",
    email: "old@example.org",
    role: "user",
    status: "active",
  });

  // Also ensure fresh DB migrates straight through drizzle-orm without errors
  const freshFile = path.join(dir, "fresh.db");
  const fresh = new Database(freshFile);
  fresh.pragma("foreign_keys = OFF");
  migrate(drizzle(fresh), { migrationsFolder: path.join(process.cwd(), "drizzle", "accounts") });
  fresh.close();
});

it("promotes first user to admin, handles invite-only mode, and suspends/revokes sessions", async () => {
  const first = await authenticate(
    { action: "register", email: "admin@example.org", password: pw1, displayName: "Boss" },
    "1.1.1.1",
    { userAgent: "Mozilla/5.0 Chrome/120 Windows" }
  );
  expect("error" in first).toBe(false);
  if ("error" in first) throw new Error("expected user");
  expect(first.user.role).toBe("admin");

  await setRegistrationMode("invite");
  const blocked = await authenticate(
    { action: "register", email: "guest@example.org", password: pw1 },
    "2.2.2.2"
  );
  expect(blocked).toEqual({ error: "invite_required", status: 403 });

  const { code, invite } = await createInvite({
    createdBy: first.user.id,
    email: "guest@example.org",
    maxUses: 1,
    expiresInDays: 3,
  });
  expect((await listInvites()).length).toBe(1);

  const wrongEmail = await authenticate(
    { action: "register", email: "other@example.org", password: pw1, inviteCode: code },
    "2.2.2.2"
  );
  expect(wrongEmail).toEqual({ error: "invite_required", status: 403 });

  const second = await authenticate(
    { action: "register", email: "guest@example.org", password: pw1, inviteCode: code },
    "2.2.2.2"
  );
  if ("error" in second) throw new Error("expected user");
  expect(second.user.role).toBe("user");

  // Invite already exhausted
  const reused = await authenticate(
    { action: "register", email: "guest@example.org", password: pw1, inviteCode: code },
    "2.2.2.2"
  );
  expect(reused).toEqual({ error: "invite_required", status: 403 });

  // Self-suspension blocked
  expect(
    await updateAdminUser({ actorId: first.user.id, targetId: first.user.id, status: "suspended" })
  ).toEqual({ error: "cannot_suspend_self", status: 400 });

  // Suspending another user immediately kills their session
  expect(await resolveAccount(second.token)).toBeDefined();
  expect(
    await updateAdminUser({ actorId: first.user.id, targetId: second.user.id, status: "suspended" })
  ).toEqual({ ok: true, role: "user", accountStatus: "suspended" });
  expect(await resolveAccount(second.token)).toBeUndefined();
  expect(
    await authenticate({ action: "login", email: "guest@example.org", password: pw1 }, "2.2.2.2")
  ).toEqual({ error: "suspended", status: 403 });

  expect((await listAdminUsers("admin")).length).toBe(1);
  expect(await revokeInvite(invite.id)).toBe(true);
}, 25000);

it("supports profile update, session revocation, password change, email verification & change, and deletion", async () => {
  const reg = await authenticate(
    { action: "register", email: "user@example.org", password: pw1, rememberMe: false },
    "1.2.3.4",
    { userAgent: "Mozilla/5.0 Firefox/130 Linux" }
  );
  if ("error" in reg) throw new Error("expected user");
  const userId = reg.user.id;

  const login2 = await authenticate(
    { action: "login", email: "user@example.org", password: pw1, rememberMe: true },
    "5.6.7.8",
    { userAgent: "Mozilla/5.0 Safari/17 iPhone" }
  );
  if ("error" in login2) throw new Error("expected user");
  expect(login2.maxAge).toBeGreaterThan(reg.maxAge);

  const sessions = await listUserSessions(userId, login2.token);
  expect(sessions.length).toBe(2);
  const other = sessions.find((s) => !s.current)!;
  expect(await revokeUserSessionByPublicId(userId, other.id)).toBe(true);
  expect(await resolveAccount(reg.token)).toBeUndefined();
  expect(await revokeOtherUserSessions(userId, login2.token)).toBe(0);

  // Profile update
  const updated = await updateAccountProfile(userId, { displayName: "Minh Nguyen" });
  expect(updated?.displayName).toBe("Minh Nguyen");

  // Email verification token
  const verifyTok = await createVerificationToken(userId, "verify_email", "user@example.org");
  expect(await verifyEmailToken(verifyTok)).toEqual({ ok: true });
  expect(await verifyEmailToken(verifyTok)).toEqual({ error: "invalid_token", status: 400 });
  expect((await getAccountProfile(userId))?.emailVerified).toBe(true);

  // Email change flow
  const changeReq = await requestEmailChange({
    userId,
    newEmail: "new@example.org",
    currentPassword: pw1,
    origin: "http://localhost:3000",
  });
  expect("ok" in changeReq && changeReq.ok).toBe(true);
  const changeTok = await createVerificationToken(userId, "change_email", "new@example.org");
  expect(await confirmEmailChangeToken(changeTok)).toEqual({ ok: true, email: "new@example.org" });
  expect((await getAccountProfile(userId))?.email).toBe("new@example.org");

  // Change password revokes other sessions
  expect(
    await changePassword({
      userId,
      currentPassword: "wrong password value",
      newPassword: pw2,
      currentSessionToken: login2.token,
    })
  ).toEqual({ error: "invalid_password", status: 401 });
  expect(
    await changePassword({
      userId,
      currentPassword: pw1,
      newPassword: pw2,
      currentSessionToken: login2.token,
    })
  ).toEqual({ ok: true });

  // Reset password revokes all sessions
  const resetTok = await createVerificationToken(userId, "reset_password", "new@example.org");
  expect(await resetPasswordWithToken(resetTok, pw1)).toEqual({ ok: true });
  expect(await resolveAccount(login2.token)).toBeUndefined();

  // Delete account wipes DB row + local workspace dir
  const wsDir = path.join(dir, "workspaces", userId);
  fs.mkdirSync(wsDir, { recursive: true });
  fs.writeFileSync(path.join(wsDir, "note.md"), "secret");
  expect(
    await deleteUserAccount({ userId, confirmEmail: "wrong@example.org", password: pw1 })
  ).toEqual({ error: "email_mismatch", status: 400 });
  expect(
    await deleteUserAccount({ userId, confirmEmail: "new@example.org", password: pw1 })
  ).toEqual({ ok: true });
  expect(fs.existsSync(wsDir)).toBe(false);
  expect(await getAccountProfile(userId)).toBeUndefined();
}, 30000);

it("blocks unlinking Google when no password is set and validates safe helpers", async () => {
  await accountQuery(
    `INSERT INTO pw_users (id, email, password, role, status, created_at, updated_at)
     VALUES ('22222222-2222-2222-2222-222222222222', 'g@example.org', NULL, 'user', 'active', 1, 1)`
  );
  expect(await unlinkGoogleAccount("22222222-2222-2222-2222-222222222222")).toEqual({
    error: "password_required_before_unlink",
    status: 400,
  });

  expect(sanitizeNextPath("//evil.com")).toBe("/");
  expect(sanitizeNextPath("https://evil.com")).toBe("/");
  expect(sanitizeNextPath("/login")).toBe("/");
  expect(sanitizeNextPath("/library?sort=recent")).toBe("/library?sort=recent");
  expect(summarizeUserAgent("Mozilla/5.0 (Windows NT 10.0) Chrome/125.0")).toBe("Chrome · Windows");

  // Secure cookie respects protocol instead of forcing NODE_ENV=production
  const res = await authPost(
    new NextRequest("http://localhost:3000/api/auth", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "register", email: "http@example.org", password: pw1 }),
    })
  );
  expect(res.status).toBe(200);
  expect(res.headers.get("set-cookie")).not.toMatch(/;\s*Secure/i);
}, 20000);

it("requires explicit public admin enrollment and verifies the address before workspace access", async () => {
  vi.stubEnv("PAGEWISE_PUBLIC", "1");
  vi.stubEnv("PAGEWISE_REQUIRE_VERIFICATION", "1");
  vi.stubEnv("PAGEWISE_REGISTRATION", "");
  const email = "owner@example.org";
  vi.stubEnv("PAGEWISE_ADMIN_EMAILS", email);
  expect(await getRegistrationMode()).toBe("invite");
  const input = { action: "register", email, password: pw1 } as const;
  expect(await authenticate(input, "local")).toMatchObject({ error: "invite_required" });
  const issue = () => execFileSync(process.execPath, ["scripts/bootstrap-admin.mjs", email], {
    encoding: "utf8", env: { ...process.env, PAGEWISE_DATA_DIR: dir, PAGEWISE_DATABASE_URL: "" },
  }).trim().split("\n").at(-1)!;
  const code = issue();
  expect(code).toMatch(/^[a-f0-9]{48}$/);
  const reg = await authenticate({ ...input, inviteCode: code }, "local");
  if ("error" in reg) throw new Error("expected admin");
  expect(reg.user.role).toBe("admin");
  expect(await resolveAccount(reg.token)).toBeUndefined();
  expect((await resolveAccount(reg.token, true))?.email).toBe(email);
  const token = await createVerificationToken(reg.user.id, "verify_email", email);
  expect(await verifyEmailToken(token, "different-owner")).toMatchObject({ error: "invalid_token" });
  expect(await verifyEmailToken(token, reg.user.id)).toEqual({ ok: true });
  expect((await resolveAccount(reg.token))?.emailVerified).toBe(true);
  expect(await deleteUserAccount({ userId: reg.user.id, confirmEmail: email, password: pw1 }))
    .toMatchObject({ error: "last_admin" });
  await setRegistrationMode("open");
  const member = await authenticate({ ...input, email: "reader@example.org" }, "local");
  if ("error" in member) throw new Error("expected user");
  expect(member.user.role).toBe("user");
  expect(await updateAdminUser({ actorId: member.user.id, targetId: reg.user.id, role: "user" }))
    .toMatchObject({ status: 403 });
  expect((await listAdminUsers("reader", 0))[0]?.activeSessions).toBe(1);
  await updateAdminUser({ actorId: reg.user.id, targetId: member.user.id, revokeSessions: true });
  expect(await resolveAccount(member.token, true)).toBeUndefined();
}, 30000);

it("never grants public admin by signup order or unverified address, and invalidates stale recovery links", async () => {
  vi.stubEnv("PAGEWISE_PUBLIC", "1");
  const email = "test@example.org";
  vi.stubEnv("PAGEWISE_ADMIN_EMAILS", email);
  const reg = await authenticate({ action: "register", email, password: pw1 }, "local");
  if ("error" in reg) throw new Error("expected user");
  expect(reg.user.role).toBe("user");
  const id = reg.user.id;
  const oldLink = await createVerificationToken(id, "reset_password", email);
  const change = await createVerificationToken(id, "change_email", "next@example.org");
  expect(await confirmEmailChangeToken(change)).toMatchObject({ ok: true });
  expect(await resetPasswordWithToken(oldLink, pw2)).toMatchObject({ error: "invalid_token" });
  expect(await resolveAccount(reg.token)).toBeUndefined();
  const params = { source: "local", origin: "https://study.example.org" };
  const unknown = await requestPasswordReset({ ...params, email });
  expect(await requestPasswordReset({ ...params, email: "next@example.org" })).toEqual(unknown);
  const req = new Request(params.origin, { headers: { "x-forwarded-for": "192.0.2.1" } });
  vi.stubEnv("PAGEWISE_TRUST_PROXY", "");
  expect(getClientIp(req)).toBe("local");
  vi.stubEnv("PAGEWISE_TRUST_PROXY", "1");
  expect(getClientIp(req)).toBe("192.0.2.1");
}, 20000);
