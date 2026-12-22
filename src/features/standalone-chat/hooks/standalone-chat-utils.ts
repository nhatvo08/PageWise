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
  syncLocation = true
): void {
  if (typeof window === "undefined") return;
  if (!syncLocation) return;
  try {
    if (sessionId) {
      window.localStorage.setItem(ACTIVE_SESSION_STORAGE_KEY, sessionId);
    } else {
      window.localStorage.removeItem(ACTIVE_SESSION_STORAGE_KEY);
    }
  } catch {
    // ignore storage quota / privacy mode errors
  }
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
