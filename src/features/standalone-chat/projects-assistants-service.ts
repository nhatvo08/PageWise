import { asc, desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { createId, safeJsonParse } from "@/lib/utils";
import { ApiError } from "@/shared/api/route-handler";
import type {
  ChatAssistantItem,
  ChatProjectItem,
  StandaloneRuntimeOptions,
  WorkspaceRefItem,
} from "./types";
import type {
  CreateAssistantInput,
  CreateProjectInput,
  UpdateAssistantInput,
  UpdateProjectInput,
} from "./schemas";
import { listBuiltInAssistants, resolveBuiltInAssistant } from "./presets";

// ─── Projects CRUD ──────────────────────────────────────────────────────────

function serializeProjectRow(
  r: typeof schema.chatProjects.$inferSelect,
  countMap?: Map<string, number>
): ChatProjectItem {
  return {
    id: r.id,
    name: r.name,
    description: r.description,
    icon: r.icon,
    color: r.color,
    systemPrompt: r.systemPrompt,
    pinnedRefs: safeJsonParse<WorkspaceRefItem[]>(r.pinnedRefsJson, []),
    defaultProviderId: r.defaultProviderId ?? null,
    sessionCount: countMap?.get(r.id) ?? 0,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  };
}

export function listChatProjects(): ChatProjectItem[] {
  const db = getDb();
  const rows = db
    .select()
    .from(schema.chatProjects)
    .orderBy(desc(schema.chatProjects.updatedAt))
    .all();

  const sessions = db
    .select({ projectId: schema.chatSessions.projectId })
    .from(schema.chatSessions)
    .where(eq(schema.chatSessions.kind, "standalone"))
    .all();
  const countMap = new Map<string, number>();
  for (const s of sessions) {
    if (s.projectId) {
      countMap.set(s.projectId, (countMap.get(s.projectId) ?? 0) + 1);
    }
  }
  return rows.map((r) => serializeProjectRow(r, countMap));
}

export function createChatProject(input: CreateProjectInput): ChatProjectItem {
  const db = getDb();
  const now = Date.now();
  const id = createId("proj");
  db.insert(schema.chatProjects)
    .values({
      id,
      name: input.name,
      description: input.description,
      icon: input.icon,
      color: input.color,
      systemPrompt: input.systemPrompt,
      pinnedRefsJson: JSON.stringify(input.pinnedRefs ?? []),
      defaultProviderId: input.defaultProviderId ?? null,
      createdAt: now,
      updatedAt: now,
    })
    .run();
  const saved = db
    .select()
    .from(schema.chatProjects)
    .where(eq(schema.chatProjects.id, id))
    .get()!;
  return serializeProjectRow(saved);
}

export function updateChatProject(input: UpdateProjectInput): ChatProjectItem {
  const db = getDb();
  const existing = db
    .select()
    .from(schema.chatProjects)
    .where(eq(schema.chatProjects.id, input.id))
    .get();
  if (!existing) throw new ApiError(404, "Project not found");

  const patch: Partial<typeof schema.chatProjects.$inferInsert> = {
    updatedAt: Date.now(),
  };
  if (input.name !== undefined) patch.name = input.name;
  if (input.description !== undefined) patch.description = input.description;
  if (input.icon !== undefined) patch.icon = input.icon;
  if (input.color !== undefined) patch.color = input.color;
  if (input.systemPrompt !== undefined) patch.systemPrompt = input.systemPrompt;
  if (input.pinnedRefs !== undefined) {
    patch.pinnedRefsJson = JSON.stringify(input.pinnedRefs);
  }
  if (input.defaultProviderId !== undefined) {
    patch.defaultProviderId = input.defaultProviderId;
  }

  db.update(schema.chatProjects)
    .set(patch)
    .where(eq(schema.chatProjects.id, input.id))
    .run();
  const updated = db
    .select()
    .from(schema.chatProjects)
    .where(eq(schema.chatProjects.id, input.id))
    .get()!;
  return serializeProjectRow(updated);
}

export function deleteChatProject(id: string): void {
  const db = getDb();
  const existing = db
    .select({ id: schema.chatProjects.id })
    .from(schema.chatProjects)
    .where(eq(schema.chatProjects.id, id))
    .get();
  if (!existing) throw new ApiError(404, "Project not found");
  db.delete(schema.chatProjects).where(eq(schema.chatProjects.id, id)).run();
}

// ─── Assistants CRUD ────────────────────────────────────────────────────────

function serializeAssistantRow(
  r: typeof schema.chatAssistants.$inferSelect
): ChatAssistantItem {
  return {
    id: r.id,
    name: r.name,
    description: r.description,
    icon: r.icon,
    systemPrompt: r.systemPrompt,
    defaultProviderId: r.defaultProviderId ?? null,
    defaultRuntime: safeJsonParse<StandaloneRuntimeOptions>(
      r.defaultRuntimeJson,
      {}
    ),
    starterPrompts: safeJsonParse<string[]>(r.starterPromptsJson, []),
    isBuiltIn: false,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  };
}

export function listChatAssistants(locale: "vi" | "en"): ChatAssistantItem[] {
  const db = getDb();
  const custom = db
    .select()
    .from(schema.chatAssistants)
    .orderBy(desc(schema.chatAssistants.updatedAt))
    .all()
    .map(serializeAssistantRow);
  return [...listBuiltInAssistants(locale), ...custom];
}

export function createChatAssistant(
  input: CreateAssistantInput
): ChatAssistantItem {
  const db = getDb();
  const now = Date.now();
  const id = createId("asst");
  db.insert(schema.chatAssistants)
    .values({
      id,
      name: input.name,
      description: input.description,
      icon: input.icon,
      systemPrompt: input.systemPrompt,
      defaultProviderId: input.defaultProviderId ?? null,
      defaultRuntimeJson: JSON.stringify(input.defaultRuntime ?? {}),
      starterPromptsJson: JSON.stringify(input.starterPrompts ?? []),
      createdAt: now,
      updatedAt: now,
    })
    .run();
  const saved = db
    .select()
    .from(schema.chatAssistants)
    .where(eq(schema.chatAssistants.id, id))
    .get()!;
  return serializeAssistantRow(saved);
}

export function updateChatAssistant(
  input: UpdateAssistantInput
): ChatAssistantItem {
  const db = getDb();
  const existing = db
    .select()
    .from(schema.chatAssistants)
    .where(eq(schema.chatAssistants.id, input.id))
    .get();
  if (!existing) throw new ApiError(404, "Assistant not found");

  const patch: Partial<typeof schema.chatAssistants.$inferInsert> = {
    updatedAt: Date.now(),
  };
  if (input.name !== undefined) patch.name = input.name;
  if (input.description !== undefined) patch.description = input.description;
  if (input.icon !== undefined) patch.icon = input.icon;
  if (input.systemPrompt !== undefined) patch.systemPrompt = input.systemPrompt;
  if (input.defaultProviderId !== undefined) {
    patch.defaultProviderId = input.defaultProviderId;
  }
  if (input.defaultRuntime !== undefined) {
    patch.defaultRuntimeJson = JSON.stringify(input.defaultRuntime);
  }
  if (input.starterPrompts !== undefined) {
    patch.starterPromptsJson = JSON.stringify(input.starterPrompts);
  }

  db.update(schema.chatAssistants)
    .set(patch)
    .where(eq(schema.chatAssistants.id, input.id))
    .run();
  const updated = db
    .select()
    .from(schema.chatAssistants)
    .where(eq(schema.chatAssistants.id, input.id))
    .get()!;
  return serializeAssistantRow(updated);
}

export function deleteChatAssistant(id: string): void {
  const db = getDb();
  const existing = db
    .select({ id: schema.chatAssistants.id })
    .from(schema.chatAssistants)
    .where(eq(schema.chatAssistants.id, id))
    .get();
  if (!existing) throw new ApiError(404, "Assistant not found");
  db.update(schema.chatSessions)
    .set({ assistantId: "general", updatedAt: Date.now() })
    .where(eq(schema.chatSessions.assistantId, id))
    .run();
  db.delete(schema.chatAssistants).where(eq(schema.chatAssistants.id, id)).run();
}
