"use client";

import { useSyncExternalStore } from "react";
import type { ChatAttachmentItem } from "./types";

export const CHAT_DRAFTS_STORAGE_KEY = "pw_chat_drafts_v1";
const MAX_STORED_DRAFTS = 80;
const MAX_DRAFT_TEXT_LENGTH = 50_000;
const MAX_TRANSIENT_IMAGES = 12;

export interface ChatDraftWorkspaceRef {
  kind: "document" | "note" | "course";
  id: string;
  title: string;
  subtitle?: string;
}

export interface ChatDraftEntry {
  text: string;
  updatedAt: number;
  workspaceRefs?: ChatDraftWorkspaceRef[];
  attachments?: ChatAttachmentItem[];
}

export interface ChatDraftPayload {
  text: string;
  workspaceRefs?: ChatDraftWorkspaceRef[];
  attachments?: ChatAttachmentItem[];
}

const EMPTY_DRAFT_MAP: Readonly<Record<string, ChatDraftEntry>> = Object.freeze({});

let cachedRaw: string | null | undefined;
let cachedMap: Readonly<Record<string, ChatDraftEntry>> = EMPTY_DRAFT_MAP;
const listeners = new Set<() => void>();
const transientImages = new Map<string, string>();

export function sessionDraftKey(sessionId: string): string {
  return `session:${sessionId}`;
}

export function standaloneNewDraftKey(syncLocation: boolean): string {
  return syncLocation ? "standalone:new" : "quick:new";
}

function isValidWorkspaceRef(item: unknown): item is ChatDraftWorkspaceRef {
  if (!item || typeof item !== "object") return false;
  const r = item as Record<string, unknown>;
  return (
    (r.kind === "document" || r.kind === "note" || r.kind === "course") &&
    typeof r.id === "string" &&
    typeof r.title === "string"
  );
}

function isValidAttachment(item: unknown): item is ChatAttachmentItem {
  if (!item || typeof item !== "object") return false;
  const a = item as Record<string, unknown>;
  return (
    typeof a.id === "string" &&
    typeof a.name === "string" &&
    typeof a.url === "string" &&
    typeof a.mediaType === "string" &&
    typeof a.size === "number" &&
    (a.kind === "image" || a.kind === "pdf" || a.kind === "audio" || a.kind === "document")
  );
}

function normalizeEntry(raw: unknown): ChatDraftEntry | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const text = typeof obj.text === "string" ? obj.text : "";
  const workspaceRefs = Array.isArray(obj.workspaceRefs)
    ? obj.workspaceRefs.filter(isValidWorkspaceRef)
    : undefined;
  const attachments = Array.isArray(obj.attachments)
    ? obj.attachments.filter(isValidAttachment)
    : undefined;
  if (!text.trim() && !workspaceRefs?.length && !attachments?.length) {
    return null;
  }
  const updatedAt = typeof obj.updatedAt === "number" && Number.isFinite(obj.updatedAt)
    ? obj.updatedAt
    : 0;
  return {
    text,
    updatedAt,
    ...(workspaceRefs?.length ? { workspaceRefs } : {}),
    ...(attachments?.length ? { attachments } : {}),
  };
}

function getStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function readAllDrafts(): Readonly<Record<string, ChatDraftEntry>> {
  const storage = getStorage();
  if (!storage) return cachedMap;
  let raw: string | null = null;
  try {
    raw = storage.getItem(CHAT_DRAFTS_STORAGE_KEY);
  } catch {
    return cachedMap;
  }
  if (raw === cachedRaw) return cachedMap;
  cachedRaw = raw;
  if (!raw) {
    cachedMap = EMPTY_DRAFT_MAP;
    return cachedMap;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      cachedMap = EMPTY_DRAFT_MAP;
      return cachedMap;
    }
    const clean: Record<string, ChatDraftEntry> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      const normalized = normalizeEntry(v);
      if (normalized) clean[k] = normalized;
    }
    cachedMap = Object.keys(clean).length > 0 ? clean : EMPTY_DRAFT_MAP;
  } catch {
    cachedMap = EMPTY_DRAFT_MAP;
  }
  return cachedMap;
}

function pruneMap(map: Record<string, ChatDraftEntry>, maxEntries: number): Record<string, ChatDraftEntry> {
  const entries = Object.entries(map);
  if (entries.length <= maxEntries) return map;
  entries.sort((a, b) => b[1].updatedAt - a[1].updatedAt);
  return Object.fromEntries(entries.slice(0, maxEntries));
}

function notifyListeners(): void {
  for (const listener of listeners) {
    listener();
  }
}

function writeAllDrafts(next: Record<string, ChatDraftEntry>): void {
  const pruned = pruneMap(next, MAX_STORED_DRAFTS);
  const hasEntries = Object.keys(pruned).length > 0;
  const serialized = hasEntries ? JSON.stringify(pruned) : null;
  cachedMap = hasEntries ? pruned : EMPTY_DRAFT_MAP;
  cachedRaw = serialized;

  const storage = getStorage();
  if (storage) {
    try {
      if (serialized === null) {
        storage.removeItem(CHAT_DRAFTS_STORAGE_KEY);
      } else {
        storage.setItem(CHAT_DRAFTS_STORAGE_KEY, serialized);
      }
    } catch {
      // On storage quota error, aggressively prune to the newest half and retry once.
      if (hasEntries) {
        try {
          const reduced = pruneMap(pruned, Math.max(10, Math.floor(MAX_STORED_DRAFTS / 2)));
          const reducedJson = JSON.stringify(reduced);
          storage.setItem(CHAT_DRAFTS_STORAGE_KEY, reducedJson);
          cachedMap = reduced;
          cachedRaw = reducedJson;
        } catch {
          // Keep in-memory state if storage is unavailable/full.
        }
      }
    }
  }
  notifyListeners();
}

export function isDraftPayloadEmpty(draft: ChatDraftPayload): boolean {
  return (
    draft.text.trim().length === 0 &&
    !(draft.workspaceRefs && draft.workspaceRefs.length > 0) &&
    !(draft.attachments && draft.attachments.length > 0)
  );
}

export function readChatDraft(key: string): ChatDraftEntry | null {
  if (!key) return null;
  const map = readAllDrafts();
  return map[key] ?? null;
}

export function saveChatDraft(key: string, draft: ChatDraftPayload): void {
  if (!key) return;
  if (isDraftPayloadEmpty(draft)) {
    clearChatDraft(key);
    return;
  }
  const current = readAllDrafts();
  const prev = current[key];
  const text =
    draft.text.length > MAX_DRAFT_TEXT_LENGTH
      ? draft.text.slice(0, MAX_DRAFT_TEXT_LENGTH)
      : draft.text;
  const workspaceRefs = draft.workspaceRefs?.length ? draft.workspaceRefs : undefined;
  const attachments = draft.attachments?.length ? draft.attachments : undefined;

  // Avoid redundant writes & re-renders when draft content is unchanged.
  if (
    prev &&
    prev.text === text &&
    JSON.stringify(prev.workspaceRefs ?? null) === JSON.stringify(workspaceRefs ?? null) &&
    JSON.stringify(prev.attachments ?? null) === JSON.stringify(attachments ?? null)
  ) {
    return;
  }

  writeAllDrafts({
    ...current,
    [key]: {
      text,
      updatedAt: Date.now(),
      ...(workspaceRefs ? { workspaceRefs } : {}),
      ...(attachments ? { attachments } : {}),
    },
  });
}

export function clearChatDraft(key: string): void {
  if (!key) return;
  transientImages.delete(key);
  const current = readAllDrafts();
  if (!(key in current)) return;
  const next = { ...current };
  delete next[key];
  writeAllDrafts(next);
}

export function clearChatDraftsForSessions(sessionIds: string[]): void {
  if (sessionIds.length === 0) return;
  const keys = sessionIds.map(sessionDraftKey);
  for (const k of keys) transientImages.delete(k);
  const current = readAllDrafts();
  let changed = false;
  const next = { ...current };
  for (const k of keys) {
    if (k in next) {
      delete next[k];
      changed = true;
    }
  }
  if (changed) writeAllDrafts(next);
}

export function clearAllSessionDrafts(): void {
  for (const k of [...transientImages.keys()]) {
    if (k.startsWith("session:")) transientImages.delete(k);
  }
  const current = readAllDrafts();
  let changed = false;
  const next: Record<string, ChatDraftEntry> = {};
  for (const [k, v] of Object.entries(current)) {
    if (k.startsWith("session:")) {
      changed = true;
    } else {
      next[k] = v;
    }
  }
  if (changed) writeAllDrafts(next);
}

export function migrateChatDraft(fromKey: string, toKey: string): void {
  if (!fromKey || !toKey || fromKey === toKey) return;
  const img = transientImages.get(fromKey);
  if (img && !transientImages.has(toKey)) {
    saveTransientDraftImage(toKey, img);
  }
  transientImages.delete(fromKey);

  const current = readAllDrafts();
  const source = current[fromKey];
  if (!source) return;
  const next = { ...current };
  delete next[fromKey];
  if (!next[toKey]) {
    next[toKey] = { ...source, updatedAt: Date.now() };
  }
  writeAllDrafts(next);
}

export function readTransientDraftImage(key: string): string | null {
  if (!key) return null;
  return transientImages.get(key) ?? null;
}

export function saveTransientDraftImage(key: string, imageDataUrl: string | null): void {
  if (!key) return;
  if (!imageDataUrl) {
    transientImages.delete(key);
    return;
  }
  transientImages.delete(key);
  transientImages.set(key, imageDataUrl);
  while (transientImages.size > MAX_TRANSIENT_IMAGES) {
    const oldest = transientImages.keys().next().value;
    if (oldest !== undefined) transientImages.delete(oldest);
    else break;
  }
}

export function clearTransientDraftImage(key: string): void {
  if (!key) return;
  transientImages.delete(key);
}

export function formatDraftPreview(entry: ChatDraftEntry, maxLength = 72): string {
  const compact = entry.text.replace(/\s+/g, " ").trim();
  if (compact) {
    return compact.length > maxLength ? `${compact.slice(0, maxLength - 1)}…` : compact;
  }
  if (entry.attachments?.length) {
    return entry.attachments.map((a) => a.name).join(", ").slice(0, maxLength);
  }
  if (entry.workspaceRefs?.length) {
    return entry.workspaceRefs.map((r) => `@${r.title}`).join(" ").slice(0, maxLength);
  }
  return "";
}

function subscribeChatDrafts(listener: () => void): () => void {
  listeners.add(listener);
  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === CHAT_DRAFTS_STORAGE_KEY) {
      cachedRaw = undefined;
      listener();
    }
  };
  if (typeof window !== "undefined") {
    window.addEventListener("storage", handleStorage);
  }
  return () => {
    listeners.delete(listener);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", handleStorage);
    }
  };
}

function getChatDraftSnapshot(): Readonly<Record<string, ChatDraftEntry>> {
  return readAllDrafts();
}

function getServerChatDraftSnapshot(): Readonly<Record<string, ChatDraftEntry>> {
  return EMPTY_DRAFT_MAP;
}

export function useChatDraftMap(): Readonly<Record<string, ChatDraftEntry>> {
  return useSyncExternalStore(
    subscribeChatDrafts,
    getChatDraftSnapshot,
    getServerChatDraftSnapshot
  );
}

export function resetChatDraftStoreForTests(): void {
  cachedRaw = undefined;
  cachedMap = EMPTY_DRAFT_MAP;
  transientImages.clear();
  listeners.clear();
}
