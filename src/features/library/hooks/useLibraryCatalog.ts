"use client";

import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "@/components/providers/AppProvider";
import { usePreferences } from "@/features/settings";
import { ApiClientError } from "@/shared/api/http-client";
import {
  bulkDocumentAction,
  refreshDocumentFromUrl,
  updateDocumentMetadata,
} from "../api";
import type { LibraryViewMode, ReadStatusFilter } from "../components/LibraryFilterBar";
import { libraryType, normalizeLibraryText } from "../search";
import type { LibraryDoc } from "../types";

const VIEW_MODE_KEY = "pw_library_view_v1";

function loadSavedViewMode(): LibraryViewMode | null {
  try {
    const saved = window.localStorage.getItem(VIEW_MODE_KEY);
    return saved === "grid" || saved === "list" ? saved : null;
  } catch {
    return null;
  }
}

function saveViewModePref(next: LibraryViewMode) {
  try {
    window.localStorage.setItem(VIEW_MODE_KEY, next);
  } catch {
    // ignore storage errors
  }
}

function compareDocs(a: LibraryDoc, b: LibraryDoc, sortMode: string, byTitle: Intl.Collator) {
  switch (sortMode) {
    case "title":
      return byTitle.compare(a.title, b.title);
    case "progress":
      return b.readingProgress - a.readingProgress;
    case "new":
      return b.createdAt - a.createdAt;
    default:
      return (b.lastOpenedAt || b.createdAt) - (a.lastOpenedAt || a.createdAt);
  }
}

function matchesDocFilters(
  doc: LibraryDoc,
  filters: {
    typeFilter: string;
    webKindFilter: string;
    folderFilter: string;
    tagFilter: string;
    statusFilter: ReadStatusFilter;
    query: string;
  }
) {
  if (filters.typeFilter !== "all" && libraryType(doc) !== filters.typeFilter) return false;
  if (filters.webKindFilter !== "all" && doc.webMeta?.kind !== filters.webKindFilter) return false;
  if (filters.folderFilter !== "all" && doc.folder !== filters.folderFilter) return false;
  if (filters.tagFilter !== "all" && !doc.tags.includes(filters.tagFilter)) return false;
  if (filters.statusFilter === "unread" && doc.readingProgress > 0) return false;
  if (filters.statusFilter === "in_progress" && (doc.readingProgress <= 0 || doc.readingProgress >= 99)) {
    return false;
  }
  if (filters.statusFilter === "completed" && doc.readingProgress < 99) return false;
  if (!filters.query) return true;
  const hay = normalizeLibraryText(
    [doc.title, doc.author, doc.folder, doc.webMeta?.domain || "", doc.webMeta?.groupName || "", ...doc.tags].join(" ")
  );
  return hay.includes(filters.query);
}

function useLibraryCatalogMutations({
  locale,
  t,
  fetchLibrary,
  onError,
}: {
  locale: "vi" | "en";
  t: ReturnType<typeof useApp>["t"];
  fetchLibrary: () => Promise<void>;
  onError: (msg: string | null) => void;
}) {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [bulkBusy, setBulkBusy] = useState(false);
  const [editingDoc, setEditingDoc] = useState<LibraryDoc | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [refreshingId, setRefreshingId] = useState<string | null>(null);

  const toggleSelect = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const refreshDoc = useCallback(
    async (docId: string) => {
      if (refreshingId) return;
      setRefreshingId(docId);
      onError(null);
      try {
        await refreshDocumentFromUrl(docId, locale);
        await fetchLibrary();
      } catch (err) {
        onError(err instanceof ApiClientError ? err.message : t("importUrlFetchError"));
      } finally {
        setRefreshingId(null);
      }
    },
    [refreshingId, locale, fetchLibrary, onError, t]
  );

  const saveEdit = async (
    docId: string,
    patch: { title: string; author: string; folder: string; tags: string[] }
  ) => {
    setSavingEdit(true);
    try {
      await updateDocumentMetadata(docId, patch);
      setEditingDoc(null);
      await fetchLibrary();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Failed to update document");
    } finally {
      setSavingEdit(false);
    }
  };

  const runBulk = async (
    action: "delete" | "move_folder" | "add_tags",
    extra?: { folder?: string; tags?: string[] }
  ) => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return false;
    setBulkBusy(true);
    onError(null);
    try {
      await bulkDocumentAction({ ids, action, ...extra });
      setSelectedIds(new Set());
      await fetchLibrary();
      return true;
    } catch (err) {
      onError(err instanceof Error ? err.message : "Bulk action failed");
      return false;
    } finally {
      setBulkBusy(false);
    }
  };

  return {
    selectedIds, setSelectedIds, toggleSelect, bulkBusy, runBulk,
    editingDoc, setEditingDoc, savingEdit, saveEdit,
    refreshingId, refreshDoc,
  };
}

export function useLibraryCatalog(onError: (msg: string | null) => void) {
  const { t, locale } = useApp();
  const prefs = usePreferences();

  const [docs, setDocs] = useState<LibraryDoc[]>([]);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [webKindFilter, setWebKindFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<ReadStatusFilter>("all");
  const [folderFilter, setFolderFilter] = useState("all");
  const [tagFilter, setTagFilter] = useState("all");
  const [viewMode, setViewMode] = useState<LibraryViewMode>("grid");

  useEffect(() => {
    const saved = loadSavedViewMode();
    if (saved) setViewMode(saved);
  }, []);

  const changeViewMode = (next: LibraryViewMode) => {
    setViewMode(next);
    saveViewModePref(next);
  };

  const requestRef = useRef<AbortController | null>(null);
  const fetchLibrary = useCallback(async () => {
    requestRef.current?.abort();
    const request = new AbortController();
    requestRef.current = request;
    setLoading(true);
    try {
      const res = await fetch("/api/documents", { signal: request.signal });
      if (!res.ok) throw new Error();
      const data = await res.json();
      if (request.signal.aborted) return;
      setDocs(data.documents || []);
      setLoadFailed(false);
    } catch {
      if (!request.signal.aborted) setLoadFailed(true);
    } finally {
      if (!request.signal.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchLibrary();
    return () => requestRef.current?.abort();
  }, [fetchLibrary]);

  const folders = useMemo(
    () => Array.from(new Set(docs.map((d) => d.folder).filter(Boolean))),
    [docs]
  );
  const allTags = useMemo(
    () => Array.from(new Set(docs.flatMap((d) => d.tags).filter(Boolean))).sort(),
    [docs]
  );
  const hasWebDocs = useMemo(() => docs.some((d) => Boolean(d.webMeta)), [docs]);

  useEffect(() => {
    if (folderFilter !== "all" && !folders.includes(folderFilter)) setFolderFilter("all");
  }, [folderFilter, folders]);

  useEffect(() => {
    if (tagFilter !== "all" && !allTags.includes(tagFilter)) setTagFilter("all");
  }, [tagFilter, allTags]);

  const query = normalizeLibraryText(useDeferredValue(search));
  const filteredDocs = useMemo(() => {
    const byTitle = new Intl.Collator(locale, { numeric: true });
    return [...docs]
      .sort((a, b) => compareDocs(a, b, prefs.librarySort, byTitle))
      .filter((doc) =>
        matchesDocFilters(doc, { typeFilter, webKindFilter, folderFilter, tagFilter, statusFilter, query })
      );
  }, [docs, prefs.librarySort, locale, typeFilter, webKindFilter, folderFilter, tagFilter, statusFilter, query]);

  const mutations = useLibraryCatalogMutations({ locale, t, fetchLibrary, onError });

  const clearFilters = () => {
    setTypeFilter("all");
    setWebKindFilter("all");
    setStatusFilter("all");
    setFolderFilter("all");
    setTagFilter("all");
    setSearch("");
  };

  return {
    docs, setDocs, loadFailed, loading, fetchLibrary,
    search, setSearch, typeFilter, setTypeFilter,
    webKindFilter, setWebKindFilter, statusFilter, setStatusFilter,
    folderFilter, setFolderFilter, tagFilter, setTagFilter,
    viewMode, changeViewMode, folders, allTags, hasWebDocs, filteredDocs, clearFilters,
    ...mutations,
  };
}
