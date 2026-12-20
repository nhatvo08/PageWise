import { and, asc, desc, eq, inArray, like, or } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { createId, safeJsonParse } from "@/lib/utils";
import { ApiError } from "@/shared/api/route-handler";
import {
  cleanupAttachmentsForDeletedSession,
  resolveActiveMessageChain,
  switchActiveBranch,
  type ChatAttachmentItem,
  type ChatCitation,
  type ChatMessageMeta,
  type ChatMessagePart,
} from "@/features/chat/server";
import type {
  ChatAssistantItem,
  ChatProjectItem,
  StandaloneMessageItem,
  StandaloneRuntimeOptions,
  StandaloneSessionItem,
  WorkspaceRefItem,
} from "./types";
import type {
  CreateAssistantInput,
  CreateProjectInput,
  CreateStandaloneSessionInput,
  UpdateAssistantInput,
  UpdateProjectInput,
  UpdateStandaloneSessionInput,
} from "./schemas";
import {
  DEFAULT_WORKSPACE_TOOL_PERMISSIONS,
  parseChatCustomRules,
  parseChatMemoryItems,
  parseReasoningDefault,
  parseWorkspaceToolPermissions,
  type ChatCustomRule,
  type ChatMemoryItem,
  type ChatReasoningDefault,
  type WorkspaceToolPermissions,
} from "@/features/settings";
import { listBuiltInAssistants, resolveBuiltInAssistant } from "./presets";
import { stopStandaloneSessionRuns } from "./run-manager";

export interface SyncedChatDefaults {
  chatDefaultProviderId: string;
  chatCompareProviderId: string;
  chatDefaultAssistantId: string;
  chatGlobalSystemPrompt: string;
  chatDefaultWebSearch: boolean;
  chatDefaultUrlContext: boolean;
  chatDefaultCodeExecution: boolean;
  chatDefaultWorkspaceTools: boolean;
  chatUseLearnerProfile: boolean;
  chatAutoTitle: boolean;
  chatDefaultReasoningEffort: ChatReasoningDefault;
  chatWorkspaceToolPermissions: WorkspaceToolPermissions;
  chatCustomRules: ChatCustomRule[];
  chatMemoryItems: ChatMemoryItem[];
}

function parseBool(raw: string | undefined, fallback: boolean): boolean {
  if (raw === undefined) return fallback;
  return raw !== "false" && raw !== "0" && raw !== "";
}

export function getSyncedChatDefaults(): SyncedChatDefaults {
  const db = getDb();
  const rows = db.select().from(schema.appSettings).all();
  const map: Record<string, string> = {};
  for (const r of rows) {
    map[r.key] = r.value;
  }
  return {
    chatDefaultProviderId: map.chatDefaultProviderId ?? "",
    chatCompareProviderId: map.chatCompareProviderId ?? "",
    chatDefaultAssistantId: map.chatDefaultAssistantId || "general",
    chatGlobalSystemPrompt: map.chatGlobalSystemPrompt ?? "",
    chatDefaultWebSearch: parseBool(map.chatDefaultWebSearch, false),
    chatDefaultUrlContext: parseBool(map.chatDefaultUrlContext, false),
    chatDefaultCodeExecution: parseBool(map.chatDefaultCodeExecution, false),
    chatDefaultWorkspaceTools: parseBool(map.chatDefaultWorkspaceTools, true),
    chatUseLearnerProfile: parseBool(map.chatUseLearnerProfile, true),
    chatAutoTitle: parseBool(map.chatAutoTitle, true),
    chatDefaultReasoningEffort: parseReasoningDefault(
      map.chatDefaultReasoningEffort
    ),
    chatWorkspaceToolPermissions: map.chatWorkspaceToolPermissions
      ? parseWorkspaceToolPermissions(map.chatWorkspaceToolPermissions)
      : { ...DEFAULT_WORKSPACE_TOOL_PERMISSIONS },
    chatCustomRules: parseChatCustomRules(map.chatCustomRules),
    chatMemoryItems: parseChatMemoryItems(map.chatMemoryItems),
  };
}

function serializeSessionRow(
  s: typeof schema.chatSessions.$inferSelect,
  docTitleMap?: Map<string, string>
): StandaloneSessionItem {
  return {
    id: s.id,
    kind: s.kind === "standalone" ? "standalone" : "document",
    documentId: s.documentId ?? null,
    documentTitle: s.documentId ? (docTitleMap?.get(s.documentId) ?? null) : null,
    projectId: s.projectId ?? null,
    assistantId: s.assistantId ?? null,
    providerId: s.providerId ?? null,
    isPinned: s.isPinned === 1,
    title: s.title,
    mode: s.mode,
    customSystemPrompt: s.customSystemPrompt,
    settings: safeJsonParse<StandaloneRuntimeOptions>(s.settingsJson, {}),
    createdAt: s.createdAt,
    updatedAt: s.updatedAt,
  };
}

export function listStandaloneSessions(opts: {
  scope?: "standalone" | "document" | "all";
  projectId?: string | null;
  search?: string;
}): StandaloneSessionItem[] {
  const db = getDb();
  const scope = opts.scope ?? "standalone";
  const conditions = [];

  if (scope === "standalone") {
    conditions.push(eq(schema.chatSessions.kind, "standalone"));
  } else if (scope === "document") {
    conditions.push(eq(schema.chatSessions.kind, "document"));
  }

  if (opts.projectId) {
    conditions.push(eq(schema.chatSessions.projectId, opts.projectId));
  }

  const trimmedSearch = opts.search?.trim();
  if (trimmedSearch) {
    const pattern = `%${trimmedSearch}%`;
    const msgMatches = db
      .select({ sessionId: schema.chatMessages.sessionId })
      .from(schema.chatMessages)
      .where(like(schema.chatMessages.content, pattern))
      .limit(200)
      .all();
    const matchedSessionIds = Array.from(
      new Set(msgMatches.map((m) => m.sessionId))
    );
    if (matchedSessionIds.length > 0) {
      conditions.push(
        or(
          like(schema.chatSessions.title, pattern),
          inArray(schema.chatSessions.id, matchedSessionIds)
        )
      );
    } else {
      conditions.push(like(schema.chatSessions.title, pattern));
    }
  }

  const rows = db
    .select()
    .from(schema.chatSessions)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(schema.chatSessions.isPinned), desc(schema.chatSessions.updatedAt))
    .limit(150)
    .all();

  const docIds = Array.from(
    new Set(rows.map((r) => r.documentId).filter((id): id is string => Boolean(id)))
  );
  const docTitleMap = new Map<string, string>();
  if (docIds.length > 0) {
    const docs = db
      .select({ id: schema.documents.id, title: schema.documents.title })
      .from(schema.documents)
      .where(inArray(schema.documents.id, docIds))
      .all();
    for (const d of docs) {
      docTitleMap.set(d.id, d.title);
    }
  }

  return rows.map((r) => serializeSessionRow(r, docTitleMap));
}

function hydrateMessageRow(
  m: typeof schema.chatMessages.$inferSelect & { siblingIds?: string[] }
): StandaloneMessageItem {
  return {
    id: m.id,
    role: m.role as "user" | "assistant",
    content: m.content,
    contextSnippet: m.contextSnippet,
    imageDataUrl: m.imageDataUrl,
    citations: safeJsonParse<ChatCitation[]>(m.citationsJson, []),
    parts: safeJsonParse<ChatMessagePart[]>(m.partsJson, []),
    meta: safeJsonParse<ChatMessageMeta>(m.metaJson, {}),
    attachments: safeJsonParse<ChatAttachmentItem[]>(m.attachmentsJson, []),
    parentMessageId: m.parentMessageId,
    branchIndex: m.branchIndex,
    siblingIds: m.siblingIds ?? [m.id],
  };
}

export function getStandaloneSessionById(
  sessionId: string
): StandaloneSessionItem | null {
  const db = getDb();
  const row = db
    .select()
    .from(schema.chatSessions)
    .where(eq(schema.chatSessions.id, sessionId))
    .get();
  if (!row) return null;
  const serialized = serializeSessionRow(row);
  if (row.documentId) {
    const doc = db
      .select({ title: schema.documents.title })
      .from(schema.documents)
      .where(eq(schema.documents.id, row.documentId))
      .get();
    if (doc) serialized.documentTitle = doc.title;
  }
  return serialized;
}

export function getStandaloneSessionMessages(
  sessionId: string
): StandaloneMessageItem[] {
  const db = getDb();
  const rawMsgs = db
    .select()
    .from(schema.chatMessages)
    .where(eq(schema.chatMessages.sessionId, sessionId))
    .orderBy(asc(schema.chatMessages.createdAt))
    .all();

  const activeChain = resolveActiveMessageChain(rawMsgs);
  const byParent = new Map<string, typeof rawMsgs>();
  for (const r of rawMsgs) {
    if (r.parentMessageId) {
      const list = byParent.get(r.parentMessageId) ?? [];
      list.push(r);
      byParent.set(r.parentMessageId, list);
    }
  }

  return activeChain.map((row) => {
    const item = hydrateMessageRow(row);
    const compareGroupId = item.meta?.compareGroupId;
    if (item.role === "assistant" && compareGroupId && row.parentMessageId) {
      const siblings = (byParent.get(row.parentMessageId) ?? [])
        .map((s) => hydrateMessageRow(s))
        .filter((s) => s.meta?.compareGroupId === compareGroupId)
        .sort((a, b) => (a.branchIndex ?? 0) - (b.branchIndex ?? 0));
      if (siblings.length >= 2) {
        item.compareSiblings = siblings;
      }
    }
    return item;
  });
}

export function createStandaloneSession(
  input: CreateStandaloneSessionInput
): StandaloneSessionItem {
  const db = getDb();
  const defaults = getSyncedChatDefaults();
  const now = Date.now();
  const id = createId("chat");

  const assistantId = input.assistantId ?? defaults.chatDefaultAssistantId ?? "general";
  const builtIn = resolveBuiltInAssistant(assistantId, input.locale);
  const dbAssistant = !builtIn && assistantId
    ? db
        .select()
        .from(schema.chatAssistants)
        .where(eq(schema.chatAssistants.id, assistantId))
        .get()
    : null;
  const assistantRuntime = builtIn
    ? builtIn.defaultRuntime
    : dbAssistant
      ? safeJsonParse<StandaloneRuntimeOptions>(dbAssistant.defaultRuntimeJson, {})
      : {};

  let projectProviderId: string | null = null;
  if (input.projectId) {
    const proj = db
      .select({ id: schema.chatProjects.id, defaultProviderId: schema.chatProjects.defaultProviderId })
      .from(schema.chatProjects)
      .where(eq(schema.chatProjects.id, input.projectId))
      .get();
    if (!proj) throw new ApiError(404, "Project not found");
    projectProviderId = proj.defaultProviderId ?? null;
  }

  const mergedSettings: StandaloneRuntimeOptions = {
    webSearch: defaults.chatDefaultWebSearch,
    urlContext: defaults.chatDefaultUrlContext,
    codeExecution: defaults.chatDefaultCodeExecution,
    workspaceTools: defaults.chatDefaultWorkspaceTools,
    reasoningEffort: defaults.chatDefaultReasoningEffort,
    ...assistantRuntime,
    ...(input.settings ?? {}),
  };

  const resolvedProviderId =
    input.providerId ??
    projectProviderId ??
    dbAssistant?.defaultProviderId ??
    (defaults.chatDefaultProviderId || null);

  const defaultTitle =
    input.locale === "en" ? "New chat" : "Cuộc trò chuyện mới";

  const row: typeof schema.chatSessions.$inferInsert = {
    id,
    documentId: null,
    kind: "standalone",
    projectId: input.projectId ?? null,
    assistantId,
    providerId: resolvedProviderId,
    isPinned: 0,
    title: input.title?.trim() || defaultTitle,
    mode: "general",
    customSystemPrompt: input.customSystemPrompt ?? "",
    settingsJson: JSON.stringify(mergedSettings),
    rollingSummary: "",
    summaryThroughMessageId: null,
    createdAt: now,
    updatedAt: now,
  };

  db.insert(schema.chatSessions).values(row).run();
  const saved = db
    .select()
    .from(schema.chatSessions)
    .where(eq(schema.chatSessions.id, id))
    .get()!;
  return serializeSessionRow(saved);
}

export function updateStandaloneSession(
  input: UpdateStandaloneSessionInput
): { session: StandaloneSessionItem; messages?: StandaloneMessageItem[] } {
  const db = getDb();
  const existing = db
    .select()
    .from(schema.chatSessions)
    .where(eq(schema.chatSessions.id, input.sessionId))
    .get();
  if (!existing) {
    throw new ApiError(404, "Chat session not found");
  }

  if (input.activeBranchMessageId) {
    switchActiveBranch(input.sessionId, input.activeBranchMessageId);
    const messages = getStandaloneSessionMessages(input.sessionId);
    return { session: serializeSessionRow(existing), messages };
  }

  const patch: Partial<typeof schema.chatSessions.$inferInsert> = {
    updatedAt: Date.now(),
  };
  if (input.title !== undefined) patch.title = input.title;
  if (input.projectId !== undefined) patch.projectId = input.projectId;
  if (input.assistantId !== undefined) patch.assistantId = input.assistantId;
  if (input.providerId !== undefined) patch.providerId = input.providerId;
  if (input.isPinned !== undefined) patch.isPinned = input.isPinned ? 1 : 0;
  if (input.customSystemPrompt !== undefined) {
    patch.customSystemPrompt = input.customSystemPrompt;
  }
  if (input.settings !== undefined) {
    const prev = safeJsonParse<StandaloneRuntimeOptions>(existing.settingsJson, {});
    patch.settingsJson = JSON.stringify({ ...prev, ...input.settings });
  }

  db.update(schema.chatSessions)
    .set(patch)
    .where(eq(schema.chatSessions.id, input.sessionId))
    .run();

  const updated = db
    .select()
    .from(schema.chatSessions)
    .where(eq(schema.chatSessions.id, input.sessionId))
    .get()!;
  return { session: serializeSessionRow(updated) };
}

export function deleteStandaloneSession(sessionId: string): void {
  const db = getDb();
  const existing = db
    .select({ id: schema.chatSessions.id })
    .from(schema.chatSessions)
    .where(eq(schema.chatSessions.id, sessionId))
    .get();
  if (!existing) throw new ApiError(404, "Chat session not found");
  // Stop any background generation before rows are cascaded away. Otherwise
  // the run would later fail on the message FK and linger in running lists.
  stopStandaloneSessionRuns(sessionId);
  cleanupAttachmentsForDeletedSession(sessionId);
  db.delete(schema.chatSessions).where(eq(schema.chatSessions.id, sessionId)).run();
}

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
