import { accountQuery } from "@/db/accounts";
import { digest, hashPassword, randomToken, verifyPasswordHash } from "./crypto";
import { isEmailDeliveryConfigured, renderEmailTemplate, sendAuthEmail } from "./email";
import { allowAttempt, mapUserRow, type RawUserRow } from "./service";

export type TokenPurpose = "verify_email" | "reset_password" | "change_email";

const TOKEN_TTL_MS: Record<TokenPurpose, number> = {
  verify_email: 24 * 60 * 60 * 1000,
  reset_password: 60 * 60 * 1000,
  change_email: 60 * 60 * 1000,
};

export async function createVerificationToken(
  owner: string,
  purpose: TokenPurpose,
  payload: string | null = null
): Promise<string> {
  const now = Date.now();
  await accountQuery("DELETE FROM pw_verification_tokens WHERE expires <= $1", [now]);
  // Invalidate prior unused tokens for the same owner & purpose
  await accountQuery(
    "DELETE FROM pw_verification_tokens WHERE owner = $1 AND purpose = $2 AND used_at IS NULL",
    [owner, purpose]
  );
  const rawToken = randomToken(32);
  await accountQuery(
    `INSERT INTO pw_verification_tokens (digest, owner, purpose, payload, expires, used_at, created_at)
     VALUES ($1,$2,$3,$4,$5,NULL,$6)`,
    [digest(rawToken), owner, purpose, payload, now + TOKEN_TTL_MS[purpose], now]
  );
  return rawToken;
}

interface TokenRow {
  digest: string;
  owner: string;
  purpose: string;
  payload: string | null;
  expires: number | string;
  used_at: number | string | null;
}

export async function consumeVerificationToken(
  rawToken: string,
  purpose: TokenPurpose,
  expectedOwner?: string
): Promise<{ ok: true; owner: string; payload: string | null } | { ok: false }> {
  if (!rawToken || rawToken.length < 16) return { ok: false };
  const now = Date.now();
  const row = await accountQuery<TokenRow>(
    `UPDATE pw_verification_tokens
     SET used_at = $1
     WHERE digest = $2 AND purpose = $3 AND used_at IS NULL AND expires > $1
     AND ($4 = '' OR owner = $4)
     RETURNING digest, owner, purpose, payload, expires, used_at`,
    [now, digest(rawToken), purpose, expectedOwner ?? ""]
  );
  if (!row) return { ok: false };
  return { ok: true, owner: row.owner, payload: row.payload };
}

export async function sendVerificationEmail(params: {
  userId: string;
  email: string;
  origin: string;
  locale?: "vi" | "en";
}) {
  const token = await createVerificationToken(params.userId, "verify_email", params.email);
  const url = `${params.origin}/verify-email?token=${encodeURIComponent(token)}`;
  const isEn = params.locale === "en";
  const content = renderEmailTemplate({
    title: isEn ? "Verify your PageWise email" : "Xác minh email PageWise của bạn",
    body: isEn
      ? "Click the button below to confirm your email address. This link expires in 24 hours."
      : "Nhấn nút bên dưới để xác nhận địa chỉ email của bạn. Liên kết có hiệu lực trong 24 giờ.",
    ctaLabel: isEn ? "Verify email" : "Xác minh email",
    ctaUrl: url,
    footer: isEn
      ? "If you didn't request this, you can safely ignore this email."
      : "Nếu bạn không yêu cầu thao tác này, hãy bỏ qua email.",
  });
  return sendAuthEmail({
    to: params.email,
    subject: isEn ? "Verify your PageWise email" : "Xác minh email PageWise",
    ...content,
  });
}

export async function verifyEmailToken(rawToken: string, owner?: string) {
  const consumed = await consumeVerificationToken(rawToken, "verify_email", owner);
  if (!consumed.ok) return { error: "invalid_token", status: 400 } as const;
  const now = Date.now();
  const verified = await accountQuery(
    "UPDATE pw_users SET email_verified_at = $1, updated_at = $1 WHERE id = $2 AND email = $3 AND status = 'active' RETURNING id",
    [now, consumed.owner, consumed.payload]
  );
  if (!verified) return { error: "invalid_token", status: 400 } as const;
  return { ok: true } as const;
}

export async function requestPasswordReset(params: {
  email: string;
  origin: string;
  source: string;
  locale?: "vi" | "en";
}) {
  const now = Date.now();
  if (
    !(await allowAttempt("reset-src:" + params.source, 30, now)) ||
    !(await allowAttempt("reset:" + params.email, 5, now))
  ) {
    return { error: "limited", status: 429 } as const;
  }

  const row = await accountQuery<RawUserRow>(
    `SELECT id, email, password, display_name, avatar, role, status, email_verified_at, created_at
     FROM pw_users WHERE email = $1`,
    [params.email]
  );
  // Report mail capability only, independent of mailbox membership.
  const delivered = isEmailDeliveryConfigured();
  if (!row || row.status === "suspended") {
    return { ok: true, delivered } as const;
  }

  const token = await createVerificationToken(row.id, "reset_password", row.email);
  const url = `${params.origin}/reset-password?token=${encodeURIComponent(token)}`;
  const isEn = params.locale === "en";
  const content = renderEmailTemplate({
    title: isEn ? "Reset your PageWise password" : "Đặt lại mật khẩu PageWise",
    body: isEn
      ? "Use the button below to choose a new password. This link expires in 1 hour."
      : "Nhấn nút bên dưới để đặt mật khẩu mới. Liên kết có hiệu lực trong 1 giờ.",
    ctaLabel: isEn ? "Reset password" : "Đặt lại mật khẩu",
    ctaUrl: url,
    footer: isEn
      ? "If you didn't request a password reset, you can safely ignore this email."
      : "Nếu bạn không yêu cầu đặt lại mật khẩu, hãy bỏ qua email này.",
  });
  await sendAuthEmail({
    to: row.email,
    subject: isEn ? "Reset your PageWise password" : "Đặt lại mật khẩu PageWise",
    ...content,
  }).catch(() => console.error("Password reset delivery failed"));
  return { ok: true, delivered } as const;
}

export async function resetPasswordWithToken(rawToken: string, newPassword: string) {
  const consumed = await consumeVerificationToken(rawToken, "reset_password");
  if (!consumed.ok) return { error: "invalid_token", status: 400 } as const;
  const now = Date.now();
  const passwordHash = await hashPassword(newPassword);
  const updated = await accountQuery(
    "UPDATE pw_users SET password = $1, email_verified_at = $2, updated_at = $2 WHERE id = $3 AND email = $4 AND status = 'active' RETURNING id",
    [passwordHash, now, consumed.owner, consumed.payload]
  );
  if (!updated) return { error: "invalid_token", status: 400 } as const;
  await accountQuery("DELETE FROM pw_verification_tokens WHERE owner = $1", [consumed.owner]);
  // Revoke every existing session on password reset
  await accountQuery("DELETE FROM pw_sessions WHERE owner = $1", [consumed.owner]);
  return { ok: true } as const;
}

export async function requestEmailChange(params: {
  userId: string;
  newEmail: string;
  currentPassword?: string;
  origin: string;
  locale?: "vi" | "en";
}) {
  const now = Date.now();
  if (!(await allowAttempt("change-email:" + params.userId, 5, now))) {
    return { error: "limited", status: 429 } as const;
  }
  const userRow = await accountQuery<RawUserRow>(
    `SELECT id, email, password, display_name, avatar, role, status, email_verified_at, created_at
     FROM pw_users WHERE id = $1`,
    [params.userId]
  );
  if (!userRow) return { error: "not_found", status: 404 } as const;
  if (userRow.password) {
    const valid = await verifyPasswordHash(params.currentPassword || "", userRow.password);
    if (!valid) return { error: "invalid_password", status: 401 } as const;
  }
  const normalized = params.newEmail.trim().toLowerCase();
  if (normalized === userRow.email.toLowerCase()) {
    return { error: "same_email", status: 400 } as const;
  }
  const existing = await accountQuery<{ id: string }>(
    "SELECT id FROM pw_users WHERE email = $1",
    [normalized]
  );
  if (existing) {
    return { error: "unavailable", status: 409 } as const;
  }

  const token = await createVerificationToken(params.userId, "change_email", normalized);
  const url = `${params.origin}/verify-email?mode=change-email&token=${encodeURIComponent(token)}`;
  const isEn = params.locale === "en";
  const content = renderEmailTemplate({
    title: isEn ? "Confirm your new PageWise email" : "Xác nhận email PageWise mới",
    body: isEn
      ? `Click below to confirm changing your account email to ${normalized}. This link expires in 1 hour.`
      : `Nhấn nút bên dưới để xác nhận đổi email tài khoản sang ${normalized}. Liên kết có hiệu lực trong 1 giờ.`,
    ctaLabel: isEn ? "Confirm new email" : "Xác nhận email mới",
    ctaUrl: url,
    footer: isEn
      ? "If you didn't request this change, you can ignore this email."
      : "Nếu bạn không yêu cầu thay đổi này, hãy bỏ qua email.",
  });
  const delivery = await sendAuthEmail({
    to: normalized,
    subject: isEn ? "Confirm your new PageWise email" : "Xác nhận email PageWise mới",
    ...content,
  });
  return {
    ok: true,
    delivered: delivery.delivered,
    user: mapUserRow(userRow),
  } as const;
}

export async function confirmEmailChangeToken(rawToken: string) {
  const consumed = await consumeVerificationToken(rawToken, "change_email");
  if (!consumed.ok || !consumed.payload) return { error: "invalid_token", status: 400 } as const;
  const newEmail = consumed.payload.trim().toLowerCase();
  const conflict = await accountQuery<{ id: string }>(
    "SELECT id FROM pw_users WHERE email = $1 AND id != $2",
    [newEmail, consumed.owner]
  );
  if (conflict) return { error: "unavailable", status: 409 } as const;
  const now = Date.now();
  await accountQuery(
    "UPDATE pw_users SET email = $1, email_verified_at = $2, updated_at = $2 WHERE id = $3",
    [newEmail, now, consumed.owner]
  );
  await accountQuery("DELETE FROM pw_verification_tokens WHERE owner = $1", [consumed.owner]);
  await accountQuery("DELETE FROM pw_sessions WHERE owner = $1", [consumed.owner]);
  return { ok: true, email: newEmail } as const;
}
