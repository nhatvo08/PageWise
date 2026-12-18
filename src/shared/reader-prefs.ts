import type { StudioTab } from "@/contracts";

export type ReaderDrawerTab = "toc" | "bookmarks" | "highlights";
export type ReaderChatScope = "unit" | "book";

export interface ReaderPreferences {
  pdfScale: number;
  swapped: boolean;
  studioCollapsed: boolean;
  activeTab: StudioTab;
  drawerOpen: boolean;
  drawerTab: ReaderDrawerTab;
  chatScope: ReaderChatScope;
  chatIncludeNotes: boolean;
}

export const READER_PREFS_STORAGE_KEY = "pw_reader_prefs_v1";
export const READER_PDF_SCALE_BY_DOC_KEY = "pw_reader_pdf_scale_by_doc_v1";
export const SWAPPED_LAYOUT_STORAGE_KEY = "pw_split_layout_swapped_v1";

export const MIN_PDF_SCALE = 0.6;
export const MAX_PDF_SCALE = 2.5;
export const DEFAULT_PDF_SCALE = 1.15;
const MAX_SAVED_PDF_SCALES = 100;

export const DEFAULT_READER_PREFS: ReaderPreferences = {
  pdfScale: DEFAULT_PDF_SCALE,
  swapped: false,
  studioCollapsed: false,
  activeTab: "chat",
  drawerOpen: false,
  drawerTab: "toc",
  chatScope: "book",
  chatIncludeNotes: false,
};

const VALID_STUDIO_TABS: ReadonlySet<string> = new Set<StudioTab>([
  "chat",
  "notes",
  "flashcards",
  "quiz",
  "mindmap",
  "coach",
]);

const VALID_DRAWER_TABS: ReadonlySet<string> = new Set<ReaderDrawerTab>([
  "toc",
  "bookmarks",
  "highlights",
]);

const VALID_CHAT_SCOPES: ReadonlySet<string> = new Set<ReaderChatScope>([
  "unit",
  "book",
]);

export type StorageLike = Pick<Storage, "getItem" | "setItem">;

function getDefaultStorage(): StorageLike | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function clampPdfScale(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_PDF_SCALE;
  const clamped = Math.max(MIN_PDF_SCALE, Math.min(MAX_PDF_SCALE, value));
  return Number(clamped.toFixed(2));
}

function sanitizeReaderPreferences(raw: unknown): ReaderPreferences {
  if (!raw || typeof raw !== "object") {
    return { ...DEFAULT_READER_PREFS };
  }
  const obj = raw as Record<string, unknown>;
  return {
    pdfScale:
      typeof obj.pdfScale === "number" && Number.isFinite(obj.pdfScale)
        ? clampPdfScale(obj.pdfScale)
        : DEFAULT_READER_PREFS.pdfScale,
    swapped:
      typeof obj.swapped === "boolean"
        ? obj.swapped
        : DEFAULT_READER_PREFS.swapped,
    studioCollapsed:
      typeof obj.studioCollapsed === "boolean"
        ? obj.studioCollapsed
        : DEFAULT_READER_PREFS.studioCollapsed,
    activeTab:
      typeof obj.activeTab === "string" && VALID_STUDIO_TABS.has(obj.activeTab)
        ? (obj.activeTab as StudioTab)
        : DEFAULT_READER_PREFS.activeTab,
    drawerOpen:
      typeof obj.drawerOpen === "boolean"
        ? obj.drawerOpen
        : DEFAULT_READER_PREFS.drawerOpen,
    drawerTab:
      typeof obj.drawerTab === "string" && VALID_DRAWER_TABS.has(obj.drawerTab)
        ? (obj.drawerTab as ReaderDrawerTab)
        : DEFAULT_READER_PREFS.drawerTab,
    chatScope:
      typeof obj.chatScope === "string" && VALID_CHAT_SCOPES.has(obj.chatScope)
        ? (obj.chatScope as ReaderChatScope)
        : DEFAULT_READER_PREFS.chatScope,
    chatIncludeNotes:
      typeof obj.chatIncludeNotes === "boolean"
        ? obj.chatIncludeNotes
        : DEFAULT_READER_PREFS.chatIncludeNotes,
  };
}

export function loadReaderPreferences(
  storage?: StorageLike | null
): ReaderPreferences {
  const store = storage === undefined ? getDefaultStorage() : storage;
  if (!store) return { ...DEFAULT_READER_PREFS };
  try {
    const raw = store.getItem(READER_PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_READER_PREFS };
    return sanitizeReaderPreferences(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_READER_PREFS };
  }
}

export function saveReaderPreferences(
  patch: Partial<ReaderPreferences>,
  storage?: StorageLike | null
): ReaderPreferences {
  const store = storage === undefined ? getDefaultStorage() : storage;
  const current = loadReaderPreferences(store);
  const next = sanitizeReaderPreferences({ ...current, ...patch });
  if (!store) return next;
  try {
    store.setItem(READER_PREFS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota or private-mode errors
  }
  return next;
}

interface SavedPdfScaleEntry {
  scale: number;
  ts: number;
}

function readPdfScaleMap(
  store: StorageLike
): Record<string, SavedPdfScaleEntry> {
  try {
    const raw = store.getItem(READER_PDF_SCALE_BY_DOC_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return {};
    const out: Record<string, SavedPdfScaleEntry> = {};
    for (const [docId, entry] of Object.entries(
      parsed as Record<string, unknown>
    )) {
      if (
        entry &&
        typeof entry === "object" &&
        typeof (entry as SavedPdfScaleEntry).scale === "number" &&
        Number.isFinite((entry as SavedPdfScaleEntry).scale)
      ) {
        const ts = (entry as SavedPdfScaleEntry).ts;
        out[docId] = {
          scale: clampPdfScale((entry as SavedPdfScaleEntry).scale),
          ts: typeof ts === "number" && Number.isFinite(ts) ? ts : 0,
        };
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function loadPdfScale(
  documentId?: string,
  storage?: StorageLike | null
): number {
  const store = storage === undefined ? getDefaultStorage() : storage;
  if (!store) return DEFAULT_PDF_SCALE;
  if (documentId) {
    const map = readPdfScaleMap(store);
    const hit = map[documentId];
    if (hit) return hit.scale;
  }
  return loadReaderPreferences(store).pdfScale;
}

export function savePdfScale(
  documentId: string,
  scale: number,
  storage?: StorageLike | null
): number {
  const clamped = clampPdfScale(scale);
  const store = storage === undefined ? getDefaultStorage() : storage;
  if (!store) return clamped;

  saveReaderPreferences({ pdfScale: clamped }, store);

  if (!documentId) return clamped;
  try {
    const map = readPdfScaleMap(store);
    map[documentId] = { scale: clamped, ts: Date.now() };
    const entries = Object.entries(map);
    const payload =
      entries.length > MAX_SAVED_PDF_SCALES
        ? Object.fromEntries(
            entries
              .sort((a, b) => (b[1].ts || 0) - (a[1].ts || 0))
              .slice(0, MAX_SAVED_PDF_SCALES)
          )
        : map;
    store.setItem(READER_PDF_SCALE_BY_DOC_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage errors
  }
  return clamped;
}
