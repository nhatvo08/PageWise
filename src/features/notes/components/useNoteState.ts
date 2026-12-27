"use client";

import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import type { UnitOption } from "@/lib/learning/units";
import type { BacklinkMention, NoteCategory, NoteFolderItem, NoteItem } from "@/contracts";
import { fetchNoteBacklinksApi, fetchNotesApi } from "../api";
import { normalizeNoteKey } from "@/lib/notes/wikilink-parser";
import { type ObsidianEditorHandle } from "./editor/LazyObsidianEditor";
import type { ObsidianAutocompleteSources } from "./editor/cm-autocomplete";

interface UseNoteStateArgs {
  initialNote: NoteItem | null;
  onSaved: (note: NoteItem, isNew: boolean) => void;
  setNoteId: React.Dispatch<React.SetStateAction<string | null>>;
  setTitle: React.Dispatch<React.SetStateAction<string>>;
  setContent: React.Dispatch<React.SetStateAction<string>>;
  setFolderId: React.Dispatch<React.SetStateAction<string | null>>;
  setCategory: React.Dispatch<React.SetStateAction<NoteCategory>>;
  setTags: React.Dispatch<React.SetStateAction<string[]>>;
  setAliases: React.Dispatch<React.SetStateAction<string[]>>;
  setIsPinned: React.Dispatch<React.SetStateAction<boolean>>;
  setUnitIndex: React.Dispatch<React.SetStateAction<number | null>>;
  setUnitLabel: React.Dispatch<React.SetStateAction<string>>;
  noteId: string | null;
  tags: string[];
  effectiveDocId: string | null;
  documentId: string;
  units: UnitOption[];
  title: string;
  content: string;
  folderId: string | null;
  category: NoteCategory;
  aliases: string[];
  isPinned: boolean;
  unitIndex: number | null;
  unitLabel: string;
}

export function useNoteState({
  initialNote, onSaved, setNoteId, setTitle, setContent, setFolderId, setCategory, setTags,
  setAliases, setIsPinned, setUnitIndex, setUnitLabel, noteId, tags, effectiveDocId,
  documentId, units, title, content, folderId, category, aliases, isPinned, unitIndex,
  unitLabel,
}: UseNoteStateArgs) {
  const [vaultNotes, setVaultNotes] = useState<NoteItem[]>([]);
  const [vaultDocs, setVaultDocs] = useState<Array<{ id: string; title: string }>>(
    []
  );
  const [vaultFolders, setVaultFolders] = useState<NoteFolderItem[]>([]);
  const [backlinks, setBacklinks] = useState<BacklinkMention[]>([]);
  const [savedCount, setSavedCount] = useState(0);

  const obsidianEditorRef = useRef<ObsidianEditorHandle | null>(null);
  const editVersionRef = useRef(0);
  const savedVersionRef = useRef(0);
  const deletedRef = useRef(false);
  const committedTitleRef = useRef((initialNote?.title ?? "").trim());
  const onSavedRef = useRef(onSaved);
  onSavedRef.current = onSaved;
  const lastSaved = useRef(initialNote);
  const initialNoteRef = useRef(initialNote);
  initialNoteRef.current = initialNote;

  // Sync external updates (e.g. Mindmap append) when there are no unsaved local edits
  useEffect(() => {
    if (!initialNote) return;
    if (editVersionRef.current === savedVersionRef.current) {
      lastSaved.current = initialNote;
      setNoteId(initialNote.id);
      setTitle(initialNote.title);
      committedTitleRef.current = initialNote.title.trim();
      setContent(initialNote.content);
      setFolderId(initialNote.folderId ?? null);
      setCategory(initialNote.category);
      setTags(initialNote.tags);
      setAliases(initialNote.aliases ?? []);
      setIsPinned(initialNote.isPinned);
      setUnitIndex(initialNote.unitIndex);
      setUnitLabel(initialNote.unitLabel);
    }
  }, [
    initialNote, setNoteId, setTitle, setContent,
    setFolderId, setCategory, setTags, setAliases, setIsPinned, setUnitIndex, setUnitLabel,
  ]);

  useEffect(() => {
    let cancelled = false;
    fetchNotesApi({ includeVaultMeta: true })
      .then((res) => {
        if (cancelled) return;
        setVaultNotes(res.notes || []);
        setVaultDocs(res.documents || []);
        setVaultFolders(res.folders || []);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!noteId) {
      setBacklinks([]);
      return;
    }
    let cancelled = false;
    fetchNoteBacklinksApi(noteId)
      .then((res) => {
        if (!cancelled) setBacklinks(res.linkedMentions || []);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [noteId, savedCount]);

  const autocompleteSources = useMemo<ObsidianAutocompleteSources>(() => {
    const tagSet = new Set<string>(tags);
    for (const n of vaultNotes) for (const tg of n.tags) tagSet.add(tg);
    return {
      notes: vaultNotes.map((n) => ({
        id: n.id,
        title: n.title,
        aliases: n.aliases,
        content: n.content,
      })),
      documents: vaultDocs,
      tags: Array.from(tagSet),
      units: effectiveDocId === documentId ? units : [],
    };
  }, [vaultNotes, vaultDocs, tags, units, effectiveDocId, documentId]);

  const resolveVaultNote = useCallback(
    (targetTitle: string) => {
      const norm = normalizeNoteKey(targetTitle);
      return (
        vaultNotes.find(
          (n) =>
            normalizeNoteKey(n.title) === norm ||
            n.aliases.some((a) => normalizeNoteKey(a) === norm)
        ) ?? null
      );
    },
    [vaultNotes]
  );

  const latestStateRef = useRef({
    noteId,
    title,
    content,
    folderId,
    category,
    tags,
    aliases,
    isPinned,
    unitIndex,
    unitLabel,
  });
  latestStateRef.current = {
    noteId,
    title,
    content,
    folderId,
    category,
    tags,
    aliases,
    isPinned,
    unitIndex,
    unitLabel,
  };

  const inFlightSaveRef = useRef<Promise<NoteItem | null> | null>(null);

  return {
    deletedRef, latestStateRef, committedTitleRef, inFlightSaveRef, editVersionRef,
    savedVersionRef, setSavedCount, lastSaved, setVaultNotes, resolveVaultNote, vaultNotes,
    initialNoteRef, onSavedRef, obsidianEditorRef, vaultFolders, autocompleteSources,
    backlinks,
  };
}
