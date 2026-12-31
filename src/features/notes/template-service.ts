import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { createId, safeJsonParse } from "@/lib/utils";
import { ApiError } from "@/shared/api/route-handler";
import type { CustomNoteTemplateItem, NoteCategory } from "@/contracts";

export const createCustomTemplateSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(300).optional().default(""),
  category: z.enum(["general", "key_idea", "question", "review"]).optional().default("general"),
  content: z.string().max(100_000).default(""),
  tags: z.array(z.string().trim().min(1).max(60)).max(20).optional().default([]),
});

function serializeTemplate(
  row: typeof schema.noteTemplates.$inferSelect
): CustomNoteTemplateItem {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    category: row.category as NoteCategory,
    content: row.content,
    tags: safeJsonParse<string[]>(row.tagsJson, []),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function listCustomNoteTemplates(): CustomNoteTemplateItem[] {
  const db = getDb();
  const rows = db
    .select()
    .from(schema.noteTemplates)
    .orderBy(desc(schema.noteTemplates.updatedAt))
    .all();
  return rows.map(serializeTemplate);
}

export function createCustomNoteTemplate(
  input: z.infer<typeof createCustomTemplateSchema>
): CustomNoteTemplateItem {
  const db = getDb();
  const now = Date.now();
  const record: typeof schema.noteTemplates.$inferInsert = {
    id: createId("ntpl"),
    name: input.name.trim(),
    description: input.description.trim(),
    category: input.category,
    content: input.content,
    tagsJson: JSON.stringify(Array.from(new Set(input.tags))),
    createdAt: now,
    updatedAt: now,
  };
  db.insert(schema.noteTemplates).values(record).run();
  const created = db
    .select()
    .from(schema.noteTemplates)
    .where(eq(schema.noteTemplates.id, record.id))
    .get();
  return serializeTemplate(created!);
}

export function deleteCustomNoteTemplate(id: string): void {
  const db = getDb();
  const existing = db
    .select({ id: schema.noteTemplates.id })
    .from(schema.noteTemplates)
    .where(eq(schema.noteTemplates.id, id))
    .get();
  if (!existing) throw new ApiError(404, "Template not found");
  db.delete(schema.noteTemplates).where(eq(schema.noteTemplates.id, id)).run();
}
