import { and, desc, eq, or } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { createId } from "@/lib/utils";
import type {
  ChatMemoryCategory,
  ChatMemoryEntryItem,
  ChatMemoryProvenance,
  ChatMemoryScope,
} from "@/core";

const MAX_ACTIVE_MEMORIES = 40;
const MAX_MEMORY_PROMPT_CHARS = 5_000;

function rowToMemory(
  row: typeof schema.chatMemoryEntries.$inferSelect
): ChatMemoryEntryItem {
  return {
    id: row.id,
    scope: (row.scope as ChatMemoryScope) || "global",
    projectId: row.projectId ?? null,
    category: (row.category as ChatMemoryCategory) || "fact",
    content: row.content,
    sourceSessionId: row.sourceSessionId ?? null,
    sourceMessageId: row.sourceMessageId ?? null,
    provenance: (row.provenance as ChatMemoryProvenance) || "manual",
    pinned: row.pinned === 1,
    confidence: row.confidence,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function normalizeFingerprint(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function listMemoryEntries(filters?: {
  scope?: ChatMemoryScope;
  projectId?: string | null;
}): ChatMemoryEntryItem[] {
  const db = getDb();
  const clauses = [];
  if (filters?.scope) clauses.push(eq(schema.chatMemoryEntries.scope, filters.scope));
  if (filters?.projectId) clauses.push(eq(schema.chatMemoryEntries.projectId, filters.projectId));

  const rows =
    clauses.length > 0
      ? db
          .select()
          .from(schema.chatMemoryEntries)
          .where(and(...clauses))
          .orderBy(desc(schema.chatMemoryEntries.pinned), desc(schema.chatMemoryEntries.updatedAt))
          .all()
      : db
          .select()
          .from(schema.chatMemoryEntries)
          .orderBy(desc(schema.chatMemoryEntries.pinned), desc(schema.chatMemoryEntries.updatedAt))
          .all();

  return rows.map(rowToMemory);
}

/**
 * Resolves active global + project memories sorted by:
 * pinned first -> project scope -> confidence -> recency, capped by character budget.
 */
export function resolveActiveMemories(args: {
  projectId?: string | null;
}): ChatMemoryEntryItem[] {
  const db = getDb();
  const clauses = [eq(schema.chatMemoryEntries.scope, "global")];
  if (args.projectId) {
    clauses.push(
      and(
        eq(schema.chatMemoryEntries.scope, "project"),
        eq(schema.chatMemoryEntries.projectId, args.projectId)
      )!
    );
  }
  const rows = db
    .select()
    .from(schema.chatMemoryEntries)
    .where(or(...clauses))
    .orderBy(
      desc(schema.chatMemoryEntries.pinned),
      desc(schema.chatMemoryEntries.confidence),
      desc(schema.chatMemoryEntries.updatedAt)
    )
    .limit(MAX_ACTIVE_MEMORIES)
    .all();

  const selected: ChatMemoryEntryItem[] = [];
  let chars = 0;
  for (const r of rows) {
    const item = rowToMemory(r);
    if (chars + item.content.length + 24 > MAX_MEMORY_PROMPT_CHARS && !item.pinned) {
      continue;
    }
    selected.push(item);
    chars += item.content.length + 24;
  }
  return selected;
}

export function upsertMemoryEntry(input: {
  id?: string;
  scope?: ChatMemoryScope;
  projectId?: string | null;
  category?: ChatMemoryCategory;
  content: string;
  sourceSessionId?: string | null;
  sourceMessageId?: string | null;
  provenance?: ChatMemoryProvenance;
  pinned?: boolean;
  confidence?: number;
}): ChatMemoryEntryItem {
  const db = getDb();
  const now = Date.now();
  const scope: ChatMemoryScope =
    input.scope === "project" && input.projectId ? "project" : "global";
  const projectId = scope === "project" ? input.projectId ?? null : null;
  const content = input.content.trim().slice(0, 600);
  const category: ChatMemoryCategory = input.category ?? "fact";
  const provenance: ChatMemoryProvenance = input.provenance ?? "manual";
  const confidence = Math.max(
    10,
    Math.min(100, Math.round(input.confidence ?? (provenance === "manual" ? 95 : 75)))
  );

  if (input.id) {
    const existing = db
      .select()
      .from(schema.chatMemoryEntries)
      .where(eq(schema.chatMemoryEntries.id, input.id))
      .get();
    if (existing) {
      const pinned =
        input.pinned !== undefined ? (input.pinned ? 1 : 0) : existing.pinned;
      db.update(schema.chatMemoryEntries)
        .set({
          scope,
          projectId,
          category,
          content,
          pinned,
          confidence,
          updatedAt: now,
        })
        .where(eq(schema.chatMemoryEntries.id, input.id))
        .run();
      return rowToMemory({
        ...existing,
        scope,
        projectId,
        category,
        content,
        pinned,
        confidence,
        updatedAt: now,
      });
    }
  }

  // Deduplicate by normalized fingerprint within the same scope/project
  const fp = normalizeFingerprint(content);
  const existingRows = listMemoryEntries({
    scope,
    ...(projectId ? { projectId } : {}),
  });
  const dup = existingRows.find(
    (item) =>
      normalizeFingerprint(item.content) === fp &&
      (item.projectId ?? null) === projectId
  );
  if (dup) {
    const nextPinned = input.pinned !== undefined ? (input.pinned ? 1 : 0) : dup.pinned ? 1 : 0;
    const nextConf = Math.max(dup.confidence, confidence);
    db.update(schema.chatMemoryEntries)
      .set({
        content,
        category,
        pinned: nextPinned,
        confidence: nextConf,
        updatedAt: now,
      })
      .where(eq(schema.chatMemoryEntries.id, dup.id))
      .run();
    return {
      ...dup,
      content,
      category,
      pinned: nextPinned === 1,
      confidence: nextConf,
      updatedAt: now,
    };
  }

  const row = {
    id: createId("mem"),
    scope,
    projectId,
    category,
    content,
    sourceSessionId: input.sourceSessionId ?? null,
    sourceMessageId: input.sourceMessageId ?? null,
    provenance,
    pinned: input.pinned ? 1 : 0,
    confidence,
    createdAt: now,
    updatedAt: now,
  };
  db.insert(schema.chatMemoryEntries).values(row).run();
  return rowToMemory(row);
}

export function deleteMemoryEntry(id: string): boolean {
  const db = getDb();
  const existing = db
    .select({ id: schema.chatMemoryEntries.id })
    .from(schema.chatMemoryEntries)
    .where(eq(schema.chatMemoryEntries.id, id))
    .get();
  if (!existing) return false;
  db.delete(schema.chatMemoryEntries)
    .where(eq(schema.chatMemoryEntries.id, id))
    .run();
  return true;
}

const AUTO_MEMORY_PATTERNS: ReadonlyArray<{
  re: RegExp;
  category: ChatMemoryCategory;
}> = [
  {
    re: /(?:tôi luôn muốn|tôi thích|hãy luôn trả lời|always prefer|please always|from now on|từ giờ hãy)\s+([^.!?\n]{8,180})/i,
    category: "preference",
  },
  {
    re: /(?:chúng ta chốt|quyết định dùng|we decided to use|let's standardize on|chọn kiến trúc)\s+([^.!?\n]{8,180})/i,
    category: "decision",
  },
  {
    re: /(?:dự án của tôi dùng|my project uses|my stack is|tôi đang làm về|i work on)\s+([^.!?\n]{8,180})/i,
    category: "fact",
  },
];

/**
 * Deterministic, zero-latency post-turn auto-memory extractor.
 * Detects durable user preferences, architecture decisions, and project facts
 * from the user's message and stores deduplicated `auto_extracted` entries with provenance.
 */
export function extractAutoMemoriesFromTurn(args: {
  userText: string;
  sessionId?: string | null;
  projectId?: string | null;
  messageId?: string | null;
}): ChatMemoryEntryItem[] {
  const text = args.userText.trim();
  if (text.length < 16 || text.length > 6_000) return [];
  const extracted: ChatMemoryEntryItem[] = [];

  for (const { re, category } of AUTO_MEMORY_PATTERNS) {
    const match = re.exec(text);
    if (!match) continue;
    const candidate = match[0].trim().replace(/\s+/g, " ").slice(0, 260);
    if (candidate.length < 14) continue;
    const saved = upsertMemoryEntry({
      scope: args.projectId ? "project" : "global",
      projectId: args.projectId ?? null,
      category,
      content: candidate,
      sourceSessionId: args.sessionId ?? null,
      sourceMessageId: args.messageId ?? null,
      provenance: "auto_extracted",
      confidence: 76,
    });
    extracted.push(saved);
    if (extracted.length >= 2) break;
  }

  return extracted;
}
