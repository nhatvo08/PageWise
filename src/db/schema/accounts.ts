import { sqliteTable, text, integer, index, primaryKey } from "drizzle-orm/sqlite-core";

// Kept outside the per-workspace schema and migration journal.
export const users = sqliteTable("pw_users", {
  id: text("id").primaryKey(),
  email: text("email").unique().notNull(),
  password: text("password"),
  displayName: text("display_name"),
  avatar: text("avatar"),
  role: text("role").notNull().default("user"),
  status: text("status").notNull().default("active"),
  emailVerifiedAt: integer("email_verified_at"),
  createdAt: integer("created_at").notNull().default(0),
  updatedAt: integer("updated_at").notNull().default(0),
});

export const sessions = sqliteTable("pw_sessions", {
  digest: text("digest").primaryKey(),
  owner: text("owner").notNull().references(() => users.id, { onDelete: "cascade" }),
  expires: integer("expires").notNull(),
  userAgent: text("user_agent"),
  ip: text("ip"),
  createdAt: integer("created_at").notNull().default(0),
  lastSeenAt: integer("last_seen_at").notNull().default(0),
  rememberMe: integer("remember_me").notNull().default(0),
}, t => [
  index("pw_sessions_expiry").on(t.expires),
  index("pw_sessions_owner").on(t.owner),
]);

export const attempts = sqliteTable("pw_attempts", {
  bucket: text("bucket").primaryKey(),
  hits: integer("hits").notNull(),
  expires: integer("expires").notNull(),
}, t => [index("pw_attempts_expiry").on(t.expires)]);

export const oauthAccounts = sqliteTable("pw_oauth_accounts", {
  provider: text("provider").notNull(),
  providerUserId: text("provider_user_id").notNull(),
  owner: text("owner").notNull().references(() => users.id, { onDelete: "cascade" }),
  email: text("email").notNull(),
  createdAt: integer("created_at").notNull(),
}, t => [
  primaryKey({ columns: [t.provider, t.providerUserId] }),
  index("pw_oauth_owner").on(t.owner),
]);

export const verificationTokens = sqliteTable("pw_verification_tokens", {
  digest: text("digest").primaryKey(),
  owner: text("owner").notNull().references(() => users.id, { onDelete: "cascade" }),
  purpose: text("purpose").notNull(),
  payload: text("payload"),
  expires: integer("expires").notNull(),
  usedAt: integer("used_at"),
  createdAt: integer("created_at").notNull(),
}, t => [
  index("pw_verification_tokens_expiry").on(t.expires),
  index("pw_verification_tokens_owner_purpose").on(t.owner, t.purpose),
]);

export const invites = sqliteTable("pw_invites", {
  id: text("id").primaryKey(),
  codeDigest: text("code_digest").unique().notNull(),
  email: text("email"),
  role: text("role").notNull().default("user"),
  maxUses: integer("max_uses").notNull().default(1),
  uses: integer("uses").notNull().default(0),
  expires: integer("expires").notNull(),
  createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
  revokedAt: integer("revoked_at"),
  createdAt: integer("created_at").notNull(),
});

export const systemSettings = sqliteTable("pw_system_settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: integer("updated_at").notNull(),
});
