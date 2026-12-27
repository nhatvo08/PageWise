"use client";

import { useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import type { NoteCategory, NoteItem } from "@/contracts";
import { createNoteApi, updateNoteApi } from "../api";
import { useNoteState } from "./useNoteState";

type LatestNoteState = ReturnType<typeof useNoteState>["latestStateRef"]["current"];

interface UseNotePersistenceArgs {
  deletedRef: React.RefObject<boolean>;
  latestStateRef: ReturnType<typeof useNoteState>["latestStateRef"];
  committedTitleRef: React.RefObject<string>;
  inFlightSaveRef: React.RefObject<Promise<NoteItem | null> | null>;
  editVersionRef: React.RefObject<number>;
  savedVersionRef: React.RefObject<number>;
  setSaveState: React.Dispatch<React.SetStateAction<"saved" | "saving" | "error" | "idle">>;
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

interface PersistContext {
  deletedRef: React.RefObject<boolean>;
  latestStateRef: ReturnType<typeof useNoteState>["latestStateRef"];
  committedTitleRef: React.RefObject<string>;
  inFlightSaveRef: React.RefObject<Promise<NoteItem | null> | null>;
  editVersionRef: React.RefObject<number>;
  savedVersionRef: React.RefObject<number>;
  setSaveState: React.Dispatch<React.SetStateAction<"saved" | "saving" | "error" | "idle">>;
  effectiveDocId: string | null;
  setNoteId: React.Dispatch<React.SetStateAction<string | null>>;
  setTags: React.Dispatch<React.SetStateAction<string[]>>;
  setSavedCount: React.Dispatch<React.SetStateAction<number>>;
  lastSaved: React.RefObject<NoteItem | null>;
  onSaved: (note: NoteItem, isNew: boolean) => void;
  setVaultNotes: React.Dispatch<React.SetStateAction<NoteItem[]>>;
}

function buildUnitFields(s: LatestNoteState, effectiveDocId: string | null) {
  return {
    unitIndex: effectiveDocId ? s.unitIndex : null,
    unitLabel: effectiveDocId && s.unitIndex !== null ? s.unitLabel : "",
  };
}

async function saveCreatedNote(
  s: LatestNoteState,
  leaving: boolean,
  capturedVersion: number,
  ctx: PersistContext
): Promise<NoteItem> {
  const { note: created } = await createNoteApi(
    {
      documentId: ctx.effectiveDocId,
      folderId: s.folderId,
      title: s.title,
      content: s.content,
      category: s.category,
      tags: s.tags,
      aliases: s.aliases,
      isPinned: s.isPinned,
      ...buildUnitFields(s, ctx.effectiveDocId),
      sourceType: "manual",
    },
    leaving
  );
  ctx.setNoteId(created.id);
  ctx.latestStateRef.current.noteId = created.id;
  ctx.committedTitleRef.current = created.title.trim();
  ctx.savedVersionRef.current = capturedVersion;
  if (ctx.editVersionRef.current === capturedVersion) {
    ctx.setSaveState("saved");
    ctx.setTags(created.tags);
  }
  ctx.setSavedCount((c) => c + 1);
  ctx.lastSaved.current = created;
  ctx.onSaved(created, true);
  return created;
}

async function saveUpdatedNote(
  s: LatestNoteState & { noteId: string },
  leaving: boolean,
  capturedVersion: number,
  wantsRenameRefactor: boolean,
  ctx: PersistContext
): Promise<NoteItem> {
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
      ...buildUnitFields(s, ctx.effectiveDocId),
      updateIncomingLinks: true,
    },
    leaving
  );
  if (wantsRenameRefactor || (!ctx.committedTitleRef.current && updated.title.trim())) {
    ctx.committedTitleRef.current = updated.title.trim();
  }
  ctx.savedVersionRef.current = capturedVersion;
  if (ctx.editVersionRef.current === capturedVersion) {
    ctx.setSaveState("saved");
    ctx.setTags(updated.tags);
  }
  if (updatedLinkedNotes && updatedLinkedNotes.length > 0) {
    const map = new Map(updatedLinkedNotes.map((n) => [n.id, n]));
    ctx.setVaultNotes((prev) => prev.map((n) => map.get(n.id) ?? n));
  }
  ctx.setSavedCount((c) => c + 1);
  ctx.lastSaved.current = updated;
  ctx.onSaved(updated, false);
  return updated;
}

async function executePersistNote(
  leaving: boolean,
  ctx: PersistContext
): Promise<NoteItem | null> {
  if (ctx.deletedRef.current) return null;
  const wantsRenameRefactor =
    Boolean(ctx.latestStateRef.current.noteId) &&
    Boolean(ctx.latestStateRef.current.title.trim()) &&
    Boolean(ctx.committedTitleRef.current) &&
    ctx.latestStateRef.current.title.trim() !== ctx.committedTitleRef.current;

  if (ctx.inFlightSaveRef.current) {
    const prev = await ctx.inFlightSaveRef.current;
    if (
      prev !== null &&
      (ctx.editVersionRef.current > ctx.savedVersionRef.current || wantsRenameRefactor)
    ) {
      return executePersistNote(leaving, ctx);
    }
    return prev;
  }

  const s = { ...ctx.latestStateRef.current };
  if (!s.noteId && !s.title.trim() && !s.content.trim()) return null;
  if (ctx.editVersionRef.current <= ctx.savedVersionRef.current && !wantsRenameRefactor) {
    return null;
  }
  const capturedVersion = ctx.editVersionRef.current;
  let saveFailed = false;

  const run = (async (): Promise<NoteItem | null> => {
    ctx.setSaveState("saving");
    try {
      if (!s.noteId) {
        return await saveCreatedNote(s, leaving, capturedVersion, ctx);
      }
      return await saveUpdatedNote(
        { ...s, noteId: s.noteId },
        leaving,
        capturedVersion,
        wantsRenameRefactor,
        ctx
      );
    } catch {
      saveFailed = true;
      ctx.setSaveState("error");
      return null;
    } finally {
      ctx.inFlightSaveRef.current = null;
    }
  })();

  ctx.inFlightSaveRef.current = run;
  const res = await run;
  if (
    !saveFailed &&
    !ctx.deletedRef.current &&
    ctx.editVersionRef.current > ctx.savedVersionRef.current
  ) {
    return executePersistNote(false, ctx);
  }
  return res;
}

function buildOptimisticUpdatedNote(
  initialNote: NoteItem,
  s: LatestNoteState & { noteId: string },
  effectiveDocId: string | null
): NoteItem {
  return {
    ...initialNote,
    id: s.noteId,
    folderId: s.folderId,
    title: s.title.trim(),
    content: s.content,
    category: s.category,
    tags: s.tags,
    aliases: s.aliases,
    isPinned: s.isPinned,
    ...buildUnitFields(s, effectiveDocId),
    updatedAt: Date.now(),
  };
}

export function useNotePersistence({
  deletedRef, latestStateRef, committedTitleRef, inFlightSaveRef, editVersionRef,
  savedVersionRef, setSaveState, effectiveDocId, setNoteId, setTags, setSavedCount, lastSaved,
  onSaved, setVaultNotes, resolveVaultNote, router, onOpenInPlaceNote, vaultNotes, title,
  content, folderId, category, tags, aliases, isPinned, unitIndex, unitLabel, initialNoteRef,
  onSavedRef,
}: UseNotePersistenceArgs) {
  const persistNote = useCallback(
    (leaving = false) =>
      executePersistNote(leaving, {
        deletedRef,
        latestStateRef,
        committedTitleRef,
        inFlightSaveRef,
        editVersionRef,
        savedVersionRef,
        setSaveState,
        effectiveDocId,
        setNoteId,
        setTags,
        setSavedCount,
        lastSaved,
        onSaved,
        setVaultNotes,
      }),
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
      if (s.noteId && initialNoteRef.current) {
        onSavedRef.current(
          buildOptimisticUpdatedNote(initialNoteRef.current, { ...s, noteId: s.noteId }, effectiveDocId),
          false
        );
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
