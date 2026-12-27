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

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [bulkBusy, setBulkBusy] = useState(false);
  const [editingDoc, setEditingDoc] = useState<LibraryDoc | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [refreshingId, setRefreshingId] = useState<string | null>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(VIEW_MODE_KEY);
      if (saved === "grid" || saved === "list") setViewMode(saved);
    } catch {
      // ignore storage errors
    }
  }, []);

  const changeViewMode = (next: LibraryViewMode) => {
    setViewMode(next);
    try {
      window.localStorage.setItem(VIEW_MODE_KEY, next);
    } catch {
      // ignore
    }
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
    const sorted = [...docs].sort((a, b) => {
      switch (prefs.librarySort) {
        case "title": return byTitle.compare(a.title, b.title);
        case "progress": return b.readingProgress - a.readingProgress;
        case "new": return b.createdAt - a.createdAt;
        default: return (b.lastOpenedAt || b.createdAt) - (a.lastOpenedAt || a.createdAt);
      }
    });
    return sorted.filter((doc) => {
      if (typeFilter !== "all" && libraryType(doc) !== typeFilter) return false;
      if (webKindFilter !== "all" && doc.webMeta?.kind !== webKindFilter) return false;
      if (folderFilter !== "all" && doc.folder !== folderFilter) return false;
      if (tagFilter !== "all" && !doc.tags.includes(tagFilter)) return false;
      if (statusFilter === "unread" && doc.readingProgress > 0) return false;
      if (statusFilter === "in_progress" && (doc.readingProgress <= 0 || doc.readingProgress >= 99)) return false;
      if (statusFilter === "completed" && doc.readingProgress < 99) return false;
      if (!query) return true;
      const hay = normalizeLibraryText(
        [doc.title, doc.author, doc.folder, doc.webMeta?.domain || "", doc.webMeta?.groupName || "", ...doc.tags].join(" ")
      );
      return hay.includes(query);
    });
  }, [docs, prefs.librarySort, locale, typeFilter, webKindFilter, folderFilter, tagFilter, statusFilter, query]);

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
    selectedIds, setSelectedIds, toggleSelect, bulkBusy, runBulk,
    editingDoc, setEditingDoc, savingEdit, saveEdit,
    refreshingId, refreshDoc,
  };
}
