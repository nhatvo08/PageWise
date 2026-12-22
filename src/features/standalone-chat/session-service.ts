import { and, asc, desc, eq, inArray, like, or } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { createId, safeJsonParse } from "@/lib/utils";
import { ApiError } from "@/shared/api/route-handler";
import {
  cleanupAttachmentsForDeletedSession,
  cleanupWorkspaceFilesForDeletedSession,
  resolveActiveMessageChain,
  switchActiveBranch,
  type ChatAttachmentItem,
  type ChatCitation,
  type ChatMessageMeta,
  type ChatMessagePart,
} from "@/features/chat/server";
import type {
  StandaloneMessageItem,
  StandaloneRuntimeOptions,
  StandaloneSessionItem,
} from "./types";
import type {
  CreateStandaloneSessionInput,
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
import { resolveBuiltInAssistant } from "./presets";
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
  cleanupWorkspaceFilesForDeletedSession(sessionId);
  db.delete(schema.chatSessions).where(eq(schema.chatSessions.id, sessionId)).run();
}

export {
  listChatProjects,
  createChatProject,
  updateChatProject,
  deleteChatProject,
  listChatAssistants,
  createChatAssistant,
  updateChatAssistant,
  deleteChatAssistant,
} from "./projects-assistants-service";

export {
  searchWorkspaceRefs,
  getStandaloneChatStats,
  exportAllStandaloneSessions,
  bulkDeleteStandaloneSessions,
  type StandaloneChatStats,
  type ExportedStandaloneSession,
} from "./workspace-ops-service";
