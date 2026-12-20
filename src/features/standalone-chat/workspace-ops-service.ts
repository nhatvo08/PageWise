import { and, desc, eq, inArray, like, or } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { cleanupAttachmentsForDeletedSession } from "@/features/chat/server";
import { stopStandaloneSessionRuns } from "./run-manager";
import { getStandaloneSessionMessages } from "./session-service";
import type { WorkspaceRefItem } from "./types";

// ─── Workspace Refs Search (for @mentions) ──────────────────────────────────

export function searchWorkspaceRefs(query: string): WorkspaceRefItem[] {
  const db = getDb();
  const q = query.trim();
  const pattern = q ? `%${q}%` : null;

  const docs = db
    .select({
      id: schema.documents.id,
      title: schema.documents.title,
      author: schema.documents.author,
      fileType: schema.documents.fileType,
    })
    .from(schema.documents)
    .where(
      pattern
        ? or(
            like(schema.documents.title, pattern),
            like(schema.documents.author, pattern)
          )
        : undefined
    )
    .orderBy(desc(schema.documents.createdAt))
    .limit(6)
    .all();

  const notes = db
    .select({
      id: schema.notes.id,
      title: schema.notes.title,
      content: schema.notes.content,
    })
    .from(schema.notes)
    .where(
      pattern
        ? or(
            like(schema.notes.title, pattern),
            like(schema.notes.content, pattern)
          )
        : undefined
    )
    .orderBy(desc(schema.notes.updatedAt))
    .limit(6)
    .all();

  const courses = db
    .select({
      id: schema.courses.id,
      title: schema.courses.title,
      description: schema.courses.description,
    })
    .from(schema.courses)
    .where(
      pattern
        ? or(
            like(schema.courses.title, pattern),
            like(schema.courses.description, pattern)
          )
        : undefined
    )
    .orderBy(desc(schema.courses.updatedAt))
    .limit(4)
    .all();

  const results: WorkspaceRefItem[] = [
    ...docs.map((d) => ({
      kind: "document" as const,
      id: d.id,
      title: d.title,
      subtitle: d.author || d.fileType.toUpperCase(),
    })),
    ...notes.map((n) => ({
      kind: "note" as const,
      id: n.id,
      title: n.title || "Untitled Note",
      subtitle: n.content.replace(/\s+/g, " ").slice(0, 60),
    })),
    ...courses.map((c) => ({
      kind: "course" as const,
      id: c.id,
      title: c.title,
      subtitle: c.description?.slice(0, 60) || undefined,
    })),
  ];

  return results;
}

// ─── Data Management (Stats, Bulk Export, Bulk Cleanup) ─────────────────────

export interface StandaloneChatStats {
  totalSessions: number;
  pinnedSessions: number;
  totalMessages: number;
  projectCount: number;
  customAssistantCount: number;
}

export function getStandaloneChatStats(): StandaloneChatStats {
  const db = getDb();
  const standaloneSessions = db
    .select({
      id: schema.chatSessions.id,
      isPinned: schema.chatSessions.isPinned,
    })
    .from(schema.chatSessions)
    .where(eq(schema.chatSessions.kind, "standalone"))
    .all();

  const sessionIds = standaloneSessions.map((s) => s.id);
  const totalMessages =
    sessionIds.length > 0
      ? db
          .select({ id: schema.chatMessages.id })
          .from(schema.chatMessages)
          .where(inArray(schema.chatMessages.sessionId, sessionIds))
          .all().length
      : 0;

  const projectCount = db
    .select({ id: schema.chatProjects.id })
    .from(schema.chatProjects)
    .all().length;

  const customAssistantCount = db
    .select({ id: schema.chatAssistants.id })
    .from(schema.chatAssistants)
    .all().length;

  return {
    totalSessions: standaloneSessions.length,
    pinnedSessions: standaloneSessions.filter((s) => s.isPinned === 1).length,
    totalMessages,
    projectCount,
    customAssistantCount,
  };
}

export interface ExportedStandaloneSession {
  id: string;
  title: string;
  isPinned: boolean;
  projectId: string | null;
  assistantId: string | null;
  providerId: string | null;
  customSystemPrompt: string;
  createdAt: number;
  updatedAt: number;
  messages: Array<{
    id: string;
    role: "user" | "assistant";
    content: string;
    createdAt?: number;
  }>;
}

export function exportAllStandaloneSessions(): ExportedStandaloneSession[] {
  const db = getDb();
  const rows = db
    .select()
    .from(schema.chatSessions)
    .where(eq(schema.chatSessions.kind, "standalone"))
    .orderBy(desc(schema.chatSessions.updatedAt))
    .all();

  return rows.map((row) => {
    const msgs = getStandaloneSessionMessages(row.id);
    return {
      id: row.id,
      title: row.title,
      isPinned: row.isPinned === 1,
      projectId: row.projectId ?? null,
      assistantId: row.assistantId ?? null,
      providerId: row.providerId ?? null,
      customSystemPrompt: row.customSystemPrompt,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      messages: msgs.map((m) => ({
        id: m.id,
        role: m.role,
        content: m.content,
      })),
    };
  });
}

export function bulkDeleteStandaloneSessions(
  scope: "unpinned" | "all"
): { deletedCount: number } {
  const db = getDb();
  const condition =
    scope === "unpinned"
      ? and(
          eq(schema.chatSessions.kind, "standalone"),
          eq(schema.chatSessions.isPinned, 0)
        )
      : eq(schema.chatSessions.kind, "standalone");

  const targets = db
    .select({ id: schema.chatSessions.id })
    .from(schema.chatSessions)
    .where(condition)
    .all();

  if (targets.length === 0) {
    return { deletedCount: 0 };
  }

  for (const target of targets) {
    stopStandaloneSessionRuns(target.id);
    cleanupAttachmentsForDeletedSession(target.id);
  }
  db.delete(schema.chatSessions)
    .where(
      inArray(
        schema.chatSessions.id,
        targets.map((t) => t.id)
      )
    )
    .run();

  return { deletedCount: targets.length };
}
