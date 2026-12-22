import type { ChatAttachmentItem } from "@/features/chat";
import type {
  ChatAssistantItem,
  ChatProjectItem,
  StandaloneActiveRunSummary,
  StandaloneMessageItem,
  StandaloneRuntimeOptions,
  StandaloneSessionItem,
  WorkspaceRefItem,
} from "./types";

async function parseErr(res: Response, fallback: string): Promise<string> {
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  return data.error || fallback;
}

export class StandaloneChatApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "StandaloneChatApiError";
    this.status = status;
  }
}

export async function fetchStandaloneSessionsWithStatusApi(opts?: {
  signal?: AbortSignal;
  scope?: "standalone" | "document" | "all";
  projectId?: string | null;
  search?: string;
}): Promise<{
  sessions: StandaloneSessionItem[];
  runningSessionIds: string[];
}> {
  const params = new URLSearchParams();
  if (opts?.scope) params.set("scope", opts.scope);
  if (opts?.projectId) params.set("projectId", opts.projectId);
  if (opts?.search?.trim()) params.set("search", opts.search.trim());
  const res = await fetch(`/api/chat/sessions?${params.toString()}`, { signal: opts?.signal });
  if (!res.ok) throw new Error(await parseErr(res, "Failed to load sessions"));
  const data = (await res.json()) as {
    sessions?: StandaloneSessionItem[];
    runningSessionIds?: string[];
  };
  return {
    sessions: data.sessions ?? [],
    runningSessionIds: data.runningSessionIds ?? [],
  };
}

export async function fetchStandaloneSessionsApi(opts?: {
  scope?: "standalone" | "document" | "all";
  projectId?: string | null;
  search?: string;
}): Promise<StandaloneSessionItem[]> {
  const { sessions } = await fetchStandaloneSessionsWithStatusApi(opts);
  return sessions;
}

export async function fetchSessionDetailApi(sessionId: string): Promise<{
  session: StandaloneSessionItem | null;
  messages: StandaloneMessageItem[];
  activeRuns: StandaloneActiveRunSummary[];
}> {
  const res = await fetch(
    `/api/chat/sessions?sessionId=${encodeURIComponent(sessionId)}`
  );
  if (!res.ok) {
    throw new StandaloneChatApiError(
      await parseErr(res, "Failed to load messages"),
      res.status
    );
  }
  const data = (await res.json()) as {
    session?: StandaloneSessionItem | null;
    messages?: StandaloneMessageItem[];
    activeRuns?: StandaloneActiveRunSummary[];
  };
  return {
    session: data.session ?? null,
    messages: data.messages ?? [],
    activeRuns: data.activeRuns ?? [],
  };
}

export async function fetchSessionMessagesApi(
  sessionId: string
): Promise<StandaloneMessageItem[]> {
  const { messages } = await fetchSessionDetailApi(sessionId);
  return messages;
}

export async function fetchRunningSessionIdsApi(): Promise<string[]> {
  const res = await fetch("/api/chat/stream");
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  if (!Array.isArray(data.runningSessionIds)) throw new Error("Invalid chat run status");
  return data.runningSessionIds;
}

export async function stopStandaloneSessionApi(
  sessionId: string
): Promise<{ stoppedCount: number }> {
  const res = await fetch(
    `/api/chat/stream?sessionId=${encodeURIComponent(sessionId)}`,
    { method: "DELETE" }
  );
  if (!res.ok) {
    throw new Error(await parseErr(res, "Failed to stop generation"));
  }
  return res.json();
}

export async function createStandaloneSessionApi(payload: {
  title?: string;
  projectId?: string | null;
  assistantId?: string | null;
  providerId?: string | null;
  customSystemPrompt?: string;
  settings?: StandaloneRuntimeOptions;
  locale?: "vi" | "en";
}): Promise<StandaloneSessionItem> {
  const res = await fetch("/api/chat/sessions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await parseErr(res, "Failed to create session"));
  const data = (await res.json()) as { session: StandaloneSessionItem };
  return data.session;
}

export async function patchStandaloneSessionApi(payload: {
  sessionId: string;
  title?: string;
  projectId?: string | null;
  assistantId?: string | null;
  providerId?: string | null;
  isPinned?: boolean;
  customSystemPrompt?: string;
  settings?: StandaloneRuntimeOptions;
  activeBranchMessageId?: string;
}, keepalive = false): Promise<{
  session: StandaloneSessionItem;
  messages?: StandaloneMessageItem[];
}> {
  const body = JSON.stringify(payload);
  const res = await fetch("/api/chat/sessions", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    keepalive: keepalive && new Blob([body]).size < 60 * 1024,
    body,
  });
  if (!res.ok) throw new Error(await parseErr(res, "Failed to update session"));
  return res.json();
}

export async function deleteStandaloneSessionApi(
  sessionId: string
): Promise<void> {
  const res = await fetch(
    `/api/chat/sessions?sessionId=${encodeURIComponent(sessionId)}`,
    { method: "DELETE" }
  );
  if (!res.ok) throw new Error(await parseErr(res, "Failed to delete session"));
}

export async function prepareCompareTurnApi(payload: {
  sessionId: string;
  message: string;
  attachments?: ChatAttachmentItem[];
  imageDataUrl?: string;
  locale: "vi" | "en";
}): Promise<{
  userMessageId: string;
  compareGroupId: string;
  sessionTitle: string;
}> {
  const res = await fetch("/api/chat/compare/prepare", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(await parseErr(res, "Failed to prepare compare turn"));
  }
  return res.json();
}

export async function uploadChatAttachmentApi(
  file: File
): Promise<ChatAttachmentItem> {
  const fd = new FormData();
  fd.append("file", file);
  const res = await fetch("/api/ai/chat/attachments", {
    method: "POST",
    body: fd,
  });
  if (!res.ok) throw new Error(await parseErr(res, "Failed to upload file"));
  const data = (await res.json()) as { attachment: ChatAttachmentItem };
  return data.attachment;
}

export async function fetchProjectsApi(): Promise<ChatProjectItem[]> {
  const res = await fetch("/api/chat/projects");
  if (!res.ok) throw new Error(await parseErr(res, "Failed to load projects"));
  const data = (await res.json()) as { projects?: ChatProjectItem[] };
  return data.projects ?? [];
}

export async function saveProjectApi(
  payload: Partial<ChatProjectItem> & { name: string }
): Promise<ChatProjectItem> {
  const isEdit = Boolean(payload.id);
  const res = await fetch("/api/chat/projects", {
    method: isEdit ? "PATCH" : "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await parseErr(res, "Failed to save project"));
  const data = (await res.json()) as { project: ChatProjectItem };
  return data.project;
}

export async function deleteProjectApi(id: string): Promise<void> {
  const res = await fetch(`/api/chat/projects?id=${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
  if (!res.ok) throw new Error(await parseErr(res, "Failed to delete project"));
}

export async function fetchAssistantsApi(
  locale: "vi" | "en"
): Promise<ChatAssistantItem[]> {
  const res = await fetch(`/api/chat/assistants?locale=${locale}`);
  if (!res.ok) throw new Error(await parseErr(res, "Failed to load assistants"));
  const data = (await res.json()) as { assistants?: ChatAssistantItem[] };
  return data.assistants ?? [];
}

export async function saveAssistantApi(
  payload: Partial<ChatAssistantItem> & { name: string }
): Promise<ChatAssistantItem> {
  const isEdit = Boolean(payload.id);
  const res = await fetch("/api/chat/assistants", {
    method: isEdit ? "PATCH" : "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await parseErr(res, "Failed to save assistant"));
  const data = (await res.json()) as { assistant: ChatAssistantItem };
  return data.assistant;
}

export async function deleteAssistantApi(id: string): Promise<void> {
  const res = await fetch(`/api/chat/assistants?id=${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
  if (!res.ok) throw new Error(await parseErr(res, "Failed to delete assistant"));
}

export async function searchWorkspaceRefsApi(
  query: string
): Promise<WorkspaceRefItem[]> {
  const res = await fetch(
    `/api/chat/workspace-refs?q=${encodeURIComponent(query)}`
  );
  if (!res.ok) return [];
  const data = (await res.json()) as { refs?: WorkspaceRefItem[] };
  return data.refs ?? [];
}

export async function saveMessageToNoteVaultApi(payload: {
  title: string;
  content: string;
  tags?: string[];
}): Promise<boolean> {
  const res = await fetch("/api/notes", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      documentId: null,
      title: payload.title,
      content: payload.content,
      unitIndex: null,
      category: "key_idea",
      sourceType: "ai_chat",
      tags: payload.tags ?? ["ai-chat"],
    }),
  });
  return res.ok;
}

export interface StandaloneChatDataResponse {
  stats: {
    totalSessions: number;
    pinnedSessions: number;
    totalMessages: number;
    projectCount: number;
    customAssistantCount: number;
  };
  exportedAt?: number;
  sessions?: Array<{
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
    }>;
  }>;
}

export async function fetchStandaloneChatDataApi(
  includeMessages = false
): Promise<StandaloneChatDataResponse> {
  const url = includeMessages
    ? "/api/chat/data?includeMessages=1"
    : "/api/chat/data";
  const res = await fetch(url);
  if (!res.ok) throw new Error(await parseErr(res, "Failed to load chat data"));
  return res.json();
}

export async function bulkDeleteStandaloneSessionsApi(
  scope: "unpinned" | "all"
): Promise<{ deletedCount: number }> {
  const res = await fetch(`/api/chat/data?scope=${encodeURIComponent(scope)}`, {
    method: "DELETE",
  });
  if (!res.ok) throw new Error(await parseErr(res, "Failed to delete chats"));
  return res.json();
}
