import { pgTable, text, integer, bigint, index, customType, primaryKey } from "drizzle-orm/pg-core";

export const users = pgTable("pw_users", {
  id: text("id").primaryKey(),
  email: text("email").unique().notNull(),
  password: text("password"),
  displayName: text("display_name"),
  avatar: text("avatar"),
  role: text("role").notNull().default("user"),
  status: text("status").notNull().default("active"),
  emailVerifiedAt: bigint("email_verified_at", { mode: "number" }),
  createdAt: bigint("created_at", { mode: "number" }).notNull().default(0),
  updatedAt: bigint("updated_at", { mode: "number" }).notNull().default(0),
});

export const sessions = pgTable("pw_sessions", {
  digest: text("digest").primaryKey(),
  owner: text("owner").notNull().references(() => users.id, { onDelete: "cascade" }),
  expires: bigint("expires", { mode: "number" }).notNull(),
  userAgent: text("user_agent"),
  ip: text("ip"),
  createdAt: bigint("created_at", { mode: "number" }).notNull().default(0),
  lastSeenAt: bigint("last_seen_at", { mode: "number" }).notNull().default(0),
  rememberMe: integer("remember_me").notNull().default(0),
}, t => [
  index("pw_sessions_expiry").on(t.expires),
  index("pw_sessions_owner").on(t.owner),
]);

export const attempts = pgTable("pw_attempts", {
  bucket: text("bucket").primaryKey(),
  hits: integer("hits").notNull(),
  expires: bigint("expires", { mode: "number" }).notNull(),
}, t => [index("pw_attempts_expiry").on(t.expires)]);

export const oauthAccounts = pgTable("pw_oauth_accounts", {
  provider: text("provider").notNull(),
  providerUserId: text("provider_user_id").notNull(),
  owner: text("owner").notNull().references(() => users.id, { onDelete: "cascade" }),
  email: text("email").notNull(),
  createdAt: bigint("created_at", { mode: "number" }).notNull(),
}, t => [
  primaryKey({ columns: [t.provider, t.providerUserId] }),
  index("pw_oauth_owner").on(t.owner),
]);

export const verificationTokens = pgTable("pw_verification_tokens", {
  digest: text("digest").primaryKey(),
  owner: text("owner").notNull().references(() => users.id, { onDelete: "cascade" }),
  purpose: text("purpose").notNull(),
  payload: text("payload"),
  expires: bigint("expires", { mode: "number" }).notNull(),
  usedAt: bigint("used_at", { mode: "number" }),
  createdAt: bigint("created_at", { mode: "number" }).notNull(),
}, t => [
  index("pw_verification_tokens_expiry").on(t.expires),
  index("pw_verification_tokens_owner_purpose").on(t.owner, t.purpose),
]);

export const invites = pgTable("pw_invites", {
  id: text("id").primaryKey(),
  codeDigest: text("code_digest").unique().notNull(),
  email: text("email"),
  role: text("role").notNull().default("user"),
  maxUses: integer("max_uses").notNull().default(1),
  uses: integer("uses").notNull().default(0),
  expires: bigint("expires", { mode: "number" }).notNull(),
  createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
  revokedAt: bigint("revoked_at", { mode: "number" }),
  createdAt: bigint("created_at", { mode: "number" }).notNull(),
});

export const systemSettings = pgTable("pw_system_settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
});

const bytes = customType<{ data: Buffer }>({ dataType: () => "bytea" });

export const uploads = pgTable("pw_uploads", {
  owner: text("owner").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  upload: text("upload").notNull(),
  content: bytes("content").notNull(),
  expires: bigint("expires", { mode: "number" }).notNull(),
}, t => [index("pw_uploads_expiry").on(t.expires)]);

export const files = pgTable("pw_files", {
  owner: text("owner").notNull().references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  content: bytes("content").notNull(),
  size: integer("size").notNull(),
}, t => [primaryKey({ columns: [t.owner, t.name] })]);
