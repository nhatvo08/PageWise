import { sqliteTable, text, integer, index } from "drizzle-orm/sqlite-core";

// Kept outside the per-workspace schema and migration journal.
export const users = sqliteTable("pw_users", {
  id: text("id").primaryKey(),
  email: text("email").unique().notNull(),
  password: text("password").notNull(),
});

export const sessions = sqliteTable("pw_sessions", {
  digest: text("digest").primaryKey(),
  owner: text("owner").notNull().references(() => users.id, { onDelete: "cascade" }),
  expires: integer("expires").notNull(),
}, t => [index("pw_sessions_expiry").on(t.expires)]);

export const attempts = sqliteTable("pw_attempts", {
  bucket: text("bucket").primaryKey(),
  hits: integer("hits").notNull(),
  expires: integer("expires").notNull(),
}, t => [index("pw_attempts_expiry").on(t.expires)]);
