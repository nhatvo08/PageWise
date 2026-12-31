import { and, desc, eq, or } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { createId } from "@/lib/utils";
import type {
  PermissionDecision,
  PermissionRule,
  PermissionRuleScope,
} from "@/core";

function rowToRule(row: typeof schema.chatPermissionRules.$inferSelect): PermissionRule {
  return {
    id: row.id,
    scope: (row.scope as PermissionRuleScope) || "global",
    projectId: row.projectId ?? null,
    sessionId: row.sessionId ?? null,
    toolPattern: row.toolPattern,
    argPattern: row.argPattern || null,
    decision: (row.decision as PermissionDecision) || "allow",
    note: row.note || "",
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function listPermissionRules(filters?: {
  scope?: PermissionRuleScope;
  projectId?: string | null;
  sessionId?: string | null;
}): PermissionRule[] {
  const db = getDb();
  const conditions = [];
  if (filters?.scope) {
    conditions.push(eq(schema.chatPermissionRules.scope, filters.scope));
  }
  if (filters?.projectId) {
    conditions.push(eq(schema.chatPermissionRules.projectId, filters.projectId));
  }
  if (filters?.sessionId) {
    conditions.push(eq(schema.chatPermissionRules.sessionId, filters.sessionId));
  }

  const rows =
    conditions.length > 0
      ? db
          .select()
          .from(schema.chatPermissionRules)
          .where(and(...conditions))
          .orderBy(desc(schema.chatPermissionRules.updatedAt))
          .all()
      : db
          .select()
          .from(schema.chatPermissionRules)
          .orderBy(desc(schema.chatPermissionRules.updatedAt))
          .all();

  return rows.map(rowToRule);
}

/**
 * Resolves all active permission rules applicable to the current turn:
 * global rules + matching project rules + matching session rules.
 */
export function resolveActivePermissionRules(args: {
  projectId?: string | null;
  sessionId?: string | null;
}): PermissionRule[] {
  const db = getDb();
  const clauses = [eq(schema.chatPermissionRules.scope, "global")];
  if (args.projectId) {
    clauses.push(
      and(
        eq(schema.chatPermissionRules.scope, "project"),
        eq(schema.chatPermissionRules.projectId, args.projectId)
      )!
    );
  }
  if (args.sessionId) {
    clauses.push(
      and(
        eq(schema.chatPermissionRules.scope, "session"),
        eq(schema.chatPermissionRules.sessionId, args.sessionId)
      )!
    );
  }
  const rows = db
    .select()
    .from(schema.chatPermissionRules)
    .where(or(...clauses))
    .orderBy(desc(schema.chatPermissionRules.updatedAt))
    .all();
  return rows.map(rowToRule);
}

export function upsertPermissionRule(input: {
  id?: string;
  scope: PermissionRuleScope;
  projectId?: string | null;
  sessionId?: string | null;
  toolPattern: string;
  argPattern?: string | null;
  decision: PermissionDecision;
  note?: string;
}): PermissionRule {
  const db = getDb();
  const now = Date.now();
  const cleanTool = input.toolPattern.trim().slice(0, 120);
  const cleanArg = (input.argPattern ?? "").trim().slice(0, 300);
  const projectId = input.scope === "project" ? input.projectId ?? null : null;
  const sessionId = input.scope === "session" ? input.sessionId ?? null : null;
  const note = (input.note ?? "").trim().slice(0, 300);

  if (input.id) {
    const existing = db
      .select()
      .from(schema.chatPermissionRules)
      .where(eq(schema.chatPermissionRules.id, input.id))
      .get();
    if (existing) {
      db.update(schema.chatPermissionRules)
        .set({
          scope: input.scope,
          projectId,
          sessionId,
          toolPattern: cleanTool,
          argPattern: cleanArg,
          decision: input.decision,
          note,
          updatedAt: now,
        })
        .where(eq(schema.chatPermissionRules.id, input.id))
        .run();
      return rowToRule({
        ...existing,
        scope: input.scope,
        projectId,
        sessionId,
        toolPattern: cleanTool,
        argPattern: cleanArg,
        decision: input.decision,
        note,
        updatedAt: now,
      });
    }
  }

  // Deduplicate identical (scope, projectId, sessionId, toolPattern, argPattern)
  const sameScopeRows = listPermissionRules({
    scope: input.scope,
    ...(projectId ? { projectId } : {}),
    ...(sessionId ? { sessionId } : {}),
  });
  const duplicate = sameScopeRows.find(
    (r) =>
      r.toolPattern.toLowerCase() === cleanTool.toLowerCase() &&
      (r.argPattern ?? "").toLowerCase() === cleanArg.toLowerCase() &&
      (r.projectId ?? null) === projectId &&
      (r.sessionId ?? null) === sessionId
  );

  if (duplicate) {
    db.update(schema.chatPermissionRules)
      .set({ decision: input.decision, note, updatedAt: now })
      .where(eq(schema.chatPermissionRules.id, duplicate.id))
      .run();
    return {
      ...duplicate,
      decision: input.decision,
      note,
      updatedAt: now,
    };
  }

  const id = createId("prm");
  const row = {
    id,
    scope: input.scope,
    projectId,
    sessionId,
    toolPattern: cleanTool,
    argPattern: cleanArg,
    decision: input.decision,
    note,
    createdAt: now,
    updatedAt: now,
  };
  db.insert(schema.chatPermissionRules).values(row).run();
  return rowToRule(row);
}

export function deletePermissionRule(id: string): boolean {
  const db = getDb();
  const existing = db
    .select({ id: schema.chatPermissionRules.id })
    .from(schema.chatPermissionRules)
    .where(eq(schema.chatPermissionRules.id, id))
    .get();
  if (!existing) return false;
  db.delete(schema.chatPermissionRules)
    .where(eq(schema.chatPermissionRules.id, id))
    .run();
  return true;
}
