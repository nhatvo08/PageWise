import { pgTable, text, integer, bigint, index, customType, primaryKey } from "drizzle-orm/pg-core";

export const users = pgTable("pw_users", {
  id: text("id").primaryKey(),
  email: text("email").unique().notNull(),
  password: text("password").notNull(),
});

export const sessions = pgTable("pw_sessions", {
  digest: text("digest").primaryKey(),
  owner: text("owner").notNull().references(() => users.id, { onDelete: "cascade" }),
  expires: bigint("expires", { mode: "number" }).notNull(),
}, t => [index("pw_sessions_expiry").on(t.expires)]);

export const attempts = pgTable("pw_attempts", {
  bucket: text("bucket").primaryKey(),
  hits: integer("hits").notNull(),
  expires: bigint("expires", { mode: "number" }).notNull(),
}, t => [index("pw_attempts_expiry").on(t.expires)]);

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
