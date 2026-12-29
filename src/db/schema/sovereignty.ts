import { sqliteTable, text, integer, index } from "drizzle-orm/sqlite-core";

export const sovereigntyExports = sqliteTable(
  "sovereignty_exports",
  {
    id: text("id").primaryKey(),
    formatVersion: text("format_version").default("pwkb-v1").notNull(),
    targetDir: text("target_dir").notNull(),
    mode: text("mode").default("export").notNull(), // export | verify | import
    itemCountsJson: text("item_counts_json").default("{}").notNull(),
    checksumSha256: text("checksum_sha256").default("").notNull(),
    status: text("status").default("ok").notNull(), // ok | failed
    errorMessage: text("error_message").default("").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [index("idx_sovereignty_exports_created").on(table.createdAt)]
);

/**
 * Privacy-preserving audit ledger for permanent Cascade Purge requests.
 * Stores ONLY a one-way SHA-256 hash of the deleted entity ID — never retains
 * the deleted title, body, or file path.
 */
export const dataPurgeLogs = sqliteTable(
  "data_purge_logs",
  {
    id: text("id").primaryKey(),
    entityType: text("entity_type").notNull(), // document | note | course
    entityIdHash: text("entity_id_hash").notNull(),
    removedFilesCount: integer("removed_files_count").default(0).notNull(),
    purgedAiLogsCount: integer("purged_ai_logs_count").default(0).notNull(),
    vacuumed: integer("vacuumed").default(0).notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [index("idx_data_purge_logs_created").on(table.createdAt)]
);
