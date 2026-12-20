import type {
  ChatMessageItem,
  ChatMessagePart,
  ChatStreamEvent,
} from "@/features/chat";
import type { AppSettingsValues } from "@/features/settings";
import type { StandaloneRuntimeOptions } from "../types";

const ACTIVE_SESSION_STORAGE_KEY = "pw_standalone_active_session_v1";

export function defaultRuntimeOptionsFrom(
  settings: Pick<
    AppSettingsValues,
    | "chatDefaultWebSearch"
    | "chatDefaultUrlContext"
    | "chatDefaultCodeExecution"
    | "chatDefaultWorkspaceTools"
    | "chatDefaultReasoningEffort"
  >
): StandaloneRuntimeOptions {
  return {
    webSearch: settings.chatDefaultWebSearch,
    urlContext: settings.chatDefaultUrlContext,
    codeExecution: settings.chatDefaultCodeExecution,
    workspaceTools: settings.chatDefaultWorkspaceTools,
    reasoningEffort: settings.chatDefaultReasoningEffort,
  };
}

export function persistActiveSessionLocation(
  sessionId: string | null,
  syncUrl = true
): void {
  if (typeof window === "undefined") return;
  try {
    if (sessionId) {
      window.localStorage.setItem(ACTIVE_SESSION_STORAGE_KEY, sessionId);
    } else {
      window.localStorage.removeItem(ACTIVE_SESSION_STORAGE_KEY);
    }
  } catch {
    // ignore storage quota / privacy mode errors
  }
  if (!syncUrl) return;
  try {
    const url = new URL(window.location.href);
    if (sessionId) {
      url.searchParams.set("session", sessionId);
    } else {
      url.searchParams.delete("session");
    }
    const nextUrl = `${url.pathname}${url.search}${url.hash}`;
    window.history.replaceState(window.history.state, "", nextUrl);
  } catch {
    // ignore history errors
  }
}

export function readStoredActiveSessionId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const saved = window.localStorage.getItem(ACTIVE_SESSION_STORAGE_KEY);
    return saved && saved.trim() ? saved.trim() : null;
  } catch {
    return null;
  }
}

export function applyStreamEventToMessage(
  msg: ChatMessageItem,
  ev: ChatStreamEvent
): ChatMessageItem {
  if (ev.type === "text-delta") {
    return { ...msg, content: msg.content + ev.text };
  }
  if (ev.type === "reasoning-delta") {
    const parts = [...(msg.parts ?? [])];
    const last = parts[parts.length - 1];
    if (last && last.type === "reasoning") {
      parts[parts.length - 1] = { ...last, text: last.text + ev.text };
    } else {
      parts.push({ type: "reasoning", text: ev.text });
    }
    return { ...msg, parts };
  }
  if (ev.type === "tool-call") {
    if (
      (msg.parts ?? []).some(
        (p) => p.type === "tool-invocation" && p.id === ev.id
      )
    ) {
      return msg;
    }
    const parts: ChatMessagePart[] = [
      ...(msg.parts ?? []),
      {
        type: "tool-invocation",
        id: ev.id,
        toolName: ev.toolName,
        label: ev.label,
        args: ev.args,
        status: "running",
      },
    ];
    return { ...msg, parts };
  }
  if (ev.type === "tool-result") {
    const parts = (msg.parts ?? []).map((p) =>
      p.type === "tool-invocation" && p.id === ev.id
        ? {
            ...p,
            summary: ev.summary,
            status: ev.status,
            durationMs: ev.durationMs,
          }
        : p
    );
    return { ...msg, parts };
  }
  if (ev.type === "code-exec") {
    if (
      (msg.parts ?? []).some(
        (p) => p.type === "code-execution" && p.id === ev.part.id
      )
    ) {
      return msg;
    }
    return { ...msg, parts: [...(msg.parts ?? []), ev.part] };
  }
  if (ev.type === "source") {
    const parts = [...(msg.parts ?? [])];
    const existingIdx = parts.findIndex((p) => p.type === "sources");
    if (existingIdx >= 0 && parts[existingIdx].type === "sources") {
      const existing = parts[existingIdx];
      if (!existing.sources.some((s) => s.url === ev.source.url)) {
        parts[existingIdx] = {
          ...existing,
          sources: [...existing.sources, ev.source],
        };
      }
    } else {
      parts.push({ type: "sources", sources: [ev.source] });
    }
    return { ...msg, parts };
  }
  if (ev.type === "action-card") {
    if (
      (msg.parts ?? []).some(
        (p) => p.type === "action-card" && p.id === ev.part.id
      )
    ) {
      return msg;
    }
    return { ...msg, parts: [...(msg.parts ?? []), ev.part] };
  }
  if (ev.type === "usage" || ev.type === "done") {
    return { ...msg, meta: { ...(msg.meta ?? {}), ...ev.meta } };
  }
  if (ev.type === "meta") {
    return {
      ...msg,
      id: ev.messageId || msg.id,
      meta: {
        ...(msg.meta ?? {}),
        model: ev.model,
        providerName: ev.providerName,
      },
    };
  }
  return msg;
}

export function downloadTextBlob(
  content: string,
  mimeType: string,
  fileName: string
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}
