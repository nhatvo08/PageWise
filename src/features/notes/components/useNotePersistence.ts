"use client";

import { useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import type { NoteCategory, NoteItem } from "@/contracts";
import { createNoteApi, updateNoteApi } from "../api";
import { useNoteState } from "./useNoteState";

interface UseNotePersistenceArgs {
  deletedRef: React.RefObject<boolean>;
  latestStateRef: ReturnType<typeof useNoteState>["latestStateRef"];
  committedTitleRef: React.RefObject<string>;
  inFlightSaveRef: React.RefObject<Promise<NoteItem | null> | null>;
  editVersionRef: React.RefObject<number>;
  savedVersionRef: React.RefObject<number>;
  setSaveState: React.Dispatch<React.SetStateAction<'saved' | 'saving' | 'error' | 'idle'>>;
  effectiveDocId: string | null;
  setNoteId: React.Dispatch<React.SetStateAction<string | null>>;
  setTags: React.Dispatch<React.SetStateAction<string[]>>;
  setSavedCount: React.Dispatch<React.SetStateAction<number>>;
  lastSaved: React.RefObject<NoteItem | null>;
  onSaved: (note: NoteItem, isNew: boolean) => void;
  setVaultNotes: React.Dispatch<React.SetStateAction<NoteItem[]>>;
  resolveVaultNote: (targetTitle: string) => NoteItem | null;
  router: ReturnType<typeof useRouter>;
  onOpenInPlaceNote: ((note: NoteItem) => void) | undefined;
  vaultNotes: NoteItem[];
  title: string;
  content: string;
  folderId: string | null;
  category: NoteCategory;
  tags: string[];
  aliases: string[];
  isPinned: boolean;
  unitIndex: number | null;
  unitLabel: string;
  initialNoteRef: React.RefObject<NoteItem | null>;
  onSavedRef: React.RefObject<(note: NoteItem, isNew: boolean) => void>;
}

export function useNotePersistence({
  deletedRef, latestStateRef, committedTitleRef, inFlightSaveRef, editVersionRef,
  savedVersionRef, setSaveState, effectiveDocId, setNoteId, setTags, setSavedCount, lastSaved,
  onSaved, setVaultNotes, resolveVaultNote, router, onOpenInPlaceNote, vaultNotes, title,
  content, folderId, category, tags, aliases, isPinned, unitIndex, unitLabel, initialNoteRef,
  onSavedRef,
}: UseNotePersistenceArgs) {
  const persistNote = useCallback(
    async (leaving = false): Promise<NoteItem | null> => {
      if (deletedRef.current) return null;
      const wantsRenameRefactor =
        Boolean(latestStateRef.current.noteId) &&
        Boolean(latestStateRef.current.title.trim()) &&
        Boolean(committedTitleRef.current) &&
        latestStateRef.current.title.trim() !== committedTitleRef.current;

      if (inFlightSaveRef.current) {
        const prev = await inFlightSaveRef.current;
        if (
          prev !== null &&
          (editVersionRef.current > savedVersionRef.current ||
            wantsRenameRefactor)
        ) {
          return persistNote(leaving);
        }
        return prev;
      }

      const s = { ...latestStateRef.current };
      if (!s.noteId && !s.title.trim() && !s.content.trim()) return null;
      if (
        editVersionRef.current <= savedVersionRef.current &&
        !wantsRenameRefactor
      ) {
        return null;
      }
      const capturedVersion = editVersionRef.current;
      let saveFailed = false;

      const run = (async (): Promise<NoteItem | null> => {
        setSaveState("saving");
        try {
          if (!s.noteId) {
            const { note: created } = await createNoteApi({
              documentId: effectiveDocId,
              folderId: s.folderId,
              title: s.title,
              content: s.content,
              category: s.category,
              tags: s.tags,
              aliases: s.aliases,
              isPinned: s.isPinned,
              unitIndex: effectiveDocId ? s.unitIndex : null,
              unitLabel:
                effectiveDocId && s.unitIndex !== null ? s.unitLabel : "",
              sourceType: "manual",
            }, leaving);
            setNoteId(created.id);
            latestStateRef.current.noteId = created.id;
            committedTitleRef.current = created.title.trim();
            savedVersionRef.current = capturedVersion;
            if (editVersionRef.current === capturedVersion) {
              setSaveState("saved");
              setTags(created.tags);
            }
            setSavedCount((c) => c + 1);
            lastSaved.current = created;
            onSaved(created, true);
            return created;
          } else {
            const { note: updated, updatedLinkedNotes } = await updateNoteApi(
              s.noteId,
              {
                folderId: s.folderId,
                title: s.title,
                content: s.content,
                category: s.category,
                tags: s.tags,
                aliases: s.aliases,
                isPinned: s.isPinned,
                unitIndex: effectiveDocId ? s.unitIndex : null,
                unitLabel:
                  effectiveDocId && s.unitIndex !== null ? s.unitLabel : "",
                updateIncomingLinks: true,
              },
              leaving
            );
            if (
              wantsRenameRefactor ||
              (!committedTitleRef.current && updated.title.trim())
            ) {
              committedTitleRef.current = updated.title.trim();
            }
            savedVersionRef.current = capturedVersion;
            if (editVersionRef.current === capturedVersion) {
              setSaveState("saved");
              setTags(updated.tags);
            }
            if (updatedLinkedNotes && updatedLinkedNotes.length > 0) {
              const map = new Map(updatedLinkedNotes.map((n) => [n.id, n]));
              setVaultNotes((prev) => prev.map((n) => map.get(n.id) ?? n));
            }
            setSavedCount((c) => c + 1);
            lastSaved.current = updated;
            onSaved(updated, false);
            return updated;
          }
        } catch {
          saveFailed = true;
          setSaveState("error");
          return null;
        } finally {
          inFlightSaveRef.current = null;
        }
      })();

      inFlightSaveRef.current = run;
      const res = await run;
      if (
        !saveFailed &&
        !deletedRef.current &&
        editVersionRef.current > savedVersionRef.current
      ) {
        return persistNote();
      }
      return res;
    },
    [
      committedTitleRef, deletedRef, editVersionRef, effectiveDocId, inFlightSaveRef, lastSaved,
      latestStateRef, onSaved, savedVersionRef, setNoteId, setSaveState, setSavedCount, setTags,
      setVaultNotes,
    ]
  );

  const handleOpenWikiLinkFromReader = useCallback(
    async (targetTitle: string, heading?: string) => {
      if (editVersionRef.current > savedVersionRef.current) {
        await persistNote();
        if (editVersionRef.current > savedVersionRef.current) return;
      }
      const found = resolveVaultNote(targetTitle);
      if (found) {
        if (heading) {
          router.push(`/notes?noteId=${encodeURIComponent(found.id)}&heading=${encodeURIComponent(heading)}`);
        } else if (onOpenInPlaceNote) {
          onOpenInPlaceNote(found);
        } else {
          router.push(`/notes?noteId=${found.id}`);
        }
        return;
      }
      const { note: created } = await createNoteApi({
        documentId: null,
        title: targetTitle.trim(),
        content: `# ${targetTitle.trim()}\n\n`,
      });
      setVaultNotes((prev) => [created, ...prev]);
      if (onOpenInPlaceNote) {
        onOpenInPlaceNote(created);
      } else {
        router.push(`/notes?noteId=${created.id}`);
      }
    },
    [
      editVersionRef, savedVersionRef, resolveVaultNote, setVaultNotes, onOpenInPlaceNote,
      persistNote, router,
    ]
  );

  const handleOpenBacklink = useCallback(
    async (sourceNoteId: string) => {
      if (editVersionRef.current > savedVersionRef.current) {
        await persistNote();
        if (editVersionRef.current > savedVersionRef.current) return;
      }
      const found = vaultNotes.find((n) => n.id === sourceNoteId);
      if (found && onOpenInPlaceNote) {
        onOpenInPlaceNote(found);
      } else {
        router.push(`/notes?noteId=${sourceNoteId}`);
      }
    },
    [editVersionRef, savedVersionRef, vaultNotes, onOpenInPlaceNote, persistNote, router]
  );

  // Debounced auto-save
  useEffect(() => {
    if (editVersionRef.current <= savedVersionRef.current) return;
    const timer = setTimeout(() => {
      void persistNote();
    }, 1000);
    return () => clearTimeout(timer);
  }, [
    title, content, folderId, category, tags, aliases, isPinned, unitIndex, unitLabel,
    persistNote, editVersionRef, savedVersionRef,
  ]);

  // Reuse the in-flight save instead of racing it with a second PATCH or POST.
  const persistRef = useRef(persistNote);
  persistRef.current = persistNote;
  useEffect(() => {
    const flushChanges = () => {
      if (deletedRef.current || editVersionRef.current <= savedVersionRef.current) {
        return;
      }
      const s = latestStateRef.current;
      if (!s.noteId && !s.title.trim() && !s.content.trim()) return;
      if (s.noteId) {
        if (initialNoteRef.current) {
          onSavedRef.current(
            {
              ...initialNoteRef.current,
              id: s.noteId,
              folderId: s.folderId,
              title: s.title.trim(),
              content: s.content,
              category: s.category,
              tags: s.tags,
              aliases: s.aliases,
              isPinned: s.isPinned,
              unitIndex: effectiveDocId ? s.unitIndex : null,
              unitLabel:
                effectiveDocId && s.unitIndex !== null ? s.unitLabel : "",
              updatedAt: Date.now(),
            },
            false
          );
        }
      }
      void persistRef.current(true);
    };
    return () => flushChanges();
  }, [
    deletedRef, editVersionRef, effectiveDocId, initialNoteRef, latestStateRef, onSavedRef,
    savedVersionRef,
  ]);

  return { persistNote, handleOpenWikiLinkFromReader, handleOpenBacklink };
}
