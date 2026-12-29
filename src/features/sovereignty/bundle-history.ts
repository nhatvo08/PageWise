import fs from "node:fs";
import { getTableColumns } from "drizzle-orm";
import { type SQLiteTable } from "drizzle-orm/sqlite-core";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { ApiError } from "@/shared/api/route-handler";
import { resolveSafeBundleRelPath } from "./bundle-path";

const memory = "extensions/personal-intellectual-memory/";
const histories = [
  ["documents/highlights.json", schema.highlights],
  ["documents/bookmarks.json", schema.bookmarks],
  ["flashcards/reviews.json", schema.flashcardReviews],
  [memory + "acquisition-contexts.json", schema.acquisitionContexts],
  [memory + "claims.json", schema.knowledgeClaims],
  [memory + "belief-evolution.jsonl", schema.claimRevisions],
  [memory + "note-revisions.jsonl", schema.noteRevisions],
  [memory + "knowledge-edges.json", schema.knowledgeEdges],
] as const;

// Optional files in pwkb-v1. Only accept signed-off manifest entries and scalar
// fields declared in the destination table, in foreign-key order.
export function importBundleHistory(root: string, checksums: Record<string, string>, dryRun: boolean) {
  for (const [file, table] of histories) {
    if (!Object.hasOwn(checksums, file)) continue;
    const text = fs.readFileSync(resolveSafeBundleRelPath(root, file), "utf8");
    const data: unknown = file.endsWith(".jsonl")
      ? text.split(/\r?\n/).filter(line => line.trim()).map(line => JSON.parse(line))
      : JSON.parse(text);
    if (!Array.isArray(data)) throw new ApiError(400, "Invalid bundle history");
    restoreRows(table, data, dryRun);
  }
}

function restoreRows<T extends SQLiteTable>(table: T, data: unknown[], dryRun: boolean) {
  const shape: Record<string, z.ZodType> = {};
  for (const [key, column] of Object.entries(getTableColumns(table))) {
    const value = column.dataType === "number" ? z.number().finite() : z.string();
    shape[key] = column.notNull ? value : value.nullable();
  }
  const rowSchema = z.object(shape);
  for (const row of data) {
    const parsed = rowSchema.safeParse(row);
    if (!parsed.success) throw new ApiError(400, "Invalid bundle history entry");
    if (!dryRun) getDb().insert(table).values(parsed.data as T["$inferInsert"]).onConflictDoNothing().run();
  }
}
