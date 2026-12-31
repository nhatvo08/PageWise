import { and, asc, eq, or } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { createId } from "@/lib/utils";
import type { ChatInstructionRuleItem, InstructionRuleScope } from "@/core";

const SCOPE_ORDER: Record<InstructionRuleScope, number> = {
  global: 1,
  project: 2,
  session: 3,
};

function rowToItem(
  row: typeof schema.chatInstructionRules.$inferSelect
): ChatInstructionRuleItem {
  return {
    id: row.id,
    scope: (row.scope as InstructionRuleScope) || "global",
    projectId: row.projectId ?? null,
    sessionId: row.sessionId ?? null,
    title: row.title,
    contentMarkdown: row.contentMarkdown,
    enabled: row.enabled === 1,
    priority: row.priority,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function listInstructionRules(filters?: {
  scope?: InstructionRuleScope;
  projectId?: string | null;
  sessionId?: string | null;
}): ChatInstructionRuleItem[] {
  const db = getDb();
  const clauses = [];
  if (filters?.scope) clauses.push(eq(schema.chatInstructionRules.scope, filters.scope));
  if (filters?.projectId) clauses.push(eq(schema.chatInstructionRules.projectId, filters.projectId));
  if (filters?.sessionId) clauses.push(eq(schema.chatInstructionRules.sessionId, filters.sessionId));

  const rows =
    clauses.length > 0
      ? db
          .select()
          .from(schema.chatInstructionRules)
          .where(and(...clauses))
          .orderBy(asc(schema.chatInstructionRules.priority), asc(schema.chatInstructionRules.createdAt))
          .all()
      : db
          .select()
          .from(schema.chatInstructionRules)
          .orderBy(asc(schema.chatInstructionRules.priority), asc(schema.chatInstructionRules.createdAt))
          .all();

  return rows.map(rowToItem);
}

/**
 * Resolves all enabled hierarchical rules in deterministic order:
 * Global -> Project -> Session (then priority ascending).
 */
export function resolveHierarchicalRules(args: {
  projectId?: string | null;
  sessionId?: string | null;
}): ChatInstructionRuleItem[] {
  const db = getDb();
  const scopeClauses = [eq(schema.chatInstructionRules.scope, "global")];
  if (args.projectId) {
    scopeClauses.push(
      and(
        eq(schema.chatInstructionRules.scope, "project"),
        eq(schema.chatInstructionRules.projectId, args.projectId)
      )!
    );
  }
  if (args.sessionId) {
    scopeClauses.push(
      and(
        eq(schema.chatInstructionRules.scope, "session"),
        eq(schema.chatInstructionRules.sessionId, args.sessionId)
      )!
    );
  }

  const rows = db
    .select()
    .from(schema.chatInstructionRules)
    .where(and(eq(schema.chatInstructionRules.enabled, 1), or(...scopeClauses)))
    .all();

  return rows
    .map(rowToItem)
    .filter((r) => r.contentMarkdown.trim().length > 0)
    .sort((a, b) => {
      const s = SCOPE_ORDER[a.scope] - SCOPE_ORDER[b.scope];
      if (s !== 0) return s;
      return a.priority - b.priority || a.createdAt - b.createdAt;
    });
}

export function upsertInstructionRule(input: {
  id?: string;
  scope: InstructionRuleScope;
  projectId?: string | null;
  sessionId?: string | null;
  title: string;
  contentMarkdown: string;
  enabled?: boolean;
  priority?: number;
}): ChatInstructionRuleItem {
  const db = getDb();
  const now = Date.now();
  const title = input.title.trim().slice(0, 140);
  const contentMarkdown = input.contentMarkdown.trim().slice(0, 8_000);
  const projectId = input.scope === "project" ? input.projectId ?? null : null;
  const sessionId = input.scope === "session" ? input.sessionId ?? null : null;
  const enabled = input.enabled === false ? 0 : 1;
  const priority =
    typeof input.priority === "number" && Number.isFinite(input.priority)
      ? Math.max(0, Math.min(1000, Math.round(input.priority)))
      : 100;

  if (input.id) {
    const existing = db
      .select()
      .from(schema.chatInstructionRules)
      .where(eq(schema.chatInstructionRules.id, input.id))
      .get();
    if (existing) {
      db.update(schema.chatInstructionRules)
        .set({
          scope: input.scope,
          projectId,
          sessionId,
          title,
          contentMarkdown,
          enabled,
          priority,
          updatedAt: now,
        })
        .where(eq(schema.chatInstructionRules.id, input.id))
        .run();
      return rowToItem({
        ...existing,
        scope: input.scope,
        projectId,
        sessionId,
        title,
        contentMarkdown,
        enabled,
        priority,
        updatedAt: now,
      });
    }
  }

  const row = {
    id: createId("rule"),
    scope: input.scope,
    projectId,
    sessionId,
    title,
    contentMarkdown,
    enabled,
    priority,
    createdAt: now,
    updatedAt: now,
  };
  db.insert(schema.chatInstructionRules).values(row).run();
  return rowToItem(row);
}

export function deleteInstructionRule(id: string): boolean {
  const db = getDb();
  const existing = db
    .select({ id: schema.chatInstructionRules.id })
    .from(schema.chatInstructionRules)
    .where(eq(schema.chatInstructionRules.id, id))
    .get();
  if (!existing) return false;
  db.delete(schema.chatInstructionRules)
    .where(eq(schema.chatInstructionRules.id, id))
    .run();
  return true;
}

export function formatHierarchicalRulesBlock(
  rules: readonly ChatInstructionRuleItem[],
  locale: "vi" | "en",
  filterScope?: "static" | "session"
): string {
  const filtered = rules.filter((r) => {
    if (!r.enabled || !r.contentMarkdown.trim()) return false;
    if (filterScope === "static") return r.scope === "global" || r.scope === "project";
    if (filterScope === "session") return r.scope === "session";
    return true;
  });
  if (filtered.length === 0) return "";

  const lines = filtered.map(
    (r) => `- [${r.scope.toUpperCase()} · ${r.title}]: ${r.contentMarkdown.trim()}`
  );
  const header =
    locale === "vi"
      ? filterScope === "session"
        ? "QUY TẮC RIÊNG CỦA PHIÊN (SESSION RULES):"
        : "QUY TẮC PHÂN TẦNG (GLOBAL → PROJECT RULES):"
      : filterScope === "session"
        ? "SESSION-SCOPED RULES:"
        : "HIERARCHICAL INSTRUCTION RULES (GLOBAL → PROJECT):";
  return `${header}\n${lines.join("\n")}`;
}
