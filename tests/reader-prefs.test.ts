import { describe, expect, it } from "vitest";
import {
  DEFAULT_PDF_SCALE,
  DEFAULT_READER_PREFS,
  MAX_PDF_SCALE,
  MIN_PDF_SCALE,
  READER_PDF_SCALE_BY_DOC_KEY,
  READER_PREFS_STORAGE_KEY,
  clampPdfScale,
  loadPdfScale,
  loadReaderPreferences,
  savePdfScale,
  saveReaderPreferences,
  type StorageLike,
} from "@/shared/reader-prefs";

function createMemoryStorage(): StorageLike & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };
}

describe("reader-prefs persistence", () => {
  it("returns defaults when storage is empty or unavailable", () => {
    expect(loadReaderPreferences(null)).toEqual(DEFAULT_READER_PREFS);
    const storage = createMemoryStorage();
    expect(loadReaderPreferences(storage)).toEqual(DEFAULT_READER_PREFS);
    expect(loadPdfScale("doc-1", storage)).toBe(DEFAULT_PDF_SCALE);
  });

  it("persists and merges partial reader preferences across reloads", () => {
    const storage = createMemoryStorage();

    saveReaderPreferences(
      {
        swapped: true,
        studioCollapsed: true,
        activeTab: "notes",
        drawerOpen: true,
        drawerTab: "bookmarks",
        chatScope: "unit",
        chatIncludeNotes: true,
      },
      storage
    );

    // Partial update preserves previously saved fields
    saveReaderPreferences({ activeTab: "flashcards" }, storage);

    expect(loadReaderPreferences(storage)).toEqual({
      pdfScale: DEFAULT_PDF_SCALE,
      swapped: true,
      studioCollapsed: true,
      activeTab: "flashcards",
      drawerOpen: true,
      drawerTab: "bookmarks",
      chatScope: "unit",
      chatIncludeNotes: true,
    });
  });

  it("sanitizes invalid or corrupt stored values safely", () => {
    const storage = createMemoryStorage();
    storage.setItem(READER_PREFS_STORAGE_KEY, "{not valid json");
    expect(loadReaderPreferences(storage)).toEqual(DEFAULT_READER_PREFS);

    storage.setItem(
      READER_PREFS_STORAGE_KEY,
      JSON.stringify({
        pdfScale: 99,
        swapped: "yes",
        studioCollapsed: 1,
        activeTab: "unknown_tab",
        drawerOpen: true,
        drawerTab: "invalid",
        chatScope: "selection",
        chatIncludeNotes: true,
      })
    );

    expect(loadReaderPreferences(storage)).toEqual({
      pdfScale: MAX_PDF_SCALE,
      swapped: false,
      studioCollapsed: false,
      activeTab: "chat",
      drawerOpen: true,
      drawerTab: "toc",
      chatScope: "book",
      chatIncludeNotes: true,
    });
  });

  it("clamps PDF scale to valid bounds and rounds to 2 decimals", () => {
    expect(clampPdfScale(0.1)).toBe(MIN_PDF_SCALE);
    expect(clampPdfScale(5)).toBe(MAX_PDF_SCALE);
    expect(clampPdfScale(1.45000001)).toBe(1.45);
    expect(clampPdfScale(Number.NaN)).toBe(DEFAULT_PDF_SCALE);
  });

  it("persists PDF scale per document and falls back to last global scale for new documents", () => {
    const storage = createMemoryStorage();

    savePdfScale("doc-a", 1.6, storage);
    expect(loadPdfScale("doc-a", storage)).toBe(1.6);
    // New document inherits the latest preferred PDF zoom
    expect(loadPdfScale("doc-b", storage)).toBe(1.6);

    // Setting a different zoom on doc-b keeps doc-a's zoom intact
    savePdfScale("doc-b", 0.9, storage);
    expect(loadPdfScale("doc-b", storage)).toBe(0.9);
    expect(loadPdfScale("doc-a", storage)).toBe(1.6);
    expect(loadPdfScale("doc-c", storage)).toBe(0.9);
  });

  it("caps per-document PDF scale map to prevent unbounded storage growth", () => {
    const storage = createMemoryStorage();
    for (let i = 0; i < 115; i += 1) {
      savePdfScale(`doc-${i}`, 1.25, storage);
    }
    const raw = storage.getItem(READER_PDF_SCALE_BY_DOC_KEY);
    expect(raw).toBeTruthy();
    const parsed = JSON.parse(raw!) as Record<string, unknown>;
    expect(Object.keys(parsed).length).toBeLessThanOrEqual(100);
  });

  it("does not throw when storage.setItem fails (e.g. quota exceeded)", () => {
    const brokenStorage: StorageLike = {
      getItem: () => null,
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
    };
    expect(() =>
      saveReaderPreferences({ swapped: true }, brokenStorage)
    ).not.toThrow();
    expect(() => savePdfScale("doc-a", 1.5, brokenStorage)).not.toThrow();
  });
});
